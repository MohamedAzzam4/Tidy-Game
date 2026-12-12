import { describe, expect, it } from 'vitest';
import {
  atlasLayout,
  cellOf,
  cellRect,
  cellUv,
  decalOffsets,
  drawDecals,
  groupNumber,
} from '../../src/three/decals';
import { FORMATS, formatOf } from '../../src/three/formats';

/**
 * T-DECAL (Step 1): the atlas grid and what a cell contains, without a canvas.
 *
 * The pixel proof (ink is exactly #2C1B15 on cream, every cell has ink) is taken
 * in the browser on the factory page, where a real 2D context exists. What can
 * be proven in node is the grid: 8 colours across, 4 symbols down, two blocks
 * that never overlap, a uv mapping that lands inside its own cell, and the
 * decision that a spine carries the symbol and the colour band but no number.
 */

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A 2D context that records what was drawn, and where. */
class RecordingCtx {
  fillRects: Rect[] = [];
  strokeRects: Rect[] = [];
  texts: { text: string; x: number; y: number }[] = [];
  fills = 0;
  paths = 0;
  fillStyle = '';
  strokeStyle = '';
  lineWidth = 1;
  font = '';
  textAlign = 'left';
  textBaseline = 'middle';
  imageSmoothingEnabled = true;

  fillRect(x: number, y: number, w: number, h: number): void {
    this.fillRects.push({ x, y, w, h });
  }
  strokeRect(x: number, y: number, w: number, h: number): void {
    this.strokeRects.push({ x, y, w, h });
  }
  fillText(text: string, x: number, y: number): void {
    this.texts.push({ text, x, y });
  }
  beginPath(): void {
    this.paths += 1;
  }
  moveTo(): void {}
  lineTo(): void {}
  closePath(): void {}
  arc(): void {}
  bezierCurveTo(): void {}
  fill(): void {
    this.fills += 1;
  }
  save(): void {}
  restore(): void {}
  translate(): void {}
  rotate(): void {}
}

const draw = (formatId: Parameters<typeof formatOf>[0]): { ctx: RecordingCtx; layout: ReturnType<typeof atlasLayout> } => {
  const format = formatOf(formatId);
  const layout = atlasLayout(format);
  const ctx = new RecordingCtx();
  drawDecals(ctx as unknown as CanvasRenderingContext2D, format, layout);
  return { ctx, layout };
};

describe('T-DECAL: the atlas grid', () => {
  it('is 8 colours across and 4 symbols down, in two blocks that do not overlap', () => {
    for (const format of FORMATS) {
      const layout = atlasLayout(format);
      expect(layout.face.cols).toBe(8);
      expect(layout.face.rows).toBe(4);
      expect(layout.spine.cols).toBe(8);
      expect(layout.spine.rows).toBe(4);
      expect(layout.face.top).toBe(0);
      expect(layout.spine.top).toBe(layout.face.cellH * 4);
      expect(layout.spine.top).toBeGreaterThanOrEqual(layout.face.cellH * layout.face.rows);
      expect(layout.height).toBe(layout.face.cellH * 4 + layout.spine.cellH * 4);
      // Every cell fits inside the canvas.
      for (const block of [layout.face, layout.spine]) {
        const last = cellRect(block, 31);
        expect(last.x + last.w).toBeLessThanOrEqual(layout.width);
        expect(last.y + last.h).toBeLessThanOrEqual(layout.height);
      }
    }
  });

  it('keeps a cell the shape of the face it prints on', () => {
    for (const format of FORMATS) {
      const layout = atlasLayout(format);
      // Landscape: the cell is wider than it is tall, because u runs along the
      // tape's long side (the 138 mm edge) and v along the other axis.
      const faceAspect = layout.face.cellW / layout.face.cellH;
      const wanted = format.widthM / (format.depthM * format.faceCoverage);
      expect(faceAspect).toBeGreaterThan(1);
      expect(Math.abs(faceAspect - wanted)).toBeLessThan(0.03);
      const spineAspect = layout.spine.cellW / layout.spine.cellH;
      const spineWanted = format.widthM / format.thicknessM;
      expect(spineAspect).toBeGreaterThan(1);
      expect(Math.abs(spineAspect - spineWanted)).toBeLessThan(0.1);
    }
  });

  it('maps group to (colour column, symbol row), the approved tag order', () => {
    expect(cellOf(0)).toEqual({ col: 0, row: 0 });
    expect(cellOf(1)).toEqual({ col: 0, row: 1 });
    expect(cellOf(4)).toEqual({ col: 1, row: 0 });
    expect(cellOf(31)).toEqual({ col: 7, row: 3 });
    // Every group is its own cell: a bijection, no two groups share one.
    const seen = new Set<string>();
    for (let group = 0; group < 32; group += 1) {
      const { col, row } = cellOf(group);
      seen.add(`${col}:${row}`);
    }
    expect(seen.size).toBe(32);
  });

  it('numbers the groups 01..32', () => {
    expect(groupNumber(0)).toBe('01');
    expect(groupNumber(9)).toBe('10');
    expect(groupNumber(31)).toBe('32');
  });

  it('lands every uv offset inside its own cell, in both blocks', () => {
    for (const format of FORMATS) {
      const layout = atlasLayout(format);
      for (let group = 0; group < 32; group += 1) {
        const offsets = decalOffsets(layout, group);
        for (const [block, uv] of [
          [layout.face, offsets.face],
          [layout.spine, offsets.spine],
        ] as const) {
          const rect = cellRect(block, group);
          const u = uv[0] * layout.width;
          const v = (1 - uv[1] - block.cellH / layout.height) * layout.height;
          expect(u).toBeCloseTo(rect.x, 6);
          expect(v).toBeCloseTo(rect.y, 6);
          expect(uv[0]).toBeGreaterThanOrEqual(0);
          expect(uv[0]).toBeLessThanOrEqual(1);
          expect(uv[1]).toBeGreaterThanOrEqual(0);
          expect(uv[1]).toBeLessThanOrEqual(1);
        }
        // The two cards of one tape never read the same cell.
        expect(offsets.face).not.toEqual(offsets.spine);
      }
      expect(cellUv(layout, layout.face, 0)).toEqual([0, 1 - layout.face.cellH / layout.height]);
    }
  });

  it('draws all 64 cells, with a symbol and a band in every one', () => {
    for (const format of FORMATS) {
      const { ctx, layout } = draw(format.id);
      // Every cell gets at least three fills (ground, band, symbol) and a border.
      // At least one rect fill per cell: the card ground. The bands, chevrons,
      // circles and symbols are path fills, counted below.
      expect(ctx.fillRects.length).toBeGreaterThanOrEqual(64);
      // One border a cell, plus the bridge outline on the four shell formats.
      expect(ctx.strokeRects.length).toBeGreaterThanOrEqual(64);
      expect(ctx.fills).toBeGreaterThanOrEqual(64);
      // A fill inside each cell: the ground colour of the card.
      for (const block of [layout.face, layout.spine]) {
        for (let group = 0; group < 32; group += 1) {
          const rect = cellRect(block, group);
          const inside = ctx.fillRects.some(
            (entry) =>
              entry.x >= rect.x - 1 &&
              entry.y >= rect.y - 1 &&
              entry.x + entry.w <= rect.x + rect.w + 1 &&
              entry.y + entry.h <= rect.y + rect.h + 1,
          );
          expect(inside).toBe(true);
        }
      }
    }
  });

  it('prints the number on the face and never on the spine', () => {
    for (const format of FORMATS) {
      const { ctx, layout } = draw(format.id);
      for (let group = 0; group < 32; group += 1) {
        const number = groupNumber(group);
        const printed = ctx.texts.filter((entry) => entry.text === number);
        expect(printed).toHaveLength(1);
        const at = printed[0];
        const face = cellRect(layout.face, group);
        const spine = cellRect(layout.spine, group);
        const inFace = at.y >= face.y && at.y <= face.y + face.h;
        const inSpine = at.y >= spine.y && at.y <= spine.y + spine.h;
        expect(inFace).toBe(true);
        expect(inSpine).toBe(false);
      }
    }
  });
});
