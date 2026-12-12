/**
 * The printed cards on a tape: one atlas per format, a face block and a spine
 * block, 8 colours across and 4 symbols down.
 *
 * Approved 2026-12-12: **two decals per tape**. The face card carries the
 * symbol and the 2-digit group number; the spine carries the colour band and
 * the symbol only, no number, so it still reads at the 75% tape size where a
 * spine is about 12 px wide.
 *
 * Three rules this file keeps:
 *
 *  1. **The atlas is display-space art, not a texture to be lit.** Ink is
 *     `#2C1B15` on cream `#f6ecd8`, stored with `NoColorSpace`, and the decal
 *     shader writes alpha `0.625` so the ink pass passes printed art through
 *     untouched (`ink.ts:147-150`). The ink on screen is the ink in the cell.
 *  2. **Symbol order is the approved order**: 0 star, 1 heart, 2 moon, 3 bolt.
 *     The 32 shelf tags in `public/tags/` are numbered by it, so reordering the
 *     symbols would renumber every row in the room.
 *  3. **The layout is pure and testable without a canvas.** `atlasLayout` and
 *     `decalOffsets` are arithmetic; only `drawDecals` needs a 2D context, so a
 *     node test can assert the grid, the numbering and the uv mapping, and a
 *     browser test asserts the pixels.
 */

import * as THREE from 'three';
import { GAME_COLORS, INK, SHELL, SYMBOLS } from './materials';
import type { Format, FormatId } from './formats';

export interface AtlasBlock {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  /** Pixels from the top of the canvas to the block's first row. */
  top: number;
}

export interface AtlasLayout {
  width: number;
  height: number;
  face: AtlasBlock;
  spine: AtlasBlock;
}

/** Cell height in the atlas, per block. The spine gets twice the texels per mm. */
const FACE_CELL_H = 112;
const SPINE_CELL_H = 224;
const COLS = 8;
const ROWS = 4;

/**
 * Cell aspect follows the format, so a card is never stretched: the face is
 * depth : width, the spine is thickness : width.
 */
export function atlasLayout(format: Format): AtlasLayout {
  const faceW = Math.max(24, Math.round((FACE_CELL_H * format.depthM) / format.widthM));
  const spineW = Math.max(12, Math.round((SPINE_CELL_H * format.thicknessM) / format.widthM));
  const width = Math.max(faceW, spineW) * COLS;
  const face: AtlasBlock = { cols: COLS, rows: ROWS, cellW: faceW, cellH: FACE_CELL_H, top: 0 };
  const spine: AtlasBlock = {
    cols: COLS,
    rows: ROWS,
    cellW: spineW,
    cellH: SPINE_CELL_H,
    top: FACE_CELL_H * ROWS,
  };
  return { width, height: FACE_CELL_H * ROWS + SPINE_CELL_H * ROWS, face, spine };
}

/** Group -> (col, row): colour across, symbol down, the approved tag order. */
export function cellOf(group: number): { col: number; row: number } {
  return { col: Math.floor(group / ROWS) % COLS, row: group % ROWS };
}

/** Pixel rect of one cell, from the canvas top-left. */
export function cellRect(block: AtlasBlock, group: number): { x: number; y: number; w: number; h: number } {
  const { col, row } = cellOf(group);
  return {
    x: col * block.cellW,
    y: block.top + row * block.cellH,
    w: block.cellW,
    h: block.cellH,
  };
}

/**
 * The uv offset the shader adds for one instance: the cell's bottom-left corner
 * in uv space. `CanvasTexture` is flipY, so a cell nearer the top of the canvas
 * sits at a higher v.
 */
export function cellUv(layout: AtlasLayout, block: AtlasBlock, group: number): [number, number] {
  const rect = cellRect(block, group);
  return [rect.x / layout.width, 1 - (rect.y + rect.h) / layout.height];
}

export function decalOffsets(layout: AtlasLayout, group: number): { face: [number, number]; spine: [number, number] } {
  return { face: cellUv(layout, layout.face, group), spine: cellUv(layout, layout.spine, group) };
}

/** The group number as printed: 01..32. */
export function groupNumber(group: number): string {
  return String(group + 1).padStart(2, '0');
}

const colourOf = (colorId: number): string => SHELL[GAME_COLORS[colorId % GAME_COLORS.length]];

type Ctx = CanvasRenderingContext2D;

function fill(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

function stroke(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
}

function symbol(ctx: Ctx, symbolId: number, cx: number, cy: number, size: number, colour: string): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.fillStyle = colour;
  SYMBOLS[symbolId % ROWS](ctx, size);
  ctx.restore();
}

function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  px: number,
  colour: string,
  align: CanvasTextAlign = 'left',
): void {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.font = `bold ${Math.round(px)}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

/** The two reels and the tape strip, drawn: the opaque formats show a window. */
function windowArt(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  fill(ctx, x, y, w, h, '#3b2a22');
  const r = h * 0.42;
  const cy = y + h / 2;
  for (const cx of [x + w * 0.5 - r * 1.35, x + w * 0.5 + r * 1.35]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f4ecd8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  fill(ctx, x + w * 0.5 - r * 1.35, y + h * 0.44, r * 2.7, h * 0.12, '#2a1d17');
}

function drawStandardFace(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, colorId: number, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, INK.label);
  fill(ctx, r.x, r.y, r.w, r.h * 0.19, colour);
  fill(ctx, r.x, r.y + r.h * 0.19, r.w, r.h * 0.02, INK.line);
  symbol(ctx, symbolId, r.x + r.w * 0.17, r.y + r.h * 0.46, r.h * 0.28, INK.line);
  text(ctx, number, r.x + r.w * 0.9, r.y + r.h * 0.46, r.h * 0.3, INK.line, 'right');
  windowArt(ctx, r.x + r.w * 0.16, r.y + r.h * 0.68, r.w * 0.68, r.h * 0.24, colour);
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.022));
  void colorId;
}

function drawDoubleFace(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  // The cream sash: a parallelogram down the left third, carrying the words.
  ctx.beginPath();
  ctx.moveTo(r.x + r.w * 0.02, r.y);
  ctx.lineTo(r.x + r.w * 0.44, r.y);
  ctx.lineTo(r.x + r.w * 0.34, r.y + r.h);
  ctx.lineTo(r.x - r.w * 0.08, r.y + r.h);
  ctx.closePath();
  ctx.fillStyle = INK.label;
  ctx.fill();
  // The words run along the sash, turned a quarter: a sash that narrow cannot
  // hold "DOUBLE" across its width, and a real double case prints it this way.
  const sashX = r.x + r.w * 0.2;
  const vertical = (value: string, cx: number, cy: number, px: number): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-Math.PI / 2);
    text(ctx, value, 0, 0, px, INK.line, 'center');
    ctx.restore();
  };
  vertical('DOUBLE ALBUM', sashX, r.y + r.h * 0.36, r.h * 0.1);
  vertical('2-TAPE', sashX, r.y + r.h * 0.74, r.h * 0.08);
  symbol(ctx, symbolId, r.x + r.w * 0.16, r.y + r.h * 0.14, r.h * 0.15, INK.line);
  windowArt(ctx, r.x + r.w * 0.52, r.y + r.h * 0.24, r.w * 0.42, r.h * 0.36, colour);
  text(ctx, number, r.x + r.w * 0.73, r.y + r.h * 0.78, r.h * 0.2, INK.label, 'center');
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.022));
}

function drawMicroFace(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, INK.label);
  fill(ctx, r.x, r.y, r.w * 0.06, r.h, colour);
  symbol(ctx, symbolId, r.x + r.w * 0.2, r.y + r.h * 0.3, r.h * 0.26, INK.line);
  text(ctx, 'MICRO', r.x + r.w * 0.36, r.y + r.h * 0.3, r.h * 0.19, INK.line, 'left');
  text(ctx, number, r.x + r.w * 0.86, r.y + r.h * 0.62, r.h * 0.3, INK.line, 'right');
  windowArt(ctx, r.x + r.w * 0.2, r.y + r.h * 0.56, r.w * 0.44, r.h * 0.3, colour);
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.026));
}

/** The transparent format's face card is a frosted strip: the reels are 3D. */
function drawTransparentStrip(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, '#f4ece0');
  fill(ctx, r.x, r.y, r.w, r.h * 0.16, colour);
  symbol(ctx, symbolId, r.x + r.w * 0.13, r.y + r.h * 0.6, r.h * 0.62, INK.line);
  text(ctx, number, r.x + r.w * 0.9, r.y + r.h * 0.6, r.h * 0.6, INK.line, 'right');
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.05));
}

function drawSlipcaseFace(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, '#efe3c8');
  // Two retro chevrons in the tape's colour.
  for (let i = 0; i < 2; i += 1) {
    const top = r.y + r.h * (0.34 + i * 0.3);
    ctx.beginPath();
    ctx.moveTo(r.x, top + r.h * 0.16);
    ctx.lineTo(r.x + r.w * 0.55, top - r.h * 0.06);
    ctx.lineTo(r.x + r.w, top - r.h * 0.06);
    ctx.lineTo(r.x + r.w, top + r.h * 0.06);
    ctx.lineTo(r.x + r.w * 0.55, top + r.h * 0.06);
    ctx.lineTo(r.x, top + r.h * 0.28);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  symbol(ctx, symbolId, r.x + r.w * 0.14, r.y + r.h * 0.14, r.h * 0.2, INK.line);
  text(ctx, number, r.x + r.w * 0.32, r.y + r.h * 0.14, r.h * 0.2, INK.line, 'left');
  // The thumb notch on the open end.
  ctx.beginPath();
  ctx.arc(r.x + r.w * 0.5, r.y + r.h * 0.95, r.h * 0.06, Math.PI, 0);
  ctx.fillStyle = '#cbb894';
  ctx.fill();
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.022));
}

const FACE_PAINTERS: Record<FormatId, (ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, colorId: number, symbolId: number, number: string) => void> = {
  standard: drawStandardFace,
  double_wide: (ctx, r, colour, _colorId, symbolId, number) => drawDoubleFace(ctx, r, colour, symbolId, number),
  micro: (ctx, r, colour, _colorId, symbolId, number) => drawMicroFace(ctx, r, colour, symbolId, number),
  transparent: (ctx, r, colour, _colorId, symbolId, number) => drawTransparentStrip(ctx, r, colour, symbolId, number),
  slipcase: (ctx, r, colour, _colorId, symbolId, number) => drawSlipcaseFace(ctx, r, colour, symbolId, number),
};

/**
 * The spine: colour band, cream panel, symbol. No number, by the user's
 * decision, because a spine is 24 px wide at reading distance at 150% and 12 px
 * at 75%, and a 2-digit number does not survive that.
 */
function drawSpine(ctx: Ctx, r: { x: number; y: number; w: number; h: number }, colour: string, symbolId: number): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  fill(ctx, r.x + r.w * 0.14, r.y + r.h * 0.1, r.w * 0.72, r.h * 0.8, INK.label);
  const size = Math.min(r.w * 0.62, r.h * 0.24);
  symbol(ctx, symbolId, r.x + r.w * 0.5, r.y + r.h * 0.5, size, INK.line);
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.w * 0.06));
}

/**
 * Draw every cell. Split out from the texture so the browser path and a test
 * stub can share one description of what a cell contains.
 */
export function drawDecals(ctx: Ctx, format: Format, layout: AtlasLayout): void {
  for (let group = 0; group < layout.face.cols * layout.face.rows; group += 1) {
    const colorId = Math.floor(group / ROWS);
    const symbolId = group % ROWS;
    const colour = colourOf(colorId);
    const number = groupNumber(group);
    const face = cellRect(layout.face, group);
    const spine = cellRect(layout.spine, group);
    FACE_PAINTERS[format.id](ctx, face, colour, colorId, symbolId, number);
    drawSpine(ctx, spine, colour, symbolId);
  }
}

export interface DecalAtlas {
  texture: THREE.CanvasTexture;
  layout: AtlasLayout;
}

/** Build the atlas for one format. Browser only: needs a 2D canvas. */
export function buildDecalAtlas(format: Format): DecalAtlas {
  const layout = atlasLayout(format);
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.imageSmoothingEnabled = false;
  drawDecals(ctx, format, layout);
  const texture = new THREE.CanvasTexture(canvas);
  // Printed art is display-space by definition: the texel is the colour that
  // must reach the screen, so the texture is never colour-managed.
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  // Mipmaps on, unlike the shelf tags: a per-tape card is minified hard at
  // room distance and shimmer reads worse than a slightly greyed glyph. The
  // ink promise is asserted at reading distance (0.9 m), where the card is
  // magnified and the texel is exact.
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, layout };
}

/**
 * The decal material: one atlas cell per instance, selected by two per-instance
 * uv offsets and a per-vertex block flag (0 face, 1 spine), so a tape's two
 * cards are one draw call.
 *
 * Alpha 0.625 marks the pixel as printed art, which is how the ink pass knows
 * not to grade or outline it.
 */
export function decalMaterial(atlas: THREE.Texture, layout: AtlasLayout, capacity: number): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec2 aFaceUv;
      attribute vec2 aSpineUv;
      attribute float aBlock;
      uniform vec2 uFaceCell;
      uniform vec2 uSpineCell;
      varying vec2 vUv;
      void main() {
        vec2 cell = mix(uFaceCell, uSpineCell, aBlock);
        vec2 off = mix(aFaceUv, aSpineUv, aBlock);
        vUv = uv * cell + off;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      void main() {
        // 0.625 identifies printed art to the screen-space ink pass.
        gl_FragColor = vec4(texture2D(uAtlas, vUv).rgb, 0.625);
      }
    `,
    uniforms: {
      uAtlas: { value: atlas },
      uFaceCell: { value: new THREE.Vector2(layout.face.cellW / layout.width, layout.face.cellH / layout.height) },
      uSpineCell: { value: new THREE.Vector2(layout.spine.cellW / layout.width, layout.spine.cellH / layout.height) },
    },
  });
  material.name = `decal-${capacity}`;
  return material;
}
