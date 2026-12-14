import { describe, expect, it } from 'vitest';
import { ACRYLIC, acrylicLipTop, stripBottomM } from '../../src/three/shop-room';
import { CABINETS, cabinetId, cabinetOf } from '../../src/three/cabinets';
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

  it('is the two tray cabinets, on their own bases and facings', () => {
    // P01b: the layout carries a second transparent cabinet now, and the fixture
    // has to say which two rather than how many there used to be. Both are the
    // tray kind, they stand on different bases, and they open from opposite
    // faces - which is what makes the acrylic's back clearance test meaningful.
    const trays = CABINETS.filter((cabinet) => cabinet.kind === 'tray');
    expect(trays.map((cabinet) => cabinetId(cabinet)).sort()).toEqual(['transparent', 'transparent-2']);
    for (const tray of trays) expect(tray.format).toBe('transparent');
    // By id, not by format: `cabinetOf` answers with the first cabinet of a
    // format, and there are two transparent ones.
    const byId = (id: string) => {
      const found = CABINETS.find((cabinet) => cabinetId(cabinet) === id);
      if (!found) throw new Error(`no cabinet ${id}`);
      return found;
    };
    expect(byId('transparent').cupboard).toBeCloseTo(0.45, 6);
    expect(byId('transparent-2').cupboard).toBeCloseTo(0.35, 6);
    expect(byId('transparent').facing).toBe('-z');
    expect(byId('transparent-2').facing).toBe('+z');
  });
});
