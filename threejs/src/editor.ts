import { SHOP_LAYOUT, type ShopLayout, type ShopProp, type Vec3 } from './three/shop-layout';
import { CABINET_PANEL, CABINET_SHELF, CABINET_TOP, MIN_CABINET_BASE_HEIGHT, cabinetId, deriveCabinet,
  maximumCompartments, minimumCabinetFootprint, minimumShelfSectionHeight, type CabinetSpec, type Facing } from './three/cabinets';
import { FORMATS, createFormatCatalogue, type FormatId } from './three/formats';
import { approach, attachAllZones, cabinetRect, inspectLayout, PROP_KINDS, propFootprint, propRect, resizeAttachedZones, resizeCabinetShelfSection, resizeRoom, setZoneWorldCentre, zoneRect, zoneSpace, zoneYawDeg } from './three/shop-layout-rules';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * P02a: the save is refused unless the draft is sound at every size the shop can
 * run at. The editor previews one size, but a layout that only works at that one
 * breaks the moment he changes the tape size, and the file is the thing that
 * outlives the page.
 */
const firstBlockingAtAnySize = (draft: ShopLayout): string | undefined => {
  for (let percent = 100; percent <= 150; percent += 1) {
    const checked = inspectLayout(draft, createFormatCatalogue(percent));
    const invalid = checked.issues.find((issue) => !issue.warning);
    if (!checked.layout) return `At ${percent}%: the layout is invalid`;
    if (invalid) return `At ${percent}%: ${invalid.text}`;
  }
  return undefined;
};
const svg = document.querySelector('svg')!;
const status = (text: string) => { el('status').textContent = text; };
const clone = (s: ShopLayout) => structuredClone(s);
let revision = '';
let saved = clone(SHOP_LAYOUT), layout = clone(saved);
const undo: ShopLayout[] = [], redo: ShopLayout[] = [];
const layers = new Set(['cabinets','props','scatter','cameras','validation']);
let selection = 'room', zoom = 1, panX = 0, panZ = 0;
const grips = { nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1], start: [-1, 0], end: [1, 0] } as const;
type ResizeGrip = keyof typeof grips;
type Handle = ResizeGrip | 'rotate' | 'room-corner' | 'fov';
type Footprint = ReturnType<typeof propRect>;
type Frame = { box: Footprint; angle: number; wall?: boolean };
let drag: { start: DOMPoint; worldInverse: DOMMatrix; previous: ShopLayout; target: string; handle?: Handle;
  panX: number; panZ: number; pointer: number; threshold: number; moved: boolean } | undefined;
const directions: Facing[] = ['+x','+z','-x','-z'];

const add = (tag: string, attrs: Record<string,string|number>, text?: string) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [name,val] of Object.entries(attrs)) node.setAttribute(name,String(val));
  if (text) node.textContent=text;
  svg.append(node);
  return node;
};
const label = (x:number,z:number,text:string,color='#251f21',size=.17) => add('text',{x,y:z,fill:color,'font-size':size,'text-anchor':'middle'},text);
const rect = (r:{x:number;z:number;w:number;d:number},attrs:Record<string,string|number>) => add('rect',{x:r.x-r.w/2,y:r.z-r.d/2,width:r.w,height:r.d,...attrs});
const views = () => [...layout.cameras.map(v=>[v.name,v] as const), ...Object.entries(layout.stations), ['repairView',layout.repairView] as const];
const snap = (n:number, free:boolean) => Number((free?n:Math.round(n*10)/10).toFixed(5));
const differs = (a:ShopLayout,b:ShopLayout) => JSON.stringify(a)!==JSON.stringify(b);
function checkpoint(previous:ShopLayout){if(differs(previous,layout)){undo.push(previous);redo.length=0;} refresh();}
function edit(change:()=>void){const previous=clone(layout);change();checkpoint(previous);}
const cabinet = (id: string) => layout.cabinets.find(c => cabinetId(c) === id);
const prop = (id: string) => layout.props.find(p => p.id === id);
const scatter = (id: string) => layout.scatterSurfaces.find(s => s.id === id);
const angleBetween = (z: number, x: number) => Math.atan2(z, x) * 180 / Math.PI;
const wrapAngle = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
const rotatePoint = (x: number, z: number, angle: number) => {
  const radians = angle * Math.PI / 180, c = Math.cos(radians), s = Math.sin(radians);
  return { x: x * c - z * s, z: x * s + z * c };
};
function frameFor(target: string): Frame | undefined {
  const [kind, id] = target.split(':');
  if (kind === 'cab') {
    const c = cabinet(id);
    if (c) return { box: cabinetRect(c), angle: 0 };
  } else if (kind === 'prop') {
    const p = prop(id);
    if (p) return { box: propRect(p), angle: p.wall ? (p.wall.endsWith('x') ? 90 : 0) : -p.rotation, wall: Boolean(p.wall) };
  } else if (kind === 'scatter') {
    const s = scatter(id);
    if (s) {
      const r = zoneRect(layout, s);
      return { box: { x: r.x, z: r.z, w: r.w, d: r.d }, angle: -r.yawDeg };
    }
  } else if (kind === 'door') {
    return { box: { x: layout.room.door.centre, z: layout.room.depth / 2, w: layout.room.door.width, d: .15 }, angle: 0, wall: true };
  } else if (kind === 'window') {
    const w = layout.room.windows[Number(id)];
    if (w) return { box: { x: layout.room.width / 2, z: w.centre, w: w.width, d: .13 }, angle: 90, wall: true };
  }
}
function setCabinetBox(c: CabinetSpec, box: Footprint) {
  c.box.min.x = box.x - box.w / 2;
  c.box.max.x = box.x + box.w / 2;
  c.box.min.z = box.z - box.d / 2;
  c.box.max.z = box.z + box.d / 2;
}
function cabinetMinimums(c: CabinetSpec) {
  const { width, depth } = minimumCabinetFootprint(c);
  return c.facing.endsWith('x') ? { w: depth, d: width } : { w: width, d: depth };
}
const cabinetCapacity = (c: CabinetSpec): number => {
  try { const derived = deriveCabinet(c); return derived.rows * derived.slotsPerRow; }
  catch { return 0; }
};
/**
 * P01c: a host changed. Attached zones are resized by the one shared rule, in
 * the host's own axes, so a turned or resized table never shears its zone and
 * never drags a zone that belongs to the room instead of to the table. The old
 * version scaled by the *footprint* ratio, which mixes rotation into width and
 * depth - turning a table quietly rescaled its zones.
 */
function changeProp(p: ShopProp, change: () => void) {
  const beforeW = p.size[0], beforeD = p.size[2];
  change();
  resizeAttachedZones(layout, p, beforeW, beforeD);
}
function setFrame(target: string, box: Footprint) {
  const [kind, id] = target.split(':');
  if (kind === 'cab') setCabinetBox(cabinet(id)!, box);
  else if (kind === 'prop') {
    const p = prop(id)!;
    changeProp(p, () => { p.position[0] = box.x; p.position[2] = box.z; p.size[0] = box.w; p.size[2] = box.d; });
  } else if (kind === 'scatter') {
    const s = scatter(id)!;
    setZoneWorldCentre(layout, s, box.x, box.z);
    s.size = [box.w, box.d];
  } else if (kind === 'door') {
    layout.room.door.centre = box.x; layout.room.door.width = box.w;
  } else if (kind === 'window') {
    const w = layout.room.windows[Number(id)];
    w.centre = box.z; w.width = box.w;
  }
}
function rotateSelection(target: string, angle: number, free = false) {
  const [kind, id] = target.split(':');
  const turns = Math.round(angle / 90);
  if (kind === 'cab' && turns) {
    const c = cabinet(id)!;
    c.facing = directions[(directions.indexOf(c.facing) + turns + 4) % 4];
    if (turns % 2) {
      const box = cabinetRect(c);
      setCabinetBox(c, { ...box, w: box.d, d: box.w });
    }
  } else if (kind === 'scatter' && turns) {
    const s = scatter(id)!;
    s.yawDeg = wrapAngle(zoneYawDeg(s) + (free ? angle : turns * 90));
  } else if (kind === 'prop') {
    const p = prop(id)!;
    if (!p.wall) changeProp(p, () => { p.rotation = wrapAngle(p.rotation - (free ? angle : Math.round(angle / 15) * 15)); });
  }
}
function turn() { const selected = frameFor(selection); if (selected && !selected.wall) edit(() => rotateSelection(selection, 90)); }
function drawHandles() {
  const unit = 1 / (svg.getScreenCTM()?.a || 1);
  const handle = (name: Handle, x: number, z: number, title: string) => {
    const grip = add('circle', { cx: x, cy: z, r: 7 * unit, class: 'transform-grip', 'data-handle': name, 'aria-label': title });
    const tip = document.createElementNS(svg.namespaceURI, 'title');
    tip.textContent = title;
    grip.append(tip);
  };
  const [kind,id] = selection.split(':');
  if (kind === 'room') {
    handle('room-corner', layout.room.width / 2, layout.room.depth / 2, 'Resize room width and depth');
    return;
  }
  if (kind === 'view' && layers.has('cameras')) {
    const v = views().find(([name]) => name === id)?.[1];
    if (v) {
      const dx = v.lookAt[0] - v.position[0], dz = v.lookAt[2] - v.position[2];
      const reach = Math.min(2.1, Math.hypot(dx, dz));
      if (reach > 0) {
        const edge = rotatePoint(reach, 0, angleBetween(dz, dx) + v.fov / 2);
        handle('fov', v.position[0] + edge.x, v.position[2] + edge.z, 'Adjust camera field of view');
      }
    }
    return;
  }
  if ((kind === 'cab' && !layers.has('cabinets')) || (kind === 'prop' && !layers.has('props')) ||
      (kind === 'scatter' && !layers.has('scatter'))) return;
  const frame = frameFor(selection);
  if (!frame) return;
  const { box, angle, wall } = frame;
  const locate = (x: number, z: number) => {
    const offset = rotatePoint(x, z, angle);
    return { x: box.x + offset.x, z: box.z + offset.z };
  };
  rect(box, { class: 'transform-outline', transform: `rotate(${angle} ${box.x} ${box.z})` });
  const names: ResizeGrip[] = wall ? ['start', 'end'] : ['nw', 'ne', 'sw', 'se'];
  for (const name of names) {
    const [xSide, zSide] = grips[name];
    const at = locate(xSide * box.w / 2, zSide * box.d / 2);
    handle(name, at.x, at.z, wall ? 'Resize along wall' : 'Resize footprint');
  }
  if (!wall) {
    const edge = locate(0, -box.d / 2), at = locate(0, -box.d / 2 - 25 * unit);
    add('line', { class: 'transform-stem', x1: edge.x, y1: edge.z, x2: at.x, y2: at.z });
    handle('rotate', at.x, at.z, 'Rotate selection');
  }
}
function refresh(panel=true){
  const {width:w,depth:d}=layout.room;
  const span=Math.max(w,d)+2;
  const vw=span/zoom;
  const vh=vw*Math.max(.5,svg.clientHeight/Math.max(1,svg.clientWidth));
  const actualH=Math.max(vh,(d+1.7)/zoom), actualW=actualH/Math.max(.5,svg.clientHeight/Math.max(1,svg.clientWidth));
  if (!drag?.target.startsWith('room')) svg.setAttribute('viewBox',`${panX-actualW/2} ${panZ-actualH/2} ${actualW} ${actualH}`);
  svg.replaceChildren();
  const {issues}=inspectLayout(layout);
  const bad=(id:string)=>layers.has('validation')&&issues.some(i=>!i.warning&&i.ids.includes(id));
  rect({x:0,z:0,w,d},{fill:'#fffaf3',stroke:'#847364','stroke-width':.025});
  for(let x=Math.ceil(-w/2);x<=w/2;x++){add('line',{x1:x,x2:x,y1:-d/2,y2:d/2,stroke:'#ded6c9','stroke-width':.008});label(x,-d/2-.12,`${x} m`);}
  for(let z=Math.ceil(-d/2);z<=d/2;z++){add('line',{x1:-w/2,x2:w/2,y1:z,y2:z,stroke:'#ded6c9','stroke-width':.008});label(-w/2-.30,z+.06,`${z} m`);}
  add('line',{x1:w/2,x2:w/2,y1:-d/2,y2:d/2,stroke:'#a98d72','stroke-width':.08,'data-item':'room:width'});
  add('line',{x1:-w/2,x2:w/2,y1:d/2,y2:d/2,stroke:'#a98d72','stroke-width':.08,'data-item':'room:depth'});
  layout.room.windows.forEach((item,i)=>rect({x:w/2,z:item.centre,w:.13,d:item.width},{fill:bad('windows')?'#bd3345':'#538da2','data-item':`window:${i}`}));
  rect({x:layout.room.door.centre,z:d/2,w:layout.room.door.width,d:.15},{fill:bad('door')?'#bd3345':'#97704f','data-item':'door'});
  label(w/2+.52,0,'+X windows'); label(0,d/2+.43,'+Z door'); label(0,-d/2-.47,'−Z back wall');
  if(layers.has('scatter'))for(const s of layout.scatterSurfaces){const id=`scatter:${s.id}`,r=zoneRect(layout,s);rect({x:r.x,z:r.z,w:r.w,d:r.d},{fill:'#8abbb538',stroke:bad(id)?'#bd3345':'#478f83','stroke-width':.026,'stroke-dasharray':'.10 .07',transform:`rotate(${-r.yawDeg} ${r.x} ${r.z})`,'data-item':id});label(r.x,r.z,s.id,'#386e65',.14);}
  if(layers.has('cabinets'))for(const c of layout.cabinets){
    const r=cabinetRect(c), key=cabinetId(c), id=`cab:${key}`;
    if(layers.has('validation'))rect(approach(c),{fill:bad(`approach:${key}`)?'#eb8c92':'#b1d9ac','pointer-events':'none'});
    rect(r,{fill:bad(key)?'#eb8c92':'#bb8658',stroke:selection===id?'#173f3a':'#794e37','stroke-width':selection===id?.065:.028,'data-item':id});
    const alongX=c.facing.endsWith('x');
    let derived;
    try { derived=deriveCabinet(c); } catch { /* Invalid drafts keep their footprint. */ }
    if(derived)for(let i=1;i<derived.columns;i++){
      const offset=derived.columnPitch*i+CABINET_PANEL/2;
      const x=r.x-r.w/2,z=r.z-r.d/2;
      const line=alongX?{x1:x,x2:x+r.w,y1:z+offset,y2:z+offset}:{x1:x+offset,x2:x+offset,y1:z,y2:z+r.d};
      add('line',{...line,stroke:'#794e37','stroke-width':.025,'pointer-events':'none'});
    }
    const a=approach(c), span=.15;
    const edge = c.facing.endsWith('x') ? {x1:a.x+(c.facing==='+x'?-span:span),x2:a.x+(c.facing==='+x'?-span:span),y1:r.z-r.d/2,y2:r.z+r.d/2}
      : {x1:r.x-r.w/2,x2:r.x+r.w/2,y1:a.z+(c.facing==='+z'?-span:span),y2:a.z+(c.facing==='+z'?-span:span)};
    add('line',{...edge,stroke:'#357b67','stroke-width':.065,'pointer-events':'none'});
    add('line',{x1:r.x,x2:a.x,y1:r.z,y2:a.z,stroke:'#544337','stroke-width':.024,'pointer-events':'none'});
    label(a.x,a.z+.050,{'-x':'←','+x':'→','-z':'↑','+z':'↓'}[c.facing],'#251f21',.30);
    label(r.x,r.z+.052,key.replace('_',' '));
  }
  if(layers.has('props'))for(const p of layout.props){
    const r=propRect(p), id=`prop:${p.id}`;
    rect(r,{fill:bad(p.id)?'#eb8c92':p.planned?'#d5cde8':'#d8bd94',stroke:selection===id?'#173f3a':'#795d4c','stroke-width':selection===id?.065:.035,
      'stroke-dasharray':p.planned?'.07 .06':'none',opacity:p.planned?.65:1,transform:`rotate(${-p.rotation} ${r.x} ${r.z})`,'data-item':id});
    if(p.wall)add('circle',{cx:r.x,cy:r.z,r:.11,fill:p.planned?'#a28eb8':'#93664a','data-item':id});
    label(r.x,r.z-.09,p.planned?`${p.id} · planned`:p.id,'#604b58',.13);
  }
  if(drag&&layers.has('validation')){
    const [kind,id]=drag.target.split(':');
    const self=kind==='cab'?cabinet(id):kind==='prop'?prop(id):undefined;
    if(self){
      const rect='box' in self?cabinetRect(self):propFootprint(self);
      const others=[...layout.cabinets.filter(c=>cabinetId(c)!==id).map(c=>({id:cabinetId(c),rect:cabinetRect(c)})),
        ...layout.props.filter(p=>!p.wall&&p.id!==id).map(p=>({id:p.id,rect:propFootprint(p)}))];
      const gaps=others.map(o=>({id:o.id,gap:Math.hypot(Math.max(0,Math.abs(rect.x-o.rect.x)-(rect.w+o.rect.w)/2),Math.max(0,Math.abs(rect.z-o.rect.z)-(rect.d+o.rect.d)/2))}));
      const near=gaps.sort((a,b)=>a.gap-b.gap)[0];
      if(near){const color=near.gap<.70?'#a72b39':near.gap<1.50?'#81581c':'#2c6a4f';label(rect.x,rect.z-rect.d/2-.14,`${near.gap.toFixed(2)} m to ${near.id}`,color,.16);}
    }
  }
  if(layers.has('cameras'))for(const [name,v] of views()){
    const [x,,z]=v.position, [a,,b]=v.lookAt, angle=Math.atan2(b-z,a-x), f=v.fov*Math.PI/360;
    const length=Math.min(2.1,Math.hypot(a-x,b-z));
    const id=`view:${name}`;
    add('path',{d:`M${x} ${z} L${x+length*Math.cos(angle-f)} ${z+length*Math.sin(angle-f)} A${length} ${length} 0 0 1 ${x+length*Math.cos(angle+f)} ${z+length*Math.sin(angle+f)} Z`,fill:'#74a3c936','pointer-events':'none'});
    add('line',{x1:x,y1:z,x2:a,y2:b,stroke:'#7394b5','stroke-dasharray':'.09 .06','stroke-width':.018,'pointer-events':'none'});
    add('circle',{cx:x,cy:z,r:.10,fill:bad(name)?'#bd3345':selection.startsWith(id)?'#13594d':'#426b90','data-item':`${id}:position`});
    add('circle',{cx:a,cy:b,r:.075,fill:'#dcecff',stroke:'#426b90','stroke-width':.025,'data-item':`${id}:lookAt`});
    label(x,z-.14,name,'#345675',.13);
  }
  drawHandles();
  el('cabinet-capacity').textContent=`${layout.cabinets.reduce((total,c)=>total+cabinetCapacity(c),0)} tape slots across all cabinets`;
  el('issues').replaceChildren(...(issues.length?issues.map(i=>{const row=document.createElement('div');row.textContent=i.text;row.className=i.warning?'warning':'error';return row;}):[document.createTextNode('No layout warnings.')]));
  if(panel) inspector();
  el<HTMLButtonElement>('undo').disabled=undo.length===0;
  el<HTMLButtonElement>('redo').disabled=redo.length===0;
}
function inspector(){
  const box=el('inspector'); box.replaceChildren();
  const legend=document.createElement('legend');legend.textContent=`Inspector · ${selection}`;box.append(legend);
  const field=(name:string,value:number,change:(v:number)=>void)=>{const label=document.createElement('label');label.className='field';label.textContent=name;const input=document.createElement('input');input.type='number';input.step='any';input.value=String(value);input.addEventListener('change',()=>{if(input.value!==''&&Number.isFinite(input.valueAsNumber))edit(()=>change(input.valueAsNumber));});label.append(input);box.append(label);};
  const button=(name:string,fn:()=>void)=>{const b=document.createElement('button');b.textContent=name;b.onclick=fn;box.append(b);};
  const [kind,id]=selection.split(':');
  if(kind==='room'){
    for(const axis of ['width','depth','height'] as const)field(axis,layout.room[axis],v=>resizeRoom(layout,axis==='width'?v:layout.room.width,axis==='depth'?v:layout.room.depth,axis==='height'?v:layout.room.height));
  }else if(kind==='window'){
    const w=layout.room.windows[Number(id)];if(w){field('Along wall (m)',w.centre,v=>{w.centre=v;});field('Width (m)',w.width,v=>{if(v>0)w.width=v;});}
  }else if(kind==='door'){
    for(const key of ['centre','width','height'] as const)field(key,layout.room.door[key],v=>{if(key==='centre'||v>0)layout.room.door[key]=v;});
  }else if(kind==='cab'){
    const c=cabinet(id);if(c){
      const alongX=c.facing.endsWith('x'), widthAxis=alongX?'z':'x', depthAxis=alongX?'x':'z';
      const min=minimumCabinetFootprint(c);
      field('Width along shelves (m)',c.box.max[widthAxis]-c.box.min[widthAxis],v=>{
        c.box.max[widthAxis]=c.box.min[widthAxis]+Math.max(v,min.width);
      });
      field('Cabinet depth (m)',c.box.max[depthAxis]-c.box.min[depthAxis],v=>{
        c.box.max[depthAxis]=c.box.min[depthAxis]+Math.max(v,min.depth);
      });
      field('Shelf section height (m)',Number((c.box.max.y-c.cupboard).toFixed(4)),v=>resizeCabinetShelfSection(c,v,layout.room.height));
      const clearMin=minimumShelfSectionHeight({...c,shelfHeight:undefined})-CABINET_TOP;
      let derived;
      try { derived=deriveCabinet(c); } catch { /* Allow editing an invalid draft. */ }
      field('Clear height per shelf (m)',Number((c.shelfHeight??((derived?.shelfPitch??clearMin+CABINET_SHELF)-CABINET_SHELF)).toFixed(4)),v=>{
        const available=c.box.max.y-c.cupboard-CABINET_TOP;
        c.shelfHeight=Math.max(clearMin,Math.min(v,available));
      });
      field('Compartments across',derived?.columns??c.compartments??1,v=>{
        c.compartments=Math.max(1,Math.min(Math.round(v),maximumCompartments(c)));
      });
      const base=document.createElement('p');base.textContent=`Closed base · ${c.cupboard} m from the floor`;box.append(base);
      const limits=document.createElement('p');
      limits.textContent=`Minimum width ${min.width.toFixed(3)} m · minimum depth ${min.depth.toFixed(3)} m · minimum clear shelf height ${clearMin.toFixed(3)} m`;
      box.append(limits);
      button(`Facing ${c.facing} · rotate`,turn);
      const p=document.createElement('p');
      p.textContent=derived?`${derived.rows*derived.slotsPerRow} tape slots · ${derived.columns} compartments × ${derived.shelves} shelf levels · ${derived.slotsPerRow} tapes per compartment`:'No tape fits these dimensions.';
      if(!derived)p.className='error';
      box.append(p);
      if(layout.cabinets.length>1)button('Delete cabinet',()=>edit(()=>{
        layout.cabinets=layout.cabinets.filter(item=>item!==c);selection='room';
      }));
    }
  }else if(kind==='prop'){
    const p=layout.props.find(p=>p.id===id);if(p){
      p.size.forEach((v,i)=>field(`Size ${'XYZ'[i]} (m)`,v,n=>{if(n>0)changeProp(p,()=>{p.size[i]=n;});}));
      if(!p.wall)field('Rotation (degrees)',p.rotation,n=>changeProp(p,()=>{p.rotation=n;}));
      if(p.wall)field('Mount height (m)',p.position[1],n=>{p.position[1]=n;});
      if(p.planned){const badge=document.createElement('p');badge.textContent='Planned · excluded from 3D preview';box.append(badge);}
      button('Duplicate prop',()=>appendProp(p));
      if(p.id!==layout.room.clock)button('Delete prop',()=>edit(()=>{layout.props=layout.props.filter(r=>r!==p);selection='room';}));
    }
  }else if(kind==='scatter'){
    const s=layout.scatterSurfaces.find(s=>s.id===id);
    if(s){
      s.size.forEach((n,i)=>field(`Size ${'XZ'[i]} (m)`,n,v=>{if(v>0)s.size[i]=v;}));
      field('Yaw (degrees)',zoneYawDeg(s),n=>{s.yawDeg=wrapAngle(n);});
      const where=document.createElement('p');
      where.textContent=zoneSpace(s)==='support'
        ? `Attached to ${s.support}: follows it when it moves, turns or resizes.`
        : `In the room's own frame${s.support==='floor'?' (floor)':` (on ${s.support})`}.`;
      box.append(where);
    }
  }else if(kind==='view'){
    const pair=views().find(([name])=>name===id);if(pair){const v=pair[1];field('Eye height (m)',v.position[1],n=>{v.position[1]=n;});field('Aim height (m)',v.lookAt[1],n=>{v.lookAt[1]=n;});field('Vertical FOV (°)',v.fov,n=>{if(n>1&&n<179)v.fov=n;});}
  }
  const choices=document.createElement('select');choices.setAttribute('aria-label','Prop kind');
  const sizes: Record<string,Vec3>={table:[1.8,.78,.8],bench:[1.8,.87,.5],stool:[.44,.44,.36],plant:[.5,.89,.5],poster:[.78,1.03,.008],clock:[.36,.36,.05],pegboard:[1.5,.65,.03],cart:[.7,.9,.7],tray:[.7,.9,.7]};
  for(const kind of PROP_KINDS){const option=document.createElement('option');option.value=option.textContent=kind;choices.append(option);}
  box.append(document.createElement('hr'),choices);
  button('Add prop',()=>{const kind=choices.value;const wall=['poster','clock','pegboard'].includes(kind)?'-x':undefined;appendProp({id:kind,kind,position:wall?[-layout.room.width/2+.015,1.8,0]:[0,0,0],size:sizes[kind],rotation:wall?90:0,wall,planned:['clock','pegboard','tray','cart'].includes(kind)},false);});
}
function appendProp(seed:ShopProp,offset=true){edit(()=>{const p=structuredClone(seed);let suffix=1;while(layout.props.some(item=>item.id===p.id))p.id=`${seed.id}-${suffix++}`;if(offset){const axis=p.wall?.endsWith('x')?2:0;p.position[axis]+=.4;}layout.props.push(p);selection=`prop:${p.id}`;});}
svg.addEventListener('pointerdown',e=>{
  if(drag||(e.button!==0&&e.button!==1))return;
  const hit = e.target as Element;
  const handle = e.button === 0 ? hit.closest('[data-handle]')?.getAttribute('data-handle') as Handle | undefined : undefined;
  const target = handle ? selection : e.button === 1 ? '' : hit.closest('[data-item]')?.getAttribute('data-item') ?? '';
  const worldInverse = svg.getScreenCTM()!.inverse();
  const start = new DOMPoint(e.clientX,e.clientY).matrixTransform(worldInverse);
  drag={start,worldInverse,previous:clone(layout),target,handle,panX,panZ,pointer:e.pointerId,threshold:3*Math.abs(worldInverse.a),moved:false};
  if(target)selection=target.startsWith('room:')?'room':target.startsWith('view:')?target.split(':').slice(0,2).join(':'):target;
  else selection='room';
  svg.setPointerCapture(e.pointerId);refresh();
});
svg.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return;
  const m=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.worldInverse), dx=m.x-drag.start.x,dz=m.y-drag.start.y, [kind,id,viewPoint]=drag.target.split(':');
  if(!drag.moved && Math.hypot(dx,dz)<drag.threshold)return;
  drag.moved=true;
  if(!kind){panX=drag.panX-dx;panZ=drag.panZ-dz;refresh(false);return;}
  layout=clone(drag.previous);
  const handle=drag.handle;
  const move=(value:Vec3,axis?:0|2)=>{if(axis!==2)value[0]=snap(value[0]+dx,e.shiftKey);if(axis!==0)value[2]=snap(value[2]+dz,e.shiftKey);};
  if(handle==='rotate'){
    const {box}=frameFor(drag.target)!;
    const from=angleBetween(drag.start.y-box.z,drag.start.x-box.x);
    const to=angleBetween(m.y-box.z,m.x-box.x);
    rotateSelection(drag.target,wrapAngle(to-from),e.shiftKey);
  }else if(handle==='fov'){
    const v=views().find(([name])=>name===id)?.[1];
    if(v){
      const axis=angleBetween(v.lookAt[2]-v.position[2],v.lookAt[0]-v.position[0]);
      const edge=angleBetween(m.y-v.position[2],m.x-v.position[0]);
      const fov=2*Math.abs(wrapAngle(edge-axis));
      v.fov=Math.max(2,Math.min(178,e.shiftKey?fov:Math.round(fov)));
    }
  }else if(kind==='room'||handle==='room-corner'){
    const width=id==='width'||handle==='room-corner'?snap(layout.room.width+2*dx,e.shiftKey):layout.room.width;
    const depth=id==='depth'||handle==='room-corner'?snap(layout.room.depth+2*dz,e.shiftKey):layout.room.depth;
    resizeRoom(layout,Math.min(100,width),Math.min(100,depth),layout.room.height);
  }else if(handle){
    const {box,angle}=frameFor(drag.target)!;
    const [xSide,zSide]=grips[handle];
    const delta=rotatePoint(dx,dz,-angle);
    const min=kind==='cab'?cabinetMinimums(cabinet(id)!):{w:.05,d:.05};
    const w=xSide?Math.max(min.w,snap(box.w+xSide*delta.x,e.shiftKey)):box.w;
    const d=zSide?Math.max(min.d,snap(box.d+zSide*delta.z,e.shiftKey)):box.d;
    const offset=rotatePoint(xSide*(w-box.w)/2,zSide*(d-box.d)/2,angle);
    setFrame(drag.target,{x:box.x+offset.x,z:box.z+offset.z,w,d});
  }
  else if(kind==='window')layout.room.windows[Number(id)].centre=snap(layout.room.windows[Number(id)].centre+dz,e.shiftKey);
  else if(kind==='door')layout.room.door.centre=snap(layout.room.door.centre+dx,e.shiftKey);
  else if(kind==='cab'){
    const c=cabinet(id)!;
    const x=snap(c.box.min.x+dx,e.shiftKey)-c.box.min.x,z=snap(c.box.min.z+dz,e.shiftKey)-c.box.min.z;
    c.box.min.x+=x;c.box.max.x+=x;c.box.min.z+=z;c.box.max.z+=z;
  }else if(kind==='prop'){
    const p=prop(id)!;
    changeProp(p,()=>move(p.position,p.wall?(p.wall.endsWith('x')?2:0):undefined));
  }else if(kind==='scatter')move(layout.scatterSurfaces.find(s=>s.id===id)!.position);
  else if(kind==='view'){const v=views().find(([name])=>name===id)?.[1];if(v&&(viewPoint==='position'||viewPoint==='lookAt'))move(v[viewPoint]);}
  refresh(false);
});
svg.addEventListener('pointerup',e=>{if(drag?.pointer===e.pointerId){const previous=drag.previous;drag=undefined;checkpoint(previous);}});
const cancelDrag=(e:PointerEvent)=>{
  if(drag?.pointer!==e.pointerId)return;
  layout=drag.previous;panX=drag.panX;panZ=drag.panZ;drag=undefined;refresh();
};
svg.addEventListener('pointercancel',cancelDrag);
svg.addEventListener('lostpointercapture',cancelDrag);
svg.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.45,Math.min(8,zoom*(e.deltaY<0?1.12:.89)));refresh(false);},{passive:false});
window.addEventListener('resize',()=>refresh(false));
window.addEventListener('keydown',e=>{
  if((e.target as Element).matches('input,select,textarea,[contenteditable]'))return;
  const key=e.key.toLowerCase();
  if(key==='r'&&!e.ctrlKey&&!e.metaKey)turn();
  if((e.ctrlKey||e.metaKey)&&(key==='z'||key==='y')){
    e.preventDefault(); el(key==='y'||e.shiftKey?'redo':'undo').click();
  }
});
for(const name of layers){const label=document.createElement('label'), c=document.createElement('input');c.type='checkbox';c.checked=true;c.onchange=()=>{if(c.checked)layers.add(name);else layers.delete(name);refresh();};label.append(c,document.createTextNode(name+' '));el('layers').append(label);}
el('undo').onclick=()=>{const p=undo.pop();if(p){redo.push(layout);layout=p;refresh();}};
el('redo').onclick=()=>{const p=redo.pop();if(p){undo.push(layout);layout=p;refresh();}};
el('reset').onclick=()=>edit(()=>{layout=clone(saved);selection='room';});
const cabinetKinds: Record<FormatId, CabinetSpec['kind']> = {
  standard: 'cubby', double_wide: 'bay', transparent: 'tray', slipcase: 'bin', micro: 'pigeonhole',
};
const cabinetFormat=el<HTMLSelectElement>('cabinet-format');
for(const format of FORMATS){
  const option=document.createElement('option');
  option.value=format.id;option.textContent=format.title;
  cabinetFormat.append(option);
}
el('add-cabinet').onclick=()=>{
  const format=cabinetFormat.value as FormatId;
  let suffix=2;
  while(cabinet(`${format}-${suffix}`))suffix+=1;
  const c: CabinetSpec={
    id:`${format}-${suffix}`,format,facing:'+z',cupboard:MIN_CABINET_BASE_HEIGHT,compartments:2,
    kind:layout.cabinets.find(item=>item.format===format)?.kind??cabinetKinds[format],
    box:{min:{x:0,y:0,z:0},max:{x:0,y:Math.min(1.55,layout.room.height),z:0}},
  };
  const min=minimumCabinetFootprint(c);
  const w=Math.max(.82,min.width),d=Math.max(.28,min.depth);
  const existing=new Set(inspectLayout(layout).issues.filter(i=>!i.warning).map(i=>i.text));
  for(let z=layout.room.depth/2-d/2-.45;z>=-layout.room.depth/2+d/2;z-=.4){
    for(let x=-layout.room.width/2+w/2+.1;x<=layout.room.width/2-w/2;x+=.4){
      setCabinetBox(c,{x,z,w,d});
      const {issues}=inspectLayout({...layout,cabinets:[...layout.cabinets,c]});
      if(issues.some(i=>!i.warning&&!existing.has(i.text)))continue;
      edit(()=>{layout.cabinets.push(c);selection=`cab:${cabinetId(c)}`;});
      status('');
      return;
    }
  }
  status('No clear space for that cabinet. Make room and try again.');
};
// P01c: what leaves the editor is the attached form - a zone on a support is
// written as an offset in that support's frame, a floor zone as room metres.
const json=()=>JSON.stringify(attachAllZones(layout),null,2)+'\n';
el('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json()],{type:'application/json'}));a.download='shop-layout.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
el('copy').onclick=async()=>{try{await navigator.clipboard.writeText(json());status('JSON copied.');}catch{status('Clipboard unavailable. Use Export JSON.');}};
const file=el<HTMLInputElement>('file');el('import').onclick=()=>file.click();
file.onchange=async()=>{try{const input=file.files?.[0];if(!input)return;const parsed=inspectLayout(JSON.parse(await input.text()));if(!parsed.layout){status(parsed.issues[0].text);return;}const next=attachAllZones(parsed.layout);edit(()=>{layout=next;selection='room';});status('Imported as an unsaved draft.');}catch{status('Could not read the JSON.');}finally{file.value='';}};
el('preview').onclick=async()=>{
  const fail=firstBlockingAtAnySize(layout);if(fail){status(`Not saved: ${fail}`);return;}
  // P02a: the first read can lose a race with the dev server restarting (a
  // layout write restarts it), which left the save button dead until a manual
  // reload. Ask again before giving up.
  if(!revision){
    try{await loadLayout();}catch{/* reported below */}
    if(!revision){status('The save connection is not ready. Reload the editor.');return;}
  }
  const draft=clone(attachAllZones(layout));
  const stock=el<HTMLSelectElement>('stock').value;
  const saveButton=el<HTMLButtonElement>('preview');
  saveButton.disabled=true;
  try{
    const res=await fetch('/__dev/shop-layout',{method:'POST',headers:{'Content-Type':'application/json','If-Match':revision},body:JSON.stringify(draft)});
    const result=await res.json();if(!res.ok)throw new Error(result.error);
    revision=result.revision;saved=draft;layout=clone(draft);status('Saved. Opening the shop preview.');
    const url='/?shop=1&layoutPreview=1'+(stock?'&formats=all':'');
    window.location.assign(url);
  }catch(e){status(`Not saved: ${e instanceof Error?e.message:String(e)}`);}
  finally{saveButton.disabled=false;}
};
async function loadLayout(){
  const res=await fetch('/__dev/shop-layout');
  if(!res.ok)throw new Error('Layout endpoint is unavailable.');
  const data=await res.json();const decoded=inspectLayout(data.layout);
  if(!decoded.layout)throw new Error(decoded.issues[0].text);
  revision=data.revision;saved=attachAllZones(clone(decoded.layout));if(!undo.length)layout=clone(saved);refresh();
}
refresh();
void loadLayout().catch(e=>status(String(e)));
