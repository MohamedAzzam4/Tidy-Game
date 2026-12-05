import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { LEGIBILITY } from '../../src/three/layout';

/**
 * T-INK, T-PALETTE and the legibility numbers, measured from rendered pixels
 * at the shipped ink strength (0.74). Nothing here overrides a shipped value:
 * a measurement taken at another setting would not be evidence of the frame
 * the game draws.
 *
 * Every assertion records the rectangle it sampled in `measurements.json`.
 */

const INK = [44, 27, 21]; // #2C1B15
const CAMERAS = ['01_room', '02_pile', '04_shelf', '05_macro'] as const;

type Probe = {
  setCamera: (name: string) => void;
  setInkStrength: (value: number) => void;
  inkStrength: () => number;
  setExposure: (value: number) => void;
  inkStats: () => {
    darkest: [number, number, number];
    inkLikePixels: number;
    inkExactPixels: number;
    nearestInkDistance: number;
    distinctColors: number;
    luminanceSd: number;
    pixels: number;
  };
  legibility: (camera: string) => {
    camera: string;
    rowIndex: number;
    distanceM: number;
    tapeLongPx: number;
    tapeSpinePx: number;
    tapeAt900mmPx: number;
    rect: { x: number; y: number; w: number; h: number };
  };
  readingDistance: () => { widthPx: number; distanceM: number; rect: { x: number; y: number; w: number; h: number } };
  paletteSample: () => { rect: { x: number; y: number; w: number; h: number }; shell: string; rgb: [number, number, number] }[];
  tapeSample: (camera?: string) => {
    shell: string;
    rect: { x: number; y: number; w: number; h: number };
    rgb: [number, number, number];
    pxHeight: number;
    flatness: number;
  }[];
  labelInkStats: (tolerance?: number) => { count: number; rect: { x: number; y: number; w: number; h: number }; sample: [number, number, number] };
  meanColor: (rect: { x: number; y: number; w: number; h: number }) => { rgb: [number, number, number]; pixels: number; counts: Record<string, number> };
};

/** CIEDE2000 between two sRGB triples, 0-255. */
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
  let hbarp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbarp = (h1p + h2p + 360) / 2;
    else hbarp = (h1p + h2p) / 2;
  }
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

const dist = (a: number[], b: number[]): number =>
  Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));

test('T-INK / T-PALETTE / legibility on the probe frame at the shipped strength', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?probe=1');
  await page.waitForFunction(() => (window as unknown as { __probe?: { ready: boolean } }).__probe?.ready === true);

  const shipped = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.inkStrength());
  expect(shipped, 'the measured frame uses the shipped ink strength').toBeCloseTo(0.74, 5);

  const shots = await page.evaluate(
    (cameras: string[]) => {
      const probe = (window as unknown as { __probe: Probe }).__probe;
      const out: Record<string, unknown> = {};
      for (const camera of cameras) {
        probe.setCamera(camera);
        out[camera] = {
          stats: probe.inkStats(),
          legibility: probe.legibility(camera),
          labelInk: probe.labelInkStats(2),
        };
      }
      return out as Record<string, { stats: ReturnType<Probe['inkStats']>; legibility: ReturnType<Probe['legibility']>; labelInk: ReturnType<Probe['labelInkStats']> }>;
    },
    CAMERAS as unknown as string[],
  );

  // T-INK: the drawn line is the approved ink, at the shipped strength, in
  // every camera, measured from rendered pixels.
  for (const camera of CAMERAS) {
    const stats = shots[camera].stats;
    expect(stats.nearestInkDistance, `ink colour at ${camera} (nearest ${JSON.stringify(stats.darkest)})`).toBeLessThanOrEqual(2);
    expect(stats.inkExactPixels, `the line is drawn, not a stray pixel (${camera})`).toBeGreaterThan(100);
  }

  // T-INK: printed art ink is #2C1B15 on cream, not crushed to black.
  for (const camera of CAMERAS) {
    const label = shots[camera].labelInk;
    expect(label.count, `label ink found at ${camera}`).toBeGreaterThan(0);
    expect(dist(label.sample, INK), `label ink colour at ${camera}`).toBeLessThanOrEqual(2);
  }

  // AGENTS.md guardrail 6: tapes carry no outline. Scan a 3 px band either
  // side of the measured tape silhouette and require no ink pixel there.
  const silhouette = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('04_shelf');
    const tape = probe.legibility('04_shelf');
    const y = tape.rect.y + Math.round(tape.rect.h / 2);
    const left = probe.meanColor({ x: Math.max(0, tape.rect.x - 3), y, w: 6, h: 1 });
    const right = probe.meanColor({ x: tape.rect.x + tape.rect.w - 3, y, w: 6, h: 1 });
    const worst = (counts: Record<string, number>): number => {
      let worstDistance = 255;
      for (const key of Object.keys(counts)) {
        const rgb = key.split(',').map(Number);
        worstDistance = Math.min(worstDistance, Math.max(
          Math.abs(rgb[0] - 44), Math.abs(rgb[1] - 27), Math.abs(rgb[2] - 21),
        ));
      }
      return worstDistance;
    };
    return { tape, left: { counts: left.counts, worst: worst(left.counts) }, right: { counts: right.counts, worst: worst(right.counts) } };
  });
  expect(silhouette.left.worst, 'no ink on the tape silhouette (left edge)').toBeGreaterThan(2);
  expect(silhouette.right.worst, 'no ink on the tape silhouette (right edge)').toBeGreaterThan(2);

  // The line exists and is continuous: pixels at the ink colour that are not
  // printed art on a label. Before this pass it was 0 at the shipped strength.
  for (const camera of CAMERAS) {
    const linePixels = shots[camera].stats.inkExactPixels - shots[camera].labelInk.count;
    expect(linePixels, `drawn line pixels at ${camera}`).toBeGreaterThan(300);
  }

  // ACES is live: halving the exposure must change the frame. Before the
  // pipeline carried a tone curve this changed 0 of 1,024,000 pixels.
  const exposureAb = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('01_room');
    const before = probe.paletteSample()[0].rgb;
    probe.setExposure(0.4);
    const after = probe.paletteSample()[0].rgb;
    probe.setExposure(0.8);
    const restored = probe.paletteSample()[0].rgb;
    return { before, after, restored };
  });
  const exposureDelta = Math.max(
    Math.abs(exposureAb.before[0] - exposureAb.after[0]),
    Math.abs(exposureAb.before[1] - exposureAb.after[1]),
    Math.abs(exposureAb.before[2] - exposureAb.after[2]),
  );
  expect(exposureDelta, 'ACES exposure is live (0.80 vs 0.40 changes the frame)').toBeGreaterThan(8);
  expect(
    dist(exposureAb.restored, exposureAb.before),
    'setExposure(0.8) restores the shipped frame',
  ).toBeLessThanOrEqual(2);

  // T-PALETTE: the eight shells, sampled from rendered pixels through the
  // shipping pipeline, are pairwise >= 8 apart.
  const palette = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.paletteSample());
  expect(palette.length).toBe(8);
  let minPair = { delta: Infinity, a: '', b: '' };
  for (let i = 0; i < palette.length; i += 1) {
    for (let j = i + 1; j < palette.length; j += 1) {
      const delta = deltaE2000(palette[i].rgb, palette[j].rgb);
      if (delta < minPair.delta) minPair = { delta, a: palette[i].shell, b: palette[j].shell };
    }
  }
  expect(minPair.delta, `palette separation (closest pair ${minPair.a} vs ${minPair.b})`).toBeGreaterThanOrEqual(8);

  // Grade pass present with line strength 0: no line anywhere, and the frame
  // is still graded (the tone mapper and grade are what make a shell's
  // rendered colour differ from its authored hex).
  const gradeOnly = await page.evaluate(() => {
    const probe = (window as unknown as { __probe: Probe }).__probe;
    probe.setCamera('01_room');
    probe.setInkStrength(0);
    const stats = probe.inkStats();
    const art = probe.labelInkStats(2);
    const palette = probe.paletteSample();
    probe.setInkStrength(0.74);
    return { stats, art, palette };
  });
  // At line strength 0 every remaining ink pixel must be printed art on a
  // label: the grade pass runs, the line pass draws nothing.
  expect(gradeOnly.art.count, 'printed art is still ink at strength 0').toBeGreaterThan(0);
  expect(
    gradeOnly.stats.inkExactPixels,
    `line strength 0 draws no line (ink px ${gradeOnly.stats.inkExactPixels}, art ${gradeOnly.art.count})`,
  ).toBeLessThanOrEqual(gradeOnly.art.count + 40);
  const cherry = gradeOnly.palette[0];
  const authoredCherry = [0xb2, 0x54, 0x49];
  expect(
    dist(cherry.rgb, authoredCherry),
    `grade pass still applied at strength 0 (cherry rendered ${JSON.stringify(cherry.rgb)})`,
  ).toBeGreaterThan(3);

  // Legibility: measured on pixels at the 0.9 m reading distance, not derived
  // from the projection. The wide room framing is unchanged.
  const reading = await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.readingDistance());
  expect(reading.distanceM).toBeCloseTo(0.9, 5);
  expect(reading.widthPx, `tape width measured at 0.9 m (${reading.widthPx} px)`).toBeGreaterThanOrEqual(
    LEGIBILITY.tapeWidthPxAt900mm.min,
  );
  const legibility = Object.fromEntries(CAMERAS.map((camera) => [camera, shots[camera].legibility]));

  // Every gameplay shell must render on a real lit tape face. The probe's desk
  // stack used to pass a colour id straight to `shellColor`, which takes a
  // group id, so it silently rendered shells 0 and 1 only and the other six
  // shells existed nowhere on the desk.
  const tapeSamples = await page.evaluate(
    () => (window as unknown as { __probe: Probe }).__probe.tapeSample('02_pile'),
  );
  expect(
    tapeSamples.length,
    `eight gameplay shells on lit tape faces (${JSON.stringify(tapeSamples.map((s) => [s.shell, s.rgb]))})`,
  ).toBe(8);

  const viewport = page.viewportSize() ?? { width: 1280, height: 800 };
  const dir = path.resolve(`tests/visual/shots/t1.2/${viewport.width}x${viewport.height}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const camera of CAMERAS) {
    await page.evaluate((name: string) => (window as unknown as { __probe: Probe }).__probe.setCamera(name), camera);
    await page.waitForTimeout(120);
    await page.screenshot({ path: path.join(dir, `${camera}.png`) });
  }

  const measurements = {
    inkStrength: shipped,
    ink: Object.fromEntries(CAMERAS.map((camera) => [camera, shots[camera].stats])),
    labelInk: Object.fromEntries(CAMERAS.map((camera) => [camera, shots[camera].labelInk])),
    silhouette,
    palette,
    paletteMinDeltaE2000: minPair,
    exposureAb,
    reading,
    gradeOnly: { inkExactPixels: gradeOnly.stats.inkExactPixels, artPixels: gradeOnly.art.count, cherry: cherry.rgb },
    legibility,
    tapeSamples,
    errors,
  };
  fs.writeFileSync(path.join(dir, 'measurements.json'), JSON.stringify(measurements, null, 2));
  console.log(JSON.stringify(measurements, null, 2));

  expect(errors).toEqual([]);
});
