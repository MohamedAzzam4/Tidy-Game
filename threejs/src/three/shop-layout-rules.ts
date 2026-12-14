import { cabinetId, deriveCabinet, minimumShelfSectionHeight, MIN_CABINET_BASE_HEIGHT, type CabinetSpec } from './cabinets';
import { FORMAT_IDS } from './formats';
import type { ShopLayout, ShopProp, View, Wall } from './shop-layout';

type Rect = { x: number; z: number; w: number; d: number };
export const PROP_KINDS = ['table','bench','stool','plant','poster','clock','pegboard','cart','tray'];
const WALLS: Wall[] = ['-x','+x','-z','+z'];
const n = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const positive = (v: unknown) => n(v) && v > 0;
const vec = (v: unknown, size: number) => Array.isArray(v) && v.length === size && v.every(n);
const key = (v: unknown) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v);
const view = (v: View | undefined) => v && vec(v.position,3) && vec(v.lookAt,3) && n(v.fov) && v.fov > 1 && v.fov < 179 && v.position.some((value,i)=>value!==v.lookAt[i]);
export const propRect = (p: ShopProp): Rect => ({x:p.position[0],z:p.position[2],w:p.size[0],d:p.size[2]});
export const cabinetRect = ({box}: CabinetSpec): Rect => ({x:(box.min.x+box.max.x)/2,z:(box.min.z+box.max.z)/2,w:box.max.x-box.min.x,d:box.max.z-box.min.z});
export function propFootprint(p: ShopProp): Rect {
  const r=propRect(p), a=p.rotation*Math.PI/180;
  return {...r,w:Math.abs(Math.cos(a))*r.w+Math.abs(Math.sin(a))*r.d,d:Math.abs(Math.sin(a))*r.w+Math.abs(Math.cos(a))*r.d};
}
export function approach(c: CabinetSpec): Rect {
  const r=cabinetRect(c), [sign,axis]=c.facing;
  if(axis==='x') return {...r,x:r.x+(sign==='+'?1:-1)*(r.w+.30)/2,w:.30};
  return {...r,z:r.z+(sign==='+'?1:-1)*(r.d+.30)/2,d:.30};
}
const overlap = (a:Rect,b:Rect) => Math.abs(a.x-b.x)<(a.w+b.w)/2-1e-6 && Math.abs(a.z-b.z)<(a.d+b.d)/2-1e-6;
const inside = (a:Rect,b:Rect) => Math.abs(a.x-b.x)+a.w/2<=b.w/2+1e-6 && Math.abs(a.z-b.z)+a.d/2<=b.d/2+1e-6;
const clamp = (v:number,low:number,high:number)=>Math.max(low,Math.min(v,high));

export function resizeCabinetShelfSection(cabinet: CabinetSpec, height: number, roomHeight: number) {
  cabinet.box.min.y = 0;
  const available = Math.max(0, roomHeight - cabinet.cupboard);
  const minimum = Math.min(available, minimumShelfSectionHeight(cabinet));
  cabinet.box.max.y = cabinet.cupboard + clamp(height, minimum, available);
}

/** In-wall offsets stay fixed; along-wall positions clamp to the new endpoints. */
export function resizeRoom(layout: ShopLayout, width: number, depth: number, height: number) {
  const old = { ...layout.room };
  const r=layout.room;
  const mounted=layout.props.filter(p=>p.wall);
  r.width=Math.max(width,r.door.width+.2,...mounted.filter(p=>p.wall?.endsWith('z')).map(p=>p.size[0]+.1));
  r.depth=Math.max(depth,r.windows.reduce((s,w)=>s+w.width+.1,.1),...mounted.filter(p=>p.wall?.endsWith('x')).map(p=>p.size[0]+.1));
  r.height=Math.max(height,r.clerestory[1]+.05,r.door.height+.05,...mounted.map(p=>p.size[1]+.1));
  r.door.centre=clamp(r.door.centre,(-r.width+r.door.width)/2+.05,(r.width-r.door.width)/2-.05);
  const sorted=[...r.windows].sort((a,b)=>a.centre-b.centre);
  let end=-r.depth/2+.05;
  for(const [i,w] of sorted.entries()) {
    const remaining=sorted.slice(i+1).reduce((sum,item)=>sum+item.width+.1,.05);
    w.centre=clamp(w.centre,end+w.width/2,r.depth/2-remaining-w.width/2);
    end=w.centre+w.width/2+.1;
  }
  for(const p of layout.props) if(p.wall){
    const x=p.wall.endsWith('x'), sign=p.wall[0]==='+'?1:-1;
    const normal=x?0:2, tangent=x?2:0;
    const delta=(x?r.width-old.width:r.depth-old.depth)*sign/2;
    p.position[normal]+=delta;
    const radius=(x?r.depth:r.width)/2-p.size[0]/2;
    p.position[tangent]=clamp(p.position[tangent],-Math.max(0,radius),Math.max(0,radius));
    p.position[1]=clamp(p.position[1],p.size[1]/2,r.height-p.size[1]/2);
  }
}

export type Issue = { ids:string[]; text:string; warning?:boolean };
/** Validate the untrusted import/save before any mutation. */
export function inspectLayout(input: unknown): { layout?: ShopLayout; issues: Issue[] } {
  const invalid = (text:string) => ({issues:[{ids:[],text}]});
  try {
    const l=input as ShopLayout;
    if (l?.version!==1 || !l.room || !Array.isArray(l.cabinets) || !Array.isArray(l.props) || !Array.isArray(l.cameras) || !Array.isArray(l.scatterSurfaces)) return invalid('Expected shop layout version 1.');
    const r=l.room;
    if (![r.width,r.depth,r.height].every((v)=>positive(v)&&v<=100) || !Array.isArray(r.windows)||r.windows.length!==3 || !vec(r.clerestory,2) || !n(r.sill)||!n(r.head)||!(0<r.sill&&r.sill<r.head&&r.head<r.clerestory[0]&&r.clerestory[0]<r.clerestory[1]&&r.clerestory[1]<r.height)) return invalid('Invalid room or window heights.');
    if (!r.door || ![r.door.width,r.door.height].every(positive) || !n(r.door.centre)) return invalid('Invalid door.');
    if (!r.windows.every((w)=>n(w.centre)&&positive(w.width))) return invalid('Invalid window bay.');
    if (!l.cabinets.length || new Set(l.cabinets.map(cabinetId)).size!==l.cabinets.length) return invalid('Cabinets need unique IDs.');
    for (const c of l.cabinets) if (!key(cabinetId(c))||!FORMAT_IDS.includes(c.format)||!WALLS.includes(c.facing)||!['cubby','bay','tray','bin','pigeonhole'].includes(c.kind)||!n(c.cupboard)||c.cupboard<0||
      (c.compartments!==undefined&&(!Number.isInteger(c.compartments)||c.compartments<1))||
      (c.shelfHeight!==undefined&&!positive(c.shelfHeight))||
      !(['x','y','z'] as const).every(a=>n(c.box.min[a])&&n(c.box.max[a])&&c.box.max[a]>c.box.min[a])) return invalid('Invalid cabinet dimensions or format.');
    if (!l.props.every(p=>key(p.id)&&PROP_KINDS.includes(p.kind)&&vec(p.position,3)&&vec(p.size,3)&&p.size.every(positive)&&n(p.rotation)&&(!p.wall||WALLS.includes(p.wall))&&(p.planned===undefined||typeof p.planned==='boolean')) || new Set(l.props.map(p=>p.id)).size!==l.props.length) return invalid('Invalid or duplicate prop.');
    if (!l.props.some(p=>p.id===r.clock&&p.kind==='clock')) return invalid('The room clock must reference a clock prop.');
    if (!l.scatterSurfaces.every(s=>key(s.id)&&vec(s.position,3)&&vec(s.size,2)&&s.size.every(positive)&&key(s.support)) || new Set(l.scatterSurfaces.map(s=>s.id)).size!==l.scatterSurfaces.length) return invalid('Invalid or duplicate scatter surface.');
    if (!l.stations || !['home','desk','shelves','bench'].every(k=>view(l.stations[k])) || !Object.values(l.stations).every(view) || !view(l.repairView) || l.cameras.length!==6 || !l.cameras.every((v,i)=>v.name.startsWith(`0${i+1}_`)&&key(v.name)&&view(v))) return invalid('Invalid station, repair view or named camera.');
    const issues: Issue[]=[];
    const room={x:0,z:0,w:r.width,d:r.depth};
    const solid=l.props.filter(p=>!p.wall&&!p.planned).map(p=>({id:p.id,...propFootprint(p)}));
    const cabs=l.cabinets.map(c=>({id:cabinetId(c),...cabinetRect(c)}));
    const objects=[...solid,...cabs];
    const fail=(ids:string[],text:string,warning=false)=>issues.push({ids,text,warning});
    if(Math.abs(r.door.centre)+r.door.width/2>=r.width/2 || r.door.height>=r.height) fail(['door'],'Door crosses the room boundary.');
    const windows=[...r.windows].sort((a,b)=>a.centre-b.centre);
    windows.forEach((w,i)=>{if(Math.abs(w.centre)+w.width/2>r.depth/2 || (i>0 && w.centre-w.width/2 < windows[i-1].centre+windows[i-1].width/2)) fail(['windows'],'Window bays overlap or cross the wall.');});
    for(const p of l.props){
      if(p.wall){ const x=p.wall.endsWith('x'), span=x?r.depth:r.width; if(Math.abs(p.position[x?2:0])+p.size[0]/2>span/2+1e-6 || p.position[1]+p.size[1]/2>r.height+1e-6 || p.position[1]-p.size[1]/2<0)fail([p.id],`${p.id} exceeds its wall.`); }
      else if(!inside(propFootprint(p),room)||p.position[1]<0||p.position[1]+p.size[1]>r.height)fail([p.id],`${p.id} is out of bounds.`);
      if(!p.planned&&((p.kind==='poster'&&(p.size[0]<=.14||p.size[1]<=.14)) || (p.kind==='stool'&&Math.min(...p.size)<=.04) || (['table','bench'].includes(p.kind)&&Math.min(...p.size)<=.18))) fail([p.id],`${p.id} is too small for its geometry.`);
    }
    for(const [i,a] of objects.entries()) for(const b of objects.slice(i+1)) if(overlap(a,b)) fail([a.id,b.id],`${a.id} overlaps ${b.id}.`);
    for(const c of l.cabinets){
      const id=cabinetId(c);
      if(!inside(cabinetRect(c),room)|| c.box.max.y>r.height) fail([id],`${id} cabinet is out of bounds.`);
      if(c.box.min.y!==0) fail([id],`${id} cabinet must sit on the floor.`);
      if(c.cupboard<MIN_CABINET_BASE_HEIGHT) fail([id],`${id} closed base needs at least ${MIN_CABINET_BASE_HEIGHT} m.`);
      try { deriveCabinet(c); } catch (error) { fail([id],`${id}: ${(error as Error).message}`); }
      const corridor=approach(c);
      const blocker=objects.find(b=>b.id!==id&&overlap(corridor,b));
      if(blocker||!inside(corridor,room)) fail([`approach:${id}`,id],`${id}: approach blocked${blocker?` by ${blocker.id}`:''}.`);
      const a=cabinetRect(c), x=c.facing.endsWith('x'), sign=c.facing[0]==='+'?1:-1;
      const span=x?a.d:a.w, tangent=x?a.z:a.x, inner=x?a.w:a.d, centre=x?a.x:a.z;
      let clearance=(x?r.width:r.depth)/2-sign*centre-inner/2;
      for(const b of objects)if(b.id!==id && Math.abs((x?b.z:b.x)-tangent)<(span+(x?b.d:b.w))/2-1e-6){
        const gap=sign*((x?b.x:b.z)-centre)-(inner+(x?b.w:b.d))/2;
        if(gap>=-1e-6){clearance=Math.min(clearance,gap);if(cabs.some(cab=>cab.id===b.id)&&gap<1.50-1e-6)fail([id,b.id],`${id}: cabinet aisle ${gap.toFixed(2)} m (target 1.50 m).`,true);}
      }
      if(clearance-.50<.70-1e-6)fail([id],`${id}: less than 0.70 m walkable after player clearance.`,true);
    }
    for(const s of l.scatterSurfaces){
      const zone={x:s.position[0],z:s.position[2],w:s.size[0],d:s.size[1]};
      const host=l.props.find(p=>p.id===s.support);
      if(s.support==='floor' ? !inside(zone,room)||objects.some(b=>overlap(zone,b)) : !host||!inside(zone,propFootprint(host))) fail([`scatter:${s.id}`],`${s.id}: scatter zone is outside its support or blocked.`);
    }
    return {layout:l,issues};
  } catch { return invalid('Malformed shop layout.'); }
}
