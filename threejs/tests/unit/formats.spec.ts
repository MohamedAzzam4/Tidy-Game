import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ACTIVE_FORMATS,
  FORMATS,
  FORMAT_IDS,
  FORMAT_SPECS,
  SLOT_GAP,
  SLOTS_PER_FORMAT,
  buildFormats,
  clampTapePercent,
  createFormatCatalogue,
  formatOf,
  slotsFor,
} from '../../src/three/formats';
import { SLOT_PITCH_BASE, TAPE_D_BASE, TAPE_H_BASE, TAPE_SIZE, TAPE_W_BASE } from '../../src/three/layout';
import { SLOTS_PER_ROW, SLOT_PITCH, TAPE_D, TAPE_H, TAPE_W } from '../../src/three/layout';
import { GROUPS_PER_FORMAT } from '../../src/three/formats';

/**
 * T-FORMAT (Step 1): the five formats are multipliers on the game's own base
 * unit, and nothing else.
 *
 * The user's specification names the axes W / H / D with D as thickness, while
 * this codebase calls the thickness `TAPE_H` and the depth `TAPE_D`. The first
 * test in this file is the guard against that misreading: a double album is
 * thicker, not deeper.
 */
describe('T-FORMAT: the five formats', () => {
  it('multiplies the base unit on the right axis', () => {
    for (const format of FORMATS) {
      const spec = FORMAT_SPECS.find((entry) => entry.id === format.id);
      expect(spec).toBeTruthy();
      if (!spec) return;
      // width -> TAPE_W, depth -> TAPE_D, thickness -> TAPE_H. No exceptions.
      expect(format.widthM).toBeCloseTo(TAPE_W * spec.width, 9);
      expect(format.depthM).toBeCloseTo(TAPE_D * spec.depth, 9);
      expect(format.thicknessM).toBeCloseTo(TAPE_H * spec.thickness, 9);
    }
  });

  it('the double album is twice as thick, not twice as deep', () => {
    const album = formatOf('double_wide');
    const standard = formatOf('standard');
    expect(album.thicknessM).toBeCloseTo(standard.thicknessM * 2.0, 9);
    expect(album.depthM).toBeCloseTo(standard.depthM * 1.08, 9);
    // The trap this guards: reading the spec's "D" as TAPE_D would give a
    // 198 mm deep tape. It must not be anywhere near that.
    expect(album.depthM).toBeLessThan(TAPE_D * 1.5);
  });

  it('derives the slot pitch from the thickness plus the approved gap', () => {
    for (const format of FORMATS) {
      expect(format.slotPitch).toBeCloseTo(format.thicknessM + SLOT_GAP, 9);
      expect(format.slotPitch).toBeGreaterThan(format.thicknessM);
      expect(format.rowLength).toBeCloseTo(format.slotPitch * SLOTS_PER_ROW, 9);
    }
    // The approved board's own gap, unchanged: 26.25 mm pitch on a 23.625 mm tape.
    expect(SLOT_PITCH - TAPE_H).toBeCloseTo(SLOT_GAP, 9);
  });

  it('scales with the player tape-size setting, relative to the configured one', () => {
    const small = buildFormats(0.5);
    const big = buildFormats(1);
    for (let i = 0; i < small.length; i += 1) {
      expect(big[i].widthM / small[i].widthM).toBeCloseTo(2, 6);
      expect(big[i].thicknessM / small[i].thicknessM).toBeCloseTo(2, 6);
      // The gap scales too, so SP-3 holds at every setting.
      expect(big[i].slotPitch - big[i].thicknessM).toBeCloseTo((small[i].slotPitch - small[i].thicknessM) * 2, 9);
    }
  });

  it('reads as five distinct formats at the default size', () => {
    // The measured sizes at 150%, which the report quotes.
    const mm = (value: number): number => Math.round(value * 1000);
    expect(mm(formatOf('standard').widthM)).toBe(138);
    expect(mm(formatOf('standard').depthM)).toBe(90);
    expect(mm(formatOf('standard').thicknessM)).toBe(24);
    expect(mm(formatOf('double_wide').thicknessM)).toBe(47);
    expect(mm(formatOf('micro').widthM)).toBe(76);
    expect(mm(formatOf('micro').thicknessM)).toBe(17);
    expect(mm(formatOf('slipcase').thicknessM)).toBe(28);
    // The transparent format is the standard footprint by the user's own spec,
    // so it is the same size and must be told apart by its face, not its outline.
    expect(formatOf('transparent').widthM).toBeCloseTo(formatOf('standard').widthM, 9);
    expect(formatOf('transparent').thicknessM).toBeCloseTo(formatOf('standard').thicknessM, 9);
  });

  it('gives every format its own face and spine card', () => {
    for (const format of FORMATS) {
      expect(format.faces).toEqual(['face', 'spine']);
    }
    expect(FORMAT_IDS).toEqual(['standard', 'double_wide', 'micro', 'transparent', 'slipcase']);
  });

  it('holds one row per group per format: 256 slots a cabinet', () => {
    expect(GROUPS_PER_FORMAT).toBe(32);
    expect(SLOTS_PER_FORMAT).toBe(32 * SLOTS_PER_ROW);
    expect(SLOTS_PER_FORMAT).toBe(256);
    // The user's board decision: two cabinets active is today's 512.
    expect(slotsFor(DEFAULT_ACTIVE_FORMATS)).toBe(512);
    expect(slotsFor(FORMAT_IDS)).toBe(1280);
  });

  it('refuses a format id it does not have', () => {
    expect(() => formatOf('betamax' as never)).toThrow(/no format/);
  });
});

describe('the format catalogue at an explicit size (P02a)', () => {
  it('is exactly the page catalogue at the page percent', () => {
    expect(createFormatCatalogue(TAPE_SIZE.percent)).toEqual(FORMATS);
    expect(buildFormats()).toEqual(FORMATS);
  });

  it('measures from the design sizes, so a percent means the same millimetres anywhere', () => {
    const standard = createFormatCatalogue(100).find((format) => format.id === 'standard')!;
    expect(standard.widthM).toBeCloseTo(TAPE_W_BASE, 12);
    expect(standard.depthM).toBeCloseTo(TAPE_D_BASE, 12);
    expect(standard.thicknessM).toBeCloseTo(TAPE_H_BASE, 12);
    expect(standard.slotPitch).toBeCloseTo(SLOT_PITCH_BASE, 12);

    const double = createFormatCatalogue(150).find((format) => format.id === 'double_wide')!;
    expect(double.thicknessM).toBeCloseTo(TAPE_H_BASE * 1.5 * 2, 12);
    expect(double.slotPitch - double.thicknessM).toBeCloseTo((SLOT_PITCH_BASE - TAPE_H_BASE) * 1.5, 12);
  });

  it('grows with the percent, in every dimension, for every format', () => {
    const small = createFormatCatalogue(100);
    const large = createFormatCatalogue(150);
    for (const id of FORMAT_IDS) {
      const one = small.find((format) => format.id === id)!;
      const two = large.find((format) => format.id === id)!;
      expect(two.widthM).toBeGreaterThan(one.widthM);
      expect(two.depthM).toBeGreaterThan(one.depthM);
      expect(two.thicknessM).toBeGreaterThan(one.thicknessM);
      expect(two.slotPitch).toBeGreaterThan(one.slotPitch);
      expect(two.rowLength).toBeCloseTo(two.slotPitch * 8, 12);
    }
  });

  it('clamps a percent the way the URL is clamped', () => {
    expect(clampTapePercent(400)).toBe(TAPE_SIZE.max);
    expect(clampTapePercent(10)).toBe(TAPE_SIZE.min);
    expect(clampTapePercent(Number.NaN)).toBe(TAPE_SIZE.defaultPercent);
    expect(clampTapePercent(124.6)).toBe(125);
    expect(createFormatCatalogue(400)).toEqual(createFormatCatalogue(TAPE_SIZE.max));
  });
});
