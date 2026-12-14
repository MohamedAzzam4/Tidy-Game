import { describe, expect, it } from 'vitest';
import {
  CABINETS,
  CABINET_SPECS,
  CABINET_SHELF,
  cabinetColliders,
  cabinetId,
  cabinetOf,
  deriveCabinet,
  minimumCabinetFootprint,
  minimumShelfSectionHeight,
  rowChannels,
  slotWorld,
  type Cabinet,
  type CabinetSpec,
} from '../../src/three/cabinets';
import { buildSlotKeyMaps, checkOneToOne, planCabinetSlots, tapesFromSlots } from '../../src/three/board';
import { createFormatCatalogue, formatOf, FORMAT_IDS } from '../../src/three/formats';
import { TAPE_SIZE } from '../../src/three/layout';
import { approach } from '../../src/three/shop-layout-rules';

describe('cabinet capacity', () => {
  it('packs tapes into each compartment without sharing space with its dividers', () => {
    for (const cabinet of CABINETS) {
      const format = formatOf(cabinet.format);
      expect(cabinet.rows).toBe(cabinet.columns * cabinet.shelves);
      expect(cabinet.slotsPerRow).toBeGreaterThan(0);
      expect(cabinet.rowLength).toBeLessThan(cabinet.bayWidth);
      expect(cabinet.rowLength + cabinet.slotPitch).toBeGreaterThan(cabinet.bayWidth - .008 - 1e-9);
      expect(cabinet.shelfPitch - CABINET_SHELF).toBeGreaterThan(format.widthM);
    }
  });

  it('fits a tape at the format minimums and rejects a shallower or narrower cabinet', () => {
    for (const format of FORMAT_IDS) {
      const base = cabinetOf(format);
      const spec = { ...base, facing: '+z' as const, compartments: 1, shelfHeight: undefined };
      const { width, depth } = minimumCabinetFootprint(spec);
      spec.box = {
        min: { x: 0, y: 0, z: 0 },
        max: { x: width, y: spec.cupboard + minimumShelfSectionHeight(spec), z: depth },
      };
      const cabinet = deriveCabinet(spec);
      expect(cabinet.rows).toBe(1);
      expect(cabinet.slotsPerRow).toBe(1);
      spec.box.max.z -= .001;
      expect(() => deriveCabinet(spec)).toThrow('footprint');
      spec.box.max.z = depth;
      spec.box.max.x -= .001;
      expect(() => deriveCabinet(spec)).toThrow('footprint');
    }
  });

  it('adds width and height capacity, including for a second cabinet of the same format', () => {
    const first = cabinetOf('standard');
    const spec = { ...first, compartments: first.columns, shelfHeight: first.shelfPitch - CABINET_SHELF };
    const axis = spec.facing.endsWith('x') ? 'z' : 'x';
    const second = deriveCabinet({
      ...spec, id: 'another-standard',
      box: { min: spec.box.min, max: {
        ...spec.box.max,
        [axis]: spec.box.max[axis] + first.columns * first.slotPitch * 2,
        y: spec.box.max.y + first.shelfPitch,
      } },
    });
    expect(second.slotsPerRow).toBe(first.slotsPerRow + 2);
    expect(second.shelves).toBe(first.shelves + 1);
    const plan = planCabinetSlots([first, second]);
    expect(plan.slots.length).toBe(first.rows * first.slotsPerRow + second.rows * second.slotsPerRow);
    expect(checkOneToOne(plan, tapesFromSlots(plan))).toEqual([]);
  });
});

describe('slotWorld', () => {
  /** Half a tape, so a slot's centre is inside the carcass by a real margin. */
  const insideCarcass = (cabinet: Cabinet, point: { x: number; y: number; z: number }): boolean => {
    const format = formatOf(cabinet.format);
    const { min, max } = cabinet.box;
    const faceIsX = cabinet.facing.endsWith('x');
    const halfX = (faceIsX ? format.depthM : format.thicknessM) / 2;
    const halfZ = (faceIsX ? format.thicknessM : format.depthM) / 2;
    return (
      point.x > min.x + halfX - 1e-9 &&
      point.x < max.x - halfX + 1e-9 &&
      point.y > min.y + format.widthM / 2 - 1e-9 &&
      point.y < max.y - format.widthM / 2 + 1e-9 &&
      point.z > min.z + halfZ - 1e-9 &&
      point.z < max.z - halfZ + 1e-9
    );
  };

  it('places every slot inside its carcass', () => {
    for (const cabinet of CABINETS) {
      for (let row = 0; row < cabinet.rows; row += 1) {
        for (let slot = 0; slot < cabinet.slotsPerRow; slot += 1) {
          const point = slotWorld(cabinet, row, slot);
          expect(
            insideCarcass(cabinet, point),
            `${cabinet.format} row ${row} slot ${slot} at ${point.toArray().join(', ')}`,
          ).toBe(true);
        }
      }
    }
  });

  it('places every tape behind the face it is opened from, never in front of it', () => {
    for (const cabinet of CABINETS) {
      for (let row = 0; row < cabinet.rows; row += 1) {
        const point = slotWorld(cabinet, row, 0);
        if (cabinet.facing === '+x') expect(point.x).toBeLessThan(cabinet.box.max.x);
        if (cabinet.facing === '-x') expect(point.x).toBeGreaterThan(cabinet.box.min.x);
        if (cabinet.facing === '+z') expect(point.z).toBeLessThan(cabinet.box.max.z);
        if (cabinet.facing === '-z') expect(point.z).toBeGreaterThan(cabinet.box.min.z);
      }
    }
  });

  /**
   * P01b: the axis a cabinet's rows walk along is fixed by the face it opens
   * from, not by the room. A cabinet opening on +x/-x runs its shelves along z;
   * one opening on +z/-z runs them along x. The old fixtures assumed z for
   * every cabinet, which passed while every cabinet faced the same way and
   * broke the moment the layout turned one.
   */
  const alongAxis = (cabinet: Cabinet): 'x' | 'z' => (cabinet.facing.endsWith('x') ? 'z' : 'x');
  const crossAxis = (cabinet: Cabinet): 'x' | 'z' => (alongAxis(cabinet) === 'x' ? 'z' : 'x');

  it('walks rows along a shelf, then up, on every facing', () => {
    for (const cabinet of CABINETS) {
      const along = alongAxis(cabinet);
      const cross = crossAxis(cabinet);
      const first = slotWorld(cabinet, 0, 0);
      const second = slotWorld(cabinet, 1, 0);
      const nextShelf = slotWorld(cabinet, cabinet.columns, 0);
      const label = `${cabinetId(cabinet)} facing ${cabinet.facing}`;

      // Same shelf: same height, one column pitch along the shelf, and no
      // movement across it.
      expect(second.y, label).toBeCloseTo(first.y, 6);
      expect(Math.abs(second[along] - first[along]), label).toBeCloseTo(cabinet.columnPitch, 6);
      expect(second[cross], label).toBeCloseTo(first[cross], 6);

      // Next shelf: the same column, one shelf pitch higher, no movement along.
      expect(nextShelf.y - first.y, label).toBeCloseTo(cabinet.shelfPitch, 6);
      expect(nextShelf[along], label).toBeCloseTo(first[along], 6);
      expect(nextShelf[cross], label).toBeCloseTo(first[cross], 6);
    }
  });

  it('gives each row distinct slot positions, in order, on every facing', () => {
    for (const cabinet of CABINETS) {
      const along = alongAxis(cabinet);
      const cross = crossAxis(cabinet);
      const channel = rowChannels(cabinet)[0];
      const label = `${cabinetId(cabinet)} facing ${cabinet.facing}`;
      for (let slot = 1; slot < cabinet.slotsPerRow; slot += 1) {
        const previous = slotWorld(cabinet, 0, slot - 1);
        const current = slotWorld(cabinet, 0, slot);
        expect(current[along] - previous[along], label).toBeCloseTo(cabinet.slotPitch, 6);
        expect(current[cross], label).toBeCloseTo(previous[cross], 6);
        expect(current.y, label).toBeCloseTo(previous.y, 6);
      }
      // End-slot containment: the first and last slot centres are inside the
      // row's own channel, so the row can be aimed at from either end.
      expect(channel.containsPoint(slotWorld(cabinet, 0, 0)), label).toBe(true);
      expect(channel.containsPoint(slotWorld(cabinet, 0, cabinet.slotsPerRow - 1)), label).toBe(true);
    }
  });
});

describe('the room the cabinets stand in', () => {
  it('never overlaps two cabinets', () => {
    for (let a = 0; a < CABINETS.length; a += 1) {
      for (let b = a + 1; b < CABINETS.length; b += 1) {
        const one = CABINETS[a].box;
        const two = CABINETS[b].box;
        const apart =
          one.max.x <= two.min.x || two.max.x <= one.min.x || one.max.z <= two.min.z || two.max.z <= one.min.z;
        expect(apart, `${CABINETS[a].format} overlaps ${CABINETS[b].format}`).toBe(true);
      }
    }
  });

  it('keeps every cabinet face reachable', () => {
    for (const cabinet of CABINETS) {
      const corridor = approach(cabinet);
      for (const other of CABINETS) {
        if (other === cabinet) continue;
        const overlaps =
          corridor.x - corridor.w / 2 < other.box.max.x - 1e-6 &&
          corridor.x + corridor.w / 2 > other.box.min.x + 1e-6 &&
          corridor.z - corridor.d / 2 < other.box.max.z - 1e-6 &&
          corridor.z + corridor.d / 2 > other.box.min.z + 1e-6;
        expect(overlaps, `${cabinet.format}'s corridor runs into ${other.format}`).toBe(false);
      }
    }
  });

  it('adds a walk collider for each carcass', () => {
    const colliders = cabinetColliders();
    expect(colliders).toHaveLength(CABINETS.length);
    for (const collider of colliders) {
      expect(collider.max.x).toBeGreaterThan(collider.min.x);
      expect(collider.max.z).toBeGreaterThan(collider.min.z);
    }
  });
});

describe('the cabinet capacity at each supported size (P02a)', () => {
  /**
   * The plan's frozen table, transcribed from PLAN.md P02a. It is the one place
   * the numbers are allowed to live: the test must not recompute them from the
   * implementation, or it would agree with whatever the implementation did.
   */
  const TABLE: Record<string, [number, number, number]> = {
    'standard-2': [18, 22, 28],
    double_wide: [9, 11, 14],
    'transparent-2': [17, 21, 26],
    standard: [18, 22, 28],
    'double_wide-2': [19, 23, 28],
    transparent: [17, 21, 26],
    slipcase: [9, 11, 14],
    micro: [26, 31, 39],
  };

  it('matches the plan at 150, 125 and 100 percent', () => {
    for (const [column, percent] of [[0, 150], [1, 125], [2, 100]] as const) {
      const catalogue = createFormatCatalogue(percent);
      for (const spec of CABINET_SPECS) {
        const derived = deriveCabinet(spec, catalogue);
        expect(derived.slotsPerRow, `${cabinetId(spec)} at ${percent}%`).toBe(TABLE[cabinetId(spec)][column]);
        expect(derived.rows, `${cabinetId(spec)} rows at ${percent}%`).toBe(derived.columns * derived.shelves);
      }
    }
  });

  it('totals the six-cabinet preview and all eight, as the plan does', () => {
    const preview = ['standard', 'double_wide', 'transparent'];
    const totals = (percent: number, only: (spec: CabinetSpec) => boolean) => {
      const catalogue = createFormatCatalogue(percent);
      return CABINET_SPECS.filter(only)
        .map((spec) => deriveCabinet(spec, catalogue))
        .reduce((sum, cabinet) => sum + cabinet.rows * cabinet.slotsPerRow, 0);
    };
    expect(totals(150, (spec) => preview.includes(spec.format))).toBe(2120);
    expect(totals(125, (spec) => preview.includes(spec.format))).toBe(2600);
    expect(totals(100, (spec) => preview.includes(spec.format))).toBe(3264);
    expect(totals(150, () => true)).toBe(3240);
    expect(totals(125, () => true)).toBe(3944);
    expect(totals(100, () => true)).toBe(4960);
  });

  it('reads the same capacity whether the page is at that size or the catalogue is passed in', () => {
    const explicit = createFormatCatalogue(TAPE_SIZE.percent);
    for (const spec of CABINET_SPECS) {
      expect(deriveCabinet(spec, explicit)).toEqual(deriveCabinet(spec));
    }
  });
});

describe('stable slot keys for a cabinet plan (P02a)', () => {
  const plan = planCabinetSlots(CABINETS);

  it('names every row by cabinet and bay, and every slot by its home', () => {
    for (const row of plan.rows) {
      expect(row.cabinetId, `row ${row.index}`).toBeTruthy();
      expect(row.rowKey).toBe(`${row.cabinetId}/${row.bayIndex}`);
      expect(row.slotCount).toBeGreaterThan(0);
    }
    for (const slot of plan.slots) {
      const row = plan.rows[slot.row];
      expect(slot.homeKey).toBe(`${row.rowKey}/${slot.slot}`);
    }
    const keys = plan.slots.map((slot) => slot.homeKey!);
    expect(new Set(keys).size).toBe(keys.length);
    expect(plan.slots.length).toBe(CABINETS.reduce((n, c) => n + c.rows * c.slotsPerRow, 0));
  });

  it('maps every key to exactly one handle, and back, in a fixed order', () => {
    const maps = buildSlotKeyMaps(plan);
    expect(maps.keyOf).toHaveLength(plan.slots.length);
    expect(maps.handleOf.size).toBe(plan.slots.length);
    maps.keyOf.forEach((key, handle) => {
      expect(maps.handleOf.get(key)).toBe(handle);
      expect(maps.order[handle].homeKey).toBe(key);
    });
    const expected = [...plan.slots].sort((a, b) => {
      const one = plan.rows[a.row], two = plan.rows[b.row];
      const byCabinet = (one.cabinetId ?? '').localeCompare(two.cabinetId ?? '', 'en');
      if (byCabinet !== 0) return byCabinet;
      const byBay = (one.bayIndex ?? 0) - (two.bayIndex ?? 0);
      return byBay !== 0 ? byBay : a.slot - b.slot;
    });
    expect(maps.keyOf).toEqual(expected.map((slot) => slot.homeKey));
  });

  it('gives a cabinet its own keys even when two cabinets share a format', () => {
    const keys = plan.slots.filter((slot) => slot.format === 'standard').map((slot) => slot.homeKey!);
    expect(keys.some((key) => key.startsWith('standard-2/'))).toBe(true);
    expect(keys.some((key) => key.startsWith('standard/'))).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
