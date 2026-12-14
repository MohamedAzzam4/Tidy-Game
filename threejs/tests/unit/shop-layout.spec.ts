import { describe, expect, it } from 'vitest';
import { SHOP_LAYOUT } from '../../src/three/shop-layout';
import { createFormatCatalogue } from '../../src/three/formats';
import { approach, attachZone, inspectLayout, resizeAttachedZones, resizeCabinetShelfSection, resizeRoom, rotateXZ, zoneCorners, zoneFrame } from '../../src/three/shop-layout-rules';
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

describe('a scatter zone that belongs to a support (P01c)', () => {
  /** A layout with one 2 x 1 table at the origin, and one zone attached to it. */
  const tableLayout = (rotation: number, yawDeg = 45) => {
    const layout = structuredClone(SHOP_LAYOUT);
    const host = layout.props.find((prop) => prop.id === 'table-1')!;
    host.position = [0, 0, 0];
    host.size = [2, 0.78, 1];
    host.rotation = rotation;
    layout.scatterSurfaces = [
      {
        id: 'zone',
        support: 'table-1',
        space: 'support',
        position: [0.3, 0, -0.1],
        size: [0.4, 0.2],
        yawDeg,
      },
    ];
    return { layout, host };
  };

  it('scales a zone with its host: the plan\'s worked example', () => {
    const { layout, host } = tableLayout(0);
    host.size = [3, 0.78, 0.8];
    resizeAttachedZones(layout, host, 2, 1);
    const zone = layout.scatterSurfaces[0];
    expect(zone.position[0]).toBeCloseTo(0.45, 9);
    expect(zone.position[2]).toBeCloseTo(-0.08, 9);
    expect(zone.size[0]).toBeCloseTo(0.32, 9);
    expect(zone.size[1]).toBeCloseTo(0.16, 9);
    expect(zone.yawDeg).toBe(45);
    expect(zone.position[1]).toBe(0);
    const halfW = 0.16;
    const halfD = 0.08;
    const corners = zoneCorners(layout, zone);
    const expected = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
      const local = rotateXZ(sx * halfW, sz * halfD, 45);
      return { x: 0.45 + local.x, z: -0.08 + local.z };
    });
    corners.forEach((corner, index) => {
      expect(corner.x).toBeCloseTo(expected[index].x, 9);
      expect(corner.z).toBeCloseTo(expected[index].z, 9);
    });
  });

  it('follows a host that turns, at 45 and at 90 degrees', () => {
    for (const rotation of [45, 90]) {
      const { layout, host } = tableLayout(rotation, 0);
      const before = zoneFrame(layout, layout.scatterSurfaces[0]);
      const stored = [...layout.scatterSurfaces[0].position];
      const expected = rotateXZ(0.3, -0.1, rotation);
      expect(before.x).toBeCloseTo(expected.x, 9);
      expect(before.z).toBeCloseTo(expected.z, 9);
      expect(before.yaw).toBeCloseTo(rotation, 9);
      expect(layout.scatterSurfaces[0].position).toEqual(stored);
      expect(host.rotation).toBe(rotation);
    }
  });

  it('round-trips a world zone into its host frame and back within a millimetre', () => {
    const { layout } = tableLayout(90, 0);
    const zone = { ...layout.scatterSurfaces[0], space: 'world' as const, position: [1.2, 0.78, 0.35] as [number, number, number] };
    const attached = attachZone(layout, zone);
    expect(attached.space).toBe('support');
    const back = zoneFrame(layout, attached);
    expect(Math.hypot(back.x - 1.2, back.z - 0.35)).toBeLessThan(0.001);
    const reread = JSON.parse(JSON.stringify(attached));
    const afterJson = zoneFrame(layout, reread);
    expect(Math.hypot(afterJson.x - 1.2, afterJson.z - 0.35)).toBeLessThan(0.001);
  });

  it('rejects a corner that is inside the host bounding box but outside its turned top', () => {
    const { layout } = tableLayout(45, 0);
    const zone = layout.scatterSurfaces[0];
    zone.space = 'world';
    zone.position = [1.0, 0.78, 1.0];
    zone.size = [0.1, 0.1];
    const issues = inspectLayout(layout).issues.filter((issue) => issue.ids.includes('scatter:zone'));
    expect(issues.some((issue) => /hangs off/.test(issue.text))).toBe(true);
    zone.position = [0, 0.78, 0];
    zone.size = [1.0, 0.4];
    const clean = inspectLayout(layout).issues.filter((issue) => issue.ids.includes('scatter:zone'));
    expect(clean).toEqual([]);
  });

  it('rejects a zone that floats above its host, sits on a planned prop, or names one that is not there', () => {
    const { layout } = tableLayout(0, 0);
    const zone = layout.scatterSurfaces[0];
    zone.space = 'world';
    zone.size = [0.4, 0.2];
    zone.position = [0, 0.78 + 0.002, 0];
    expect(inspectLayout(layout).issues.some((issue) => /from the top of/.test(issue.text))).toBe(true);

    zone.position = [0, 0.78, 0];
    zone.support = 'pegboard';
    expect(inspectLayout(layout).issues.some((issue) => /planned and not rendered/.test(issue.text))).toBe(true);

    zone.support = 'nowhere';
    expect(inspectLayout(layout).issues.some((issue) => /not in the layout/.test(issue.text))).toBe(true);
  });

  it('keeps a floor zone in the room frame and refuses to attach one', () => {
    const { layout } = tableLayout(0, 0);
    const floor = layout.scatterSurfaces[0];
    floor.support = 'floor';
    floor.space = 'world';
    floor.position = [-1.7, 0, 2.4];
    floor.size = [2.9, 1.2];
    expect(inspectLayout(layout).issues.filter((issue) => issue.ids.includes('scatter:zone'))).toEqual([]);
    expect(attachZone(layout, floor).space).toBe('world');
    floor.space = 'support';
    expect(inspectLayout(layout).issues.some((issue) => /cannot be attached to the floor/.test(issue.text))).toBe(true);
  });

  it('leaves a world zone alone when its host resizes', () => {
    const { layout, host } = tableLayout(0, 0);
    const zone = layout.scatterSurfaces[0];
    zone.space = 'world';
    const before = { position: [...zone.position], size: [...zone.size] };
    host.size = [3, 0.78, 0.8];
    resizeAttachedZones(layout, host, 2, 1);
    expect(zone.position).toEqual(before.position);
    expect(zone.size).toEqual(before.size);
  });
});

describe('the layout at every size the shop supports (P02a)', () => {
  it('has no blocking issue at any integer percent from 100 to 150', () => {
    // P02a item 8. The old planning check ran at three sizes; this runs all 51,
    // each with its own catalogue, and reports the size in the failure message.
    const failures: string[] = [];
    for (let percent = 100; percent <= 150; percent += 1) {
      const checked = inspectLayout(SHOP_LAYOUT, createFormatCatalogue(percent));
      if (!checked.layout) {
        failures.push(`${percent}%: the layout was rejected`);
        continue;
      }
      for (const issue of checked.issues) {
        if (!issue.warning) failures.push(`${percent}%: ${issue.text}`);
      }
    }
    expect(failures).toEqual([]);
  });
});
