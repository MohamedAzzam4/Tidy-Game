import data from './shop-layout.json';
import type { CabinetSpec } from './cabinets';

export type Vec3 = [number, number, number];
export type Wall = '-x' | '+x' | '-z' | '+z';
export type ShopProp = {
  id: string; kind: string; position: Vec3; size: Vec3; rotation: number; wall?: Wall; planned?: boolean;
};
export type View = { position: Vec3; lookAt: Vec3; fov: number };
/**
 * P01c — a scatter zone.
 *
 * `position` is measured in whichever frame `space` names: the room ('world',
 * the default, which is what every zone written before P01c means) or the
 * support's own frame ('support', stored as the offset from the support's
 * centre and the height above its top). A support-space zone follows its host
 * when the host moves, turns or is resized; a world zone does not.
 *
 * `yawDeg` turns the zone inside that frame, about +Y, positive the same way a
 * prop's `rotation` is positive. On the map (SVG, y down) a zone is therefore
 * drawn with `rotate(-yawDeg)`, exactly as a prop is drawn with
 * `rotate(-rotation)`.
 */
export type ScatterZone = {
  id: string;
  position: Vec3;
  size: [number, number];
  support: string;
  space?: 'support' | 'world';
  yawDeg?: number;
};
export interface ShopLayout {
  version: 1;
  room: { width: number; depth: number; height: number; windows: { centre: number; width: number }[];
    sill: number; head: number; clerestory: [number, number]; door: { centre: number; width: number; height: number }; clock: string };
  cabinets: CabinetSpec[];
  props: ShopProp[];
  scatterSurfaces: ScatterZone[];
  stations: Record<string, View>;
  repairView: View;
  cameras: (View & { name: string })[];
}
export const SHOP_LAYOUT = data as unknown as ShopLayout;
