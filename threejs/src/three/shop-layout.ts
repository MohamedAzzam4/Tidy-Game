import data from './shop-layout.json';
import type { CabinetSpec } from './cabinets';

export type Vec3 = [number, number, number];
export type Wall = '-x' | '+x' | '-z' | '+z';
export type ShopProp = {
  id: string; kind: string; position: Vec3; size: Vec3; rotation: number; wall?: Wall; planned?: boolean;
};
export type View = { position: Vec3; lookAt: Vec3; fov: number };
export interface ShopLayout {
  version: 1;
  room: { width: number; depth: number; height: number; windows: { centre: number; width: number }[];
    sill: number; head: number; clerestory: [number, number]; door: { centre: number; width: number; height: number }; clock: string };
  cabinets: CabinetSpec[];
  props: ShopProp[];
  scatterSurfaces: { id: string; position: Vec3; size: [number, number]; support: string }[];
  stations: Record<string, View>;
  repairView: View;
  cameras: (View & { name: string })[];
}
export const SHOP_LAYOUT = data as unknown as ShopLayout;
