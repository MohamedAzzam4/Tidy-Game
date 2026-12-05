import { describe, expect, it } from 'vitest';
import { ATLAS_COLS, ATLAS_ROWS, GAME_COLORS, INK, SHELL, labelCellOffset } from '../../src/three/materials';

/**
 * T-INK and T-PALETTE at the constant level. The rendered-pixel versions of
 * both live in tests/e2e/ink.spec.ts; these are the fast gates that catch a
 * wrong constant or a wrong atlas cell before a browser is involved.
 */

const hexToRgb = (hex: string): [number, number, number] => {
  const value = parseInt(hex.replace('#', ''), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** CIEDE2000 between two sRGB triples. */
function deltaE2000(a: [number, number, number], b: [number, number, number]): number {
  const lab = (rgb: [number, number, number]): [number, number, number] => {
    const f = (v: number): number => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    const [r, g, bl] = [f(rgb[0]), f(rgb[1]), f(rgb[2])];
    const x = (r * 0.4124 + g * 0.3576 + bl * 0.1805) / 0.95047;
    const y = r * 0.2126 + g * 0.7152 + bl * 0.0722;
    const z = (r * 0.0193 + g * 0.1192 + bl * 0.9505) / 1.08883;
    const fx = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * fx(y) - 16, 500 * (fx(x) - fx(y)), 200 * (fx(y) - fx(z))];
  };
  const [L1, a1, b1] = lab(a);
  const [L2, a2, b2] = lab(b);
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Math.pow(Cbar, 7) / (Math.pow(Cbar, 7) + Math.pow(25, 7))));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1);
  const C2p = Math.hypot(a2p, b2);
  const h1p = C1p === 0 ? 0 : ((Math.atan2(b1, a1p) / rad) + 360) % 360;
  const h2p = C2p === 0 ? 0 : ((Math.atan2(b2, a2p) / rad) + 360) % 360;
  const dLp = L2 - L1;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * rad) / 2);
  const Lbarp = (L1 + L2) / 2;
  const Cbarp = (C1p + C2p) / 2;
  const hbarp = C1p * C2p === 0 ? h1p + h2p : Math.abs(h1p - h2p) > 180 ? (h1p + h2p + 360) / 2 : (h1p + h2p) / 2;
  const T =
    1 -
    0.17 * Math.cos((hbarp - 30) * rad) +
    0.24 * Math.cos(2 * hbarp * rad) +
    0.32 * Math.cos((3 * hbarp + 6) * rad) -
    0.2 * Math.cos((4 * hbarp - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((hbarp - 275) / 25, 2));
  const Rc = 2 * Math.sqrt(Math.pow(Cbarp, 7) / (Math.pow(Cbarp, 7) + Math.pow(25, 7)));
  const Sl = 1 + (0.015 * Math.pow(Lbarp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbarp - 50, 2));
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  return Math.sqrt(
    Math.pow(dLp / Sl, 2) + Math.pow(dCp / Sc, 2) + Math.pow(dHp / Sh, 2) + Rt * (dCp / Sc) * (dHp / Sh),
  );
}

describe('T-INK constants', () => {
  it('carries the approved line ink, hull backstop and label cream', () => {
    expect(INK.line).toBe('#2C1B15');
    expect(INK.hull).toBe('#2b1a12');
    expect(INK.label).toBe('#f6ecd8');
  });

  it('keeps the approved palette in source order', () => {
    expect(SHELL).toEqual([
      '#b25449', '#c08374', '#e0a93f', '#c08a3e', '#8fa173', '#4f8a86',
      '#5b7fa6', '#6f7f96', '#7d4f68', '#9c7b8a', '#e8d6b4', '#4a4038',
    ]);
    expect([...GAME_COLORS]).toEqual([0, 2, 3, 4, 5, 6, 8, 9]);
  });
});

describe('T-PALETTE authored separation', () => {
  it('keeps the eight gameplay shells at least 8 DeltaE2000 apart', () => {
    let worst = { delta: Infinity, a: 0, b: 0 };
    for (let i = 0; i < GAME_COLORS.length; i += 1) {
      for (let j = i + 1; j < GAME_COLORS.length; j += 1) {
        const delta = deltaE2000(hexToRgb(SHELL[GAME_COLORS[i]]), hexToRgb(SHELL[GAME_COLORS[j]]));
        if (delta < worst.delta) worst = { delta, a: i, b: j };
      }
    }
    expect(worst.delta).toBeGreaterThanOrEqual(8);
  });
});

describe('label atlas cells', () => {
  it('maps every group to its own colour column and symbol row', () => {
    // buildAtlas draws colourId across columns and symbolId down rows, and
    // layout.ts defines colorId = floor(group / 4), symbolId = group % 4.
    const seen = new Set<string>();
    for (let group = 0; group < 32; group += 1) {
      const [u, v] = labelCellOffset(group);
      const col = Math.round(u * ATLAS_COLS);
      const row = ATLAS_ROWS - 1 - Math.round(v * ATLAS_ROWS);
      expect(col).toBe(Math.floor(group / 4));
      expect(row).toBe(group % 4);
      seen.add(`${col},${row}`);
    }
    expect(seen.size, 'every group owns a distinct atlas cell').toBe(32);
  });

  it('keeps every offset inside the atlas', () => {
    for (let group = 0; group < 32; group += 1) {
      const [u, v] = labelCellOffset(group);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
