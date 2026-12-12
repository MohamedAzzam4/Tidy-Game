import { SHOP_LAYOUT, type ShopLayout, type ShopProp, type Vec3 } from './three/shop-layout';
import { deriveCabinet, type Facing } from './three/cabinets';
import { approach, cabinetRect, inspectLayout, PROP_KINDS, propFootprint, propRect, resizeRoom } from './three/shop-layout-rules';

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = document.querySelector('svg')!;
const status = (text: string) => { el('status').textContent = text; };
const clone = (s: ShopLayout) => structuredClone(s);
let revision = '';
let saved = clone(SHOP_LAYOUT), layout = clone(saved);
const undo: ShopLayout[] = [], redo: ShopLayout[] = [];
const layers = new Set(['cabinets','props','scatter','cameras','validation']);
let selection = 'room', zoom = 1, panX = 0, panZ = 0;
let drag: { start: DOMPoint; worldInverse: DOMMatrix; previous: ShopLayout; target: string; panX: number; panZ: number; pointer: number } | undefined;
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
function turn(){const c=layout.cabinets.find(c=>`cab:${c.format}`===selection);const p=layout.props.find(p=>`prop:${p.id}`===selection);if(c)edit(()=>{c.facing=directions[(directions.indexOf(c.facing)+1)%4];});else if(p&&!p.wall)edit(()=>{p.rotation=(p.rotation+90)%360;});}
function refresh(panel=true){
  const {width:w,depth:d}=layout.room;
  const span=Math.max(w,d)+2;
  const vw=span/zoom;
  const vh=vw*Math.max(.5,svg.clientHeight/Math.max(1,svg.clientWidth));
  const actualH=Math.max(vh,(d+1.7)/zoom), actualW=actualH/Math.max(.5,svg.clientHeight/Math.max(1,svg.clientWidth));
  svg.setAttribute('viewBox',`${panX-actualW/2} ${panZ-actualH/2} ${actualW} ${actualH}`);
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
  if(layers.has('scatter'))for(const s of layout.scatterSurfaces){const id=`scatter:${s.id}`;rect({x:s.position[0],z:s.position[2],w:s.size[0],d:s.size[1]},{fill:'#8abbb538',stroke:bad(id)?'#bd3345':'#478f83','stroke-width':.026,'stroke-dasharray':'.10 .07','data-item':id});label(s.position[0],s.position[2],s.id,'#386e65',.14);}
  if(layers.has('cabinets'))for(const c of layout.cabinets){
    const r=cabinetRect(c), id=`cab:${c.format}`;
    if(layers.has('validation'))rect(approach(c),{fill:bad(`approach:${c.format}`)?'#eb8c92':'#b1d9ac','pointer-events':'none'});
    rect(r,{fill:bad(c.format)?'#eb8c92':'#bb8658',stroke:selection===id?'#173f3a':'#794e37','stroke-width':selection===id?.065:.028,'data-item':id});
    const a=approach(c), span=.15;
    const edge = c.facing.endsWith('x') ? {x1:a.x+(c.facing==='+x'?-span:span),x2:a.x+(c.facing==='+x'?-span:span),y1:r.z-r.d/2,y2:r.z+r.d/2}
      : {x1:r.x-r.w/2,x2:r.x+r.w/2,y1:a.z+(c.facing==='+z'?-span:span),y2:a.z+(c.facing==='+z'?-span:span)};
    add('line',{...edge,stroke:'#357b67','stroke-width':.065,'pointer-events':'none'});
    add('line',{x1:r.x,x2:a.x,y1:r.z,y2:a.z,stroke:'#544337','stroke-width':.024,'pointer-events':'none'});
    label(a.x,a.z+.050,{'-x':'←','+x':'→','-z':'↑','+z':'↓'}[c.facing],'#251f21',.30);
    label(r.x,r.z+.052,c.format.replace('_',' '));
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
    const self=kind==='cab'?layout.cabinets.find(c=>c.format===id):kind==='prop'?layout.props.find(p=>p.id===id):undefined;
    if(self){
      const rect='box' in self?cabinetRect(self):propFootprint(self);
      const others=[...layout.cabinets.filter(c=>c.format!==id).map(c=>({id:c.format,rect:cabinetRect(c)})),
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
    const c=layout.cabinets.find(c=>c.format===id);if(c){
      for(const axis of ['x','y','z'] as const)field(`Size ${axis} (m)`,c.box.max[axis]-c.box.min[axis],v=>{if(v>0)c.box.max[axis]=c.box.min[axis]+v;});
      field('Cupboard (m)',c.cupboard,v=>{if(v>=0)c.cupboard=v;});button(`Facing ${c.facing} · rotate`,turn);
      const p=document.createElement('p');try{const d=deriveCabinet(c);p.textContent=`${d.columns} columns × ${d.shelves} shelves · ${d.shelfPitch.toFixed(4)} m pitch · 32 rows fit`;}catch{p.textContent='32 rows do not fit.';p.className='error';} box.append(p);
    }
  }else if(kind==='prop'){
    const p=layout.props.find(p=>p.id===id);if(p){
      p.size.forEach((v,i)=>field(`Size ${'XYZ'[i]} (m)`,v,n=>{if(n>0)p.size[i]=n;}));
      if(!p.wall)field('Rotation (degrees)',p.rotation,n=>{p.rotation=n;});
      if(p.wall)field('Mount height (m)',p.position[1],n=>{p.position[1]=n;});
      if(p.planned){const badge=document.createElement('p');badge.textContent='Planned · excluded from 3D preview';box.append(badge);}
      button('Duplicate prop',()=>appendProp(p));
      if(p.id!==layout.room.clock)button('Delete prop',()=>edit(()=>{layout.props=layout.props.filter(r=>r!==p);selection='room';}));
    }
  }else if(kind==='scatter'){
    const s=layout.scatterSurfaces.find(s=>s.id===id);if(s)s.size.forEach((n,i)=>field(`Size ${'XZ'[i]} (m)`,n,v=>{if(v>0)s.size[i]=v;}));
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
const point=(e:PointerEvent)=>new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
svg.addEventListener('pointerdown',e=>{
  if(e.button!==0&&e.button!==1)return;
  const target=e.button===1?'':(e.target as Element).closest('[data-item]')?.getAttribute('data-item')??'';
  drag={start:point(e),worldInverse:svg.getScreenCTM()!.inverse(),previous:clone(layout),target,panX,panZ,pointer:e.pointerId};
  if(target)selection=target.startsWith('room:')?'room':target.startsWith('view:')?target.split(':').slice(0,2).join(':'):target;
  else selection='room';
  svg.setPointerCapture(e.pointerId);refresh();
});
svg.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return;
  const m=new DOMPoint(e.clientX,e.clientY).matrixTransform(drag.worldInverse), dx=m.x-drag.start.x,dz=m.y-drag.start.y, [kind,id,handle]=drag.target.split(':');
  if(!kind){panX=drag.panX-dx;panZ=drag.panZ-dz;refresh(false);return;}
  layout=clone(drag.previous);
  const move=(value:Vec3,axis?:0|2)=>{if(axis!==2)value[0]=snap(value[0]+dx,e.shiftKey);if(axis!==0)value[2]=snap(value[2]+dz,e.shiftKey);};
  if(kind==='room')resizeRoom(layout,id==='width'?snap(layout.room.width+2*dx,e.shiftKey):layout.room.width,id==='depth'?snap(layout.room.depth+2*dz,e.shiftKey):layout.room.depth,layout.room.height);
  else if(kind==='window')layout.room.windows[Number(id)].centre=snap(layout.room.windows[Number(id)].centre+dz,e.shiftKey);
  else if(kind==='door')layout.room.door.centre=snap(layout.room.door.centre+dx,e.shiftKey);
  else if(kind==='cab'){
    const c=layout.cabinets.find(c=>c.format===id)!;
    const x=snap(c.box.min.x+dx,e.shiftKey)-c.box.min.x,z=snap(c.box.min.z+dz,e.shiftKey)-c.box.min.z;
    c.box.min.x+=x;c.box.max.x+=x;c.box.min.z+=z;c.box.max.z+=z;
  }else if(kind==='prop'){
    const p=layout.props.find(p=>p.id===id)!;const old=[...p.position];move(p.position,p.wall?(p.wall.endsWith('x')?2:0):undefined);
    for(const s of layout.scatterSurfaces.filter(s=>s.support===p.id)){s.position[0]+=p.position[0]-old[0];s.position[2]+=p.position[2]-old[2];}
  }else if(kind==='scatter')move(layout.scatterSurfaces.find(s=>s.id===id)!.position);
  else if(kind==='view'){const v=views().find(([name])=>name===id)?.[1];if(v)move(v[handle as 'position'|'lookAt']);}
  refresh(false);
});
svg.addEventListener('pointerup',()=>{if(drag){const previous=drag.previous;drag=undefined;checkpoint(previous);}});
svg.addEventListener('pointercancel',()=>{if(drag){layout=drag.previous;drag=undefined;refresh();}});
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
const json=()=>JSON.stringify(layout,null,2)+'\n';
el('export').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json()],{type:'application/json'}));a.download='shop-layout.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
el('copy').onclick=async()=>{try{await navigator.clipboard.writeText(json());status('JSON copied.');}catch{status('Clipboard unavailable. Use Export JSON.');}};
const file=el<HTMLInputElement>('file');el('import').onclick=()=>file.click();
file.onchange=async()=>{try{const input=file.files?.[0];if(!input)return;const parsed=inspectLayout(JSON.parse(await input.text()));if(!parsed.layout){status(parsed.issues[0].text);return;}const next=parsed.layout;edit(()=>{layout=next;selection='room';});status('Imported as an unsaved draft.');}catch{status('Could not read the JSON.');}finally{file.value='';}};
el('preview').onclick=async()=>{
  const fail=inspectLayout(layout).issues.find(i=>!i.warning);if(fail){status(`Not saved: ${fail.text}`);return;}
  if(!revision){status('The save connection is not ready. Reload the editor.');return;}
  const draft=clone(layout);
  const stock=el<HTMLSelectElement>('stock').value;
  const saveButton=el<HTMLButtonElement>('preview');
  saveButton.disabled=true;
  try{
    const res=await fetch('/__dev/shop-layout',{method:'POST',headers:{'Content-Type':'application/json','If-Match':revision},body:JSON.stringify(draft)});
    const result=await res.json();if(!res.ok)throw new Error(result.error);
    revision=result.revision;saved=draft;status('Saved. Opening the shop preview.');
    const url='/?shop=1&layoutPreview=1'+(stock?'&formats=all':'');
    window.location.assign(url);
  }catch(e){status(`Not saved: ${e instanceof Error?e.message:String(e)}`);}
  finally{saveButton.disabled=false;}
};
refresh();
void fetch('/__dev/shop-layout').then(async res=>{
  if(!res.ok)throw new Error('Layout endpoint is unavailable.');const data=await res.json();const decoded=inspectLayout(data.layout);if(!decoded.layout)throw new Error(decoded.issues[0].text);revision=data.revision;saved=clone(decoded.layout);if(!undo.length)layout=clone(saved);refresh();
}).catch(e=>status(String(e)));
