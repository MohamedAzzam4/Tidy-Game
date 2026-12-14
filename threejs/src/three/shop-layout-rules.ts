import { cabinetId, deriveCabinet, minimumShelfSectionHeight, MIN_CABINET_BASE_HEIGHT, type CabinetSpec } from './cabinets';
import { FORMATS, type Format } from './formats';
import { FORMAT_IDS } from './formats';
import type { ScatterZone, ShopLayout, ShopProp, View, Wall } from './shop-layout';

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

export function resizeCabinetShelfSection(cabinet: CabinetSpec, height: number, roomHeight: number, catalogue: readonly Format[] = FORMATS) {
  cabinet.box.min.y = 0;
  const available = Math.max(0, roomHeight - cabinet.cupboard);
  const minimum = Math.min(available, minimumShelfSectionHeight(cabinet, catalogue));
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

// --- P01c: the one frame that support-attached things live in ---------------
//
// A zone attached to a support is stored as an offset from the support's centre
// and a height above its top, plus its own yaw. Everything that has to know
// where the zone really is - validation, the SVG, the drag handles, the editor's
// preview and the intake scatter - goes through the functions below, so there is
// one answer rather than four that agree until a support is turned.
//
// Convention, and it is the editor's own: +Y is up, a yaw of 0 means the zone's
// width runs along +x and its depth along +z, and a positive yaw turns the zone
// about +Y in the sense `rotatePoint` turns a handle (x·c − z·s, x·s + z·c). The
// map is SVG with y pointing down, so it draws with `rotate(-yawDeg)`.

export type Frame = { x: number; z: number; yaw: number };
export type ZoneRect = { x: number; z: number; w: number; d: number; yawDeg: number };
export type Point = { x: number; z: number };

export const zoneSpace = (zone: ScatterZone): 'support' | 'world' => zone.space ?? 'world';
export const zoneYawDeg = (zone: ScatterZone): number => zone.yawDeg ?? 0;
/** A zone on the floor has no host to be attached to. */
export const FLOOR_SUPPORT = 'floor';

const yawRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Rotate a local offset into world by a yaw in degrees. */
export const rotateXZ = (x: number, z: number, yawDeg: number): Point => {
  const a = yawRadians(yawDeg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c - z * s, z: x * s + z * c };
};

/** The support's own frame: its centre and the yaw its rotation gives it. */
export const propFrame = (prop: ShopProp): Frame => ({
  x: prop.position[0],
  z: prop.position[2],
  yaw: prop.rotation,
});

export const supportProp = (layout: ShopLayout, supportId: string): ShopProp | undefined =>
  layout.props.find((prop) => prop.id === supportId);

/**
 * The zone's centre and yaw in world terms. A world zone is already there; a
 * support-space zone is projected through its host, so turning the host turns
 * the zone with it.
 */
export function zoneFrame(layout: ShopLayout, zone: ScatterZone): Frame {
  if (zoneSpace(zone) === 'world') {
    return { x: zone.position[0], z: zone.position[2], yaw: zoneYawDeg(zone) };
  }
  const host = supportProp(layout, zone.support);
  if (!host) return { x: zone.position[0], z: zone.position[2], yaw: zoneYawDeg(zone) };
  const frame = propFrame(host);
  const offset = rotateXZ(zone.position[0], zone.position[2], frame.yaw);
  return { x: frame.x + offset.x, z: frame.z + offset.z, yaw: frame.yaw + zoneYawDeg(zone) };
}

/** The zone's four corners in world space, in order, never axis-aligned for a turned host. */
export function zoneCorners(layout: ShopLayout, zone: ScatterZone): Point[] {
  const frame = zoneFrame(layout, zone);
  const [w, d] = zone.size;
  const corners: Point[] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const local = rotateXZ((sx * w) / 2, (sz * d) / 2, frame.yaw);
    corners.push({ x: frame.x + local.x, z: frame.z + local.z });
  }
  return corners;
}

/** What the map draws: centre, size and the yaw to turn it by. */
export const zoneRect = (layout: ShopLayout, zone: ScatterZone): ZoneRect => {
  const frame = zoneFrame(layout, zone);
  return { x: frame.x, z: frame.z, w: zone.size[0], d: zone.size[1], yawDeg: frame.yaw };
};

/** The height a zone sits at: its own for a world zone, its host's top plus its offset for an attached one. */
export function zoneWorldY(layout: ShopLayout, zone: ScatterZone): number {
  if (zoneSpace(zone) === 'world') return zone.position[1];
  const host = supportProp(layout, zone.support);
  if (!host) return zone.position[1];
  return host.position[1] + host.size[1] + zone.position[1];
}

/**
 * Express a zone in its support's frame, without touching the room: the inverse
 * of `zoneFrame`. A zone that is already attached is returned unchanged, and a
 * floor zone has no frame to be expressed in, so it stays where it is.
 */
export function attachZone(layout: ShopLayout, zone: ScatterZone): ScatterZone {
  if (zoneSpace(zone) === 'support') return zone;
  const host = supportProp(layout, zone.support);
  if (!host || zone.support === FLOOR_SUPPORT) return zone;
  const frame = propFrame(host);
  const dx = zone.position[0] - frame.x;
  const dz = zone.position[2] - frame.z;
  const local = rotateXZ(dx, dz, -frame.yaw);
  return {
    ...zone,
    space: 'support',
    position: [local.x, zone.position[1] - (host.position[1] + host.size[1]), local.z],
    yawDeg: zoneYawDeg(zone) - frame.yaw,
  };
}

/** Normalise every zone in memory. Nothing is written until the editor saves. */
export function attachAllZones(layout: ShopLayout): ShopLayout {
  return { ...layout, scatterSurfaces: layout.scatterSurfaces.map((zone) => attachZone(layout, zone)) };
}

/**
 * Move a zone's centre, given a world point the player dragged it to. A world
 * zone takes the point; an attached zone stores the inverse projection, so it
 * keeps following its host afterwards.
 */
export function setZoneWorldCentre(layout: ShopLayout, zone: ScatterZone, x: number, z: number): void {
  if (zoneSpace(zone) === 'world') {
    zone.position[0] = x;
    zone.position[2] = z;
    return;
  }
  const host = supportProp(layout, zone.support);
  if (!host) {
    zone.position[0] = x;
    zone.position[2] = z;
    return;
  }
  const frame = propFrame(host);
  const local = rotateXZ(x - frame.x, z - frame.z, -frame.yaw);
  zone.position[0] = local.x;
  zone.position[2] = local.z;
}

/**
 * A host changed size. An attached zone keeps its place proportionally in the
 * host's own axes and scales uniformly by the smaller ratio, so a rectangle
 * never shears; its height above the top is unchanged because it is measured
 * from the top.
 */
export function resizeAttachedZones(layout: ShopLayout, host: ShopProp, oldW: number, oldD: number): void {
  if (oldW <= 0 || oldD <= 0) return;
  const xScale = host.size[0] / oldW;
  const zScale = host.size[2] / oldD;
  const uniform = Math.min(xScale, zScale);
  for (const zone of layout.scatterSurfaces) {
    if (zone.support !== host.id || zoneSpace(zone) !== 'support') continue;
    zone.position[0] *= xScale;
    zone.position[2] *= zScale;
    zone.size[0] *= uniform;
    zone.size[1] *= uniform;
  }
}

export type Issue = { ids:string[]; text:string; warning?:boolean };
/** Validate the untrusted import/save before any mutation. */
export function inspectLayout(input: unknown, catalogue: readonly Format[] = FORMATS): { layout?: ShopLayout; issues: Issue[] } {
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
    if (!l.scatterSurfaces.every(s=>key(s.id)&&vec(s.position,3)&&vec(s.size,2)&&s.size.every(positive)&&key(s.support)&&(s.space===undefined||s.space==='support'||s.space==='world')&&(s.yawDeg===undefined||n(s.yawDeg))) || new Set(l.scatterSurfaces.map(s=>s.id)).size!==l.scatterSurfaces.length) return invalid('Invalid or duplicate scatter surface.');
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
    // P01c: every zone has to be somewhere a tape could actually rest - on the
    // top of something that renders, inside that top when it is turned, or on
    // the floor inside the room. The containment test uses the rotated top, not
    // its bounding box, so a corner in the corner of the box is still outside.
    for(const zone of l.scatterSurfaces){
      const id=`scatter:${zone.id}`;
      const space=zoneSpace(zone);
      if(zone.support===FLOOR_SUPPORT){
        if(space==='support') fail([id],`${zone.id} cannot be attached to the floor.`);
        if(zoneCorners(l,zone).some(corner=>Math.abs(corner.x)>r.width/2+1e-6||Math.abs(corner.z)>r.depth/2+1e-6)) fail([id],`${zone.id} runs outside the room.`);
        const rect=zoneRect(l,zone);
        if(objects.some(b=>overlap({x:rect.x,z:rect.z,w:rect.w,d:rect.d},b))) fail([id],`${zone.id} runs into something standing on the floor.`);
        continue;
      }
      const host=supportProp(l,zone.support);
      if(!host){ fail([id],`${zone.id} rests on ${zone.support}, which is not in the layout.`); continue; }
      if(host.planned){ fail([id],`${zone.id} rests on ${zone.support}, which is planned and not rendered.`); continue; }
      if(host.wall){ fail([id],`${zone.id} rests on ${zone.support}, which is mounted on a wall and has no top.`); continue; }
      const top=host.position[1]+host.size[1];
      const y=zoneWorldY(l,zone);
      if(Math.abs(y-top)>0.001) fail([id],`${zone.id} sits ${Math.abs(y-top).toFixed(3)} m from the top of ${host.id}.`);
      const frame=propFrame(host);
      for(const corner of zoneCorners(l,zone)){
        const local=rotateXZ(corner.x-frame.x,corner.z-frame.z,-frame.yaw);
        if(Math.abs(local.x)>host.size[0]/2+1e-6||Math.abs(local.z)>host.size[2]/2+1e-6){ fail([id],`${zone.id} hangs off the top of ${host.id}.`); break; }
      }
    }
    for(const c of l.cabinets){
      const id=cabinetId(c);
      if(!inside(cabinetRect(c),room)|| c.box.max.y>r.height) fail([id],`${id} cabinet is out of bounds.`);
      if(c.box.min.y!==0) fail([id],`${id} cabinet must sit on the floor.`);
      if(c.cupboard<MIN_CABINET_BASE_HEIGHT) fail([id],`${id} closed base needs at least ${MIN_CABINET_BASE_HEIGHT} m.`);
      try { deriveCabinet(c, catalogue); } catch (error) { fail([id],`${id}: ${(error as Error).message}`); }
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
    // The zone checks live with the zone frame above (P01c): this loop used to
    // read `position` as a world centre and test it against the support's
    // bounding box, which is wrong twice over once a zone can be attached to a
    // turned host.
    return {layout:l,issues};
  } catch { return invalid('Malformed shop layout.'); }
}
