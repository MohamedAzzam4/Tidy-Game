import { describe, expect, it } from 'vitest';
import { SHOP_LAYOUT } from '../../src/three/shop-layout';
import { approach, inspectLayout, resizeCabinetShelfSection, resizeRoom } from '../../src/three/shop-layout-rules';
import { deriveCabinet, minimumShelfSectionHeight } from '../../src/three/cabinets';

describe('shop layout editor rules', () => {
  it('keeps the cabinet on the floor and its closed base fixed when resizing shelves', () => {
    const layout = structuredClone(SHOP_LAYOUT);
    const cabinet = layout.cabinets[0];
    const base = cabinet.cupboard;
    cabinet.box.min.y = .2;
    resizeCabinetShelfSection(cabinet, -.5, layout.room.height);
    expect(cabinet.box.min.y).toBe(0);
    expect(cabinet.cupboard).toBe(base);
    expect(cabinet.box.max.y - base).toBeCloseTo(minimumShelfSectionHeight(cabinet));
    const short = deriveCabinet(cabinet);

    resizeCabinetShelfSection(cabinet, 100, layout.room.height);
    expect(cabinet.box.max.y).toBe(layout.room.height);
    expect(cabinet.cupboard).toBe(base);
    expect(deriveCabinet(cabinet).shelves).toBeGreaterThan(short.shelves);
  });
  it('migrates the current layout without blocking a save',()=>{
    expect(inspectLayout(SHOP_LAYOUT).issues.filter(i=>!i.warning)).toEqual([]);
  });
  it('moves mounted props, including the planned clock, with their walls and keeps openings in bounds',()=>{
    const layout=structuredClone(SHOP_LAYOUT);
    const clock=layout.props.find(p=>p.id===layout.room.clock)!;
    const poster=layout.props.find(p=>p.id==='shop-poster-0')!;
    resizeRoom(layout,7.5,8,3.4);
    expect(clock.position[2]).toBeCloseTo(-3.95);
    expect(poster.position[0]).toBeCloseTo(-3.735);
    expect(Math.abs(poster.position[2])+poster.size[0]/2).toBeLessThanOrEqual(4);
    expect(layout.room.windows.every(w=>Math.abs(w.centre)+w.width/2<4)).toBe(true);
  });
  it('updates the .30 m approach strip when a cabinet turns and flags a blocked face',()=>{
    const layout=structuredClone(SHOP_LAYOUT);
    const cabinet=layout.cabinets[0];
    expect(approach(cabinet).w).toBe(.30);
    cabinet.facing='-z';
    expect(approach(cabinet).d).toBe(.30);
    cabinet.facing='-x';
    expect(inspectLayout(layout).issues.some(i=>i.ids.includes(`approach:${cabinet.format}`))).toBe(true);
  });
  it('rejects invalid input rather than accepting an invalid room or duplicate cabinet',()=>{
    expect(inspectLayout({version:1}).layout).toBeUndefined();
    const layout=structuredClone(SHOP_LAYOUT);layout.cabinets[0].format=layout.cabinets[1].format;
    expect(inspectLayout(layout).layout).toBeUndefined();
  });
});
