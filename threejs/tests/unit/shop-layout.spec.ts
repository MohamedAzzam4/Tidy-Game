import { describe, expect, it } from 'vitest';
import { SHOP_LAYOUT } from '../../src/three/shop-layout';
import { approach, inspectLayout, resizeCabinetShelfSection, resizeRoom } from '../../src/three/shop-layout-rules';
import { cabinetId, deriveCabinet, minimumShelfSectionHeight } from '../../src/three/cabinets';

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
  it('puts the .30 m approach strip on the face a cabinet opens from, and flags a blocked face',()=>{
    // P01b: the strip is 0.30 m thick *along the facing axis* and as wide as the
    // cabinet across it. The old fixture read `.w` as the 0.30 m, which was only
    // true for a cabinet facing along x; cabinet[0] faces -z, so its strip is
    // 0.30 m deep and 2.10 m wide. The assertions derive the axis from `facing`
    // and check the strip's geometry, not the formula that produced it.
    const layout=structuredClone(SHOP_LAYOUT);
    const cabinet=layout.cabinets[0];
    const thinAxis=(facing:string)=>facing.endsWith('x')?'w':'d';
    const wideAxis=(facing:string)=>facing.endsWith('x')?'d':'w';
    const box={w:cabinet.box.max.x-cabinet.box.min.x,d:cabinet.box.max.z-cabinet.box.min.z};

    for (const facing of ['-z','+z','-x','+x'] as const) {
      cabinet.facing=facing;
      const rect=approach(cabinet);
      expect(rect[thinAxis(facing)],facing).toBeCloseTo(.30,9);
      expect(rect[wideAxis(facing)],facing).toBeCloseTo(facing.endsWith('x')?box.d:box.w,9);
      // The strip sits entirely outside the cabinet, on the face it opens from.
      const sign=facing[0]==='+'?1:-1;
      const axis=facing[1] as 'x'|'z';
      const centre=(cabinet.box.min[axis]+cabinet.box.max[axis])/2;
      const reach=(axis==='x'?box.w:box.d)/2;
      const stripCentre=axis==='x'?rect.x:rect.z;
      expect(sign*(stripCentre-centre),facing).toBeGreaterThan(reach-1e-9);
    }

    // The clear face and the blocked one, both named: the standard cabinet
    // opens at the back wall with nothing in front of it, and standard-2 stands
    // directly in the strip when it is turned around.
    const approachIssues=()=>inspectLayout(layout).issues.filter(i=>i.ids.includes(`approach:${cabinetId(cabinet)}`));
    cabinet.facing='-z';
    expect(approachIssues()).toHaveLength(0);
    cabinet.facing='+z';
    expect(approachIssues().length).toBeGreaterThan(0);
  });

  it('rejects invalid input rather than accepting an invalid room or duplicate cabinet',()=>{
    expect(inspectLayout({version:1}).layout).toBeUndefined();
    const layout=structuredClone(SHOP_LAYOUT);layout.cabinets[0].format=layout.cabinets[1].format;
    expect(inspectLayout(layout).layout).toBeUndefined();
  });
});
