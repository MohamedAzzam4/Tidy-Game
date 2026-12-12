import { describe, expect, it } from 'vitest';
import { ACRYLIC, acrylicLipTop, stripBottomM } from '../../src/three/shop-room';
import { CABINETS, cabinetOf } from '../../src/three/cabinets';
import { formatOf } from '../../src/three/formats';

/**
 * Step 2 phase 3: the acrylic contract. Two meshes a shelf, a lip at 19% of the
 * tape's height, and the lip always below the printed strip, which is the rule
 * that stops the number being covered on the micro format.
 */
describe('the acrylic trays', () => {
  it('merges two meshes a shelf', () => {
    expect(ACRYLIC.meshesPerShelf).toBe(2);
    expect(ACRYLIC.panelOpacity).toBeCloseTo(0.22, 6);
    expect(ACRYLIC.rimOpacity).toBeCloseTo(0.85, 6);
  });

  it('puts the lip at 19% of every format height', () => {
    for (const cabinet of CABINETS) {
      const format = formatOf(cabinet.format);
      expect(acrylicLipTop(format.widthM)).toBeCloseTo(format.widthM * 0.19, 6);
    }
  });

  it('keeps the lip below the printed strip on every format', () => {
    for (const cabinet of CABINETS) {
      const format = formatOf(cabinet.format);
      expect(acrylicLipTop(format.widthM)).toBeLessThan(stripBottomM(format.widthM));
    }
  });

  it('is the tray cabinet, and the tray cabinet only', () => {
    const trays = CABINETS.filter((cabinet) => cabinet.kind === 'tray');
    expect(trays).toHaveLength(1);
    expect(trays[0].format).toBe('transparent');
    expect(cabinetOf('transparent').cupboard).toBeCloseTo(0.45, 6);
  });
});
