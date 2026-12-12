/**
 * The printed cards on a tape: one atlas per format, a face block and a spine
 * block, 8 colours across and 4 symbols down.
 *
 * **The face is authored landscape**, corrected 2026-12-12 on the user's
 * review. A cassette face is 138 wide by 90 tall: the long side (`TAPE_W`) is
 * the horizontal width of the card, the two reels sit side by side along it,
 * the bottom bridge runs its full length, and the lettering reads horizontally.
 * The first pass drew the card portrait on the 90 mm side, which put every reel
 * in a vertical stack and every word on its side. A tape standing on a shelf
 * still shows the card turned a quarter with the tape, and that is correct: the
 * card is landscape in its own frame, not on screen.
 *
 * So in this file, for both blocks, **u runs along the tape's long side** and v
 * along the other axis. `tape-art.ts` builds the quads to match.
 *
 * Three rules kept:
 *
 *  1. **The atlas is display-space art, not a texture to be lit.** Ink is
 *     `#2C1B15` on cream `#f6ecd8`, stored with `NoColorSpace`, and the decal
 *     shader writes alpha `0.625` so the ink pass passes printed art through
 *     untouched (`ink.ts:147-150`). The ink on screen is the ink in the cell.
 *  2. **Symbol order is the approved order**: 0 star, 1 heart, 2 moon, 3 bolt.
 *     The 32 shelf tags in `public/tags/` are numbered by it.
 *  3. **The layout is pure and testable without a canvas.** `atlasLayout` and
 *     `decalOffsets` are arithmetic; only `drawDecals` needs a 2D context.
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

/** Texels along the tape's long side, for both cards. */
const CELL_W = 192;
const COLS = 8;
const ROWS = 4;

/**
 * Cell aspect follows the format, so a card is never stretched: the face is
 * width : depth (landscape, 1.53 on a standard tape), the spine is
 * width : thickness (5.8 on a standard tape).
 */
export function atlasLayout(format: Format): AtlasLayout {
  // The card covers `faceCoverage` of the face, so its cell is that fraction as
  // tall: a strip drawn in a full-face cell would be squashed five times over.
  const faceH = Math.max(10, Math.round(((CELL_W * format.depthM) / format.widthM) * format.faceCoverage));
  const spineH = Math.max(10, Math.round((CELL_W * format.thicknessM) / format.widthM));
  const face: AtlasBlock = { cols: COLS, rows: ROWS, cellW: CELL_W, cellH: faceH, top: 0 };
  const spine: AtlasBlock = { cols: COLS, rows: ROWS, cellW: CELL_W, cellH: spineH, top: faceH * ROWS };
  return { width: CELL_W * COLS, height: faceH * ROWS + spineH * ROWS, face, spine };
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
type Rect = { x: number; y: number; w: number; h: number };

function fill(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w, h);
}

function stroke(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string, width: number): void {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.strokeRect(x + width / 2, y + width / 2, w - width, h - width);
}

function circle(ctx: Ctx, cx: number, cy: number, r: number, colour: string): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = colour;
  ctx.fill();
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

/**
 * The cassette window: two white reels side by side along the long side, the
 * brown tape between them, and the gear teeth that make a hub read as a hub.
 */
function windowArt(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  const r = h * 0.5;
  fill(ctx, x, y, w, h, '#3b2a22');
  fill(ctx, x + w * 0.12, y + h * 0.34, w * 0.76, h * 0.32, '#2a1d17');
  for (const cx of [x + w * 0.26, x + w * 0.74]) {
    circle(ctx, cx, y + h / 2, r * 0.86, '#f4ecd8');
    circle(ctx, cx, y + h / 2, r * 0.44, '#2a1d17');
    circle(ctx, cx, y + h / 2, r * 0.2, colour);
    // Six teeth, so the hub reads as toothed rather than as a dot.
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      circle(
        ctx,
        cx + Math.cos(angle) * r * 0.32,
        y + h / 2 + Math.sin(angle) * r * 0.32,
        Math.max(0.6, r * 0.07),
        '#2a1d17',
      );
    }
  }
  stroke(ctx, x, y, w, h, INK.line, Math.max(1, h * 0.05));
}

/** The bottom bridge: a shade lighter, with its screws. */
function bridge(ctx: Ctx, x: number, y: number, w: number, h: number, colour: string): void {
  fill(ctx, x, y, w, h, colour);
  stroke(ctx, x, y, w, h, INK.line, Math.max(1, h * 0.06));
  for (const cx of [x + w * 0.09, x + w * 0.91]) {
    circle(ctx, cx, y + h / 2, h * 0.22, '#f4ecd8');
    circle(ctx, cx, y + h / 2, h * 0.1, INK.line);
  }
}

/** Corner screws on the shell. */
function screws(ctx: Ctx, r: Rect, size: number): void {
  for (const [fx, fy] of [
    [0.05, 0.07],
    [0.95, 0.07],
    [0.05, 0.93],
    [0.95, 0.93],
  ] as const) {
    circle(ctx, r.x + r.w * fx, r.y + r.h * fy, size, '#f4ecd8');
    circle(ctx, r.x + r.w * fx, r.y + r.h * fy, size * 0.45, INK.line);
  }
}

/**
 * Standard cassette, landscape: the cream card across the upper two thirds with
 * its colour stripe, symbol and number, the window below it, the bridge under
 * that. The card covers about 70% of the face, as the reference does.
 */
function drawStandardFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  screws(ctx, r, r.h * 0.022);
  const cardX = r.x + r.w * 0.13;
  const cardY = r.y + r.h * 0.08;
  const cardW = r.w * 0.74;
  const cardH = r.h * 0.4;
  fill(ctx, cardX, cardY, cardW, cardH, INK.label);
  fill(ctx, cardX, cardY, cardW, cardH * 0.26, colour);
  symbol(ctx, symbolId, cardX + cardW * 0.1, cardY + cardH * 0.63, cardH * 0.44, INK.line);
  text(ctx, number, cardX + cardW * 0.92, cardY + cardH * 0.63, cardH * 0.56, INK.line, 'right');
  stroke(ctx, cardX, cardY, cardW, cardH, INK.line, Math.max(1, r.h * 0.016));
  windowArt(ctx, r.x + r.w * 0.16, r.y + r.h * 0.53, r.w * 0.68, r.h * 0.24, colour);
  bridge(ctx, r.x + r.w * 0.11, r.y + r.h * 0.83, r.w * 0.78, r.h * 0.11, '#f0e4cb');
}

function drawMicroFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  const cardX = r.x + r.w * 0.08;
  const cardY = r.y + r.h * 0.1;
  const cardW = r.w * 0.84;
  const cardH = r.h * 0.42;
  fill(ctx, cardX, cardY, cardW, cardH, INK.label);
  fill(ctx, cardX, cardY, cardW, cardH * 0.24, colour);
  symbol(ctx, symbolId, cardX + cardW * 0.1, cardY + cardH * 0.63, cardH * 0.46, INK.line);
  text(ctx, 'MICRO', cardX + cardW * 0.2, cardY + cardH * 0.63, cardH * 0.32, INK.line, 'left');
  text(ctx, number, cardX + cardW * 0.96, cardY + cardH * 0.63, cardH * 0.44, INK.line, 'right');
  stroke(ctx, cardX, cardY, cardW, cardH, INK.line, Math.max(1, r.h * 0.02));
  windowArt(ctx, r.x + r.w * 0.2, r.y + r.h * 0.58, r.w * 0.6, r.h * 0.22, colour);
  bridge(ctx, r.x + r.w * 0.16, r.y + r.h * 0.84, r.w * 0.68, r.h * 0.1, '#f0e4cb');
}

/**
 * Double album: the cream sash down the left with the words inside it, the
 * symbol under them, the window on the right. Landscape gives the sash room to
 * hold "DOUBLE ALBUM" on one line, which the portrait cell could not.
 */
function drawDoubleFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  screws(ctx, r, r.h * 0.02);
  // The sash: a parallelogram leaning right, from the top-left edge.
  ctx.beginPath();
  ctx.moveTo(r.x, r.y + r.h * 0.04);
  ctx.lineTo(r.x + r.w * 0.42, r.y);
  ctx.lineTo(r.x + r.w * 0.36, r.y + r.h);
  ctx.lineTo(r.x, r.y + r.h * 0.96);
  ctx.closePath();
  ctx.fillStyle = INK.label;
  ctx.fill();
  const cx = r.x + r.w * 0.19;
  text(ctx, 'DOUBLE', cx, r.y + r.h * 0.26, r.h * 0.13, INK.line, 'center');
  text(ctx, 'ALBUM', cx, r.y + r.h * 0.42, r.h * 0.13, INK.line, 'center');
  text(ctx, '2-TAPE', cx, r.y + r.h * 0.55, r.h * 0.09, INK.line, 'center');
  symbol(ctx, symbolId, cx, r.y + r.h * 0.78, r.h * 0.2, INK.line);
  windowArt(ctx, r.x + r.w * 0.52, r.y + r.h * 0.4, r.w * 0.42, r.h * 0.34, colour);
  text(ctx, number, r.x + r.w * 0.75, r.y + r.h * 0.16, r.h * 0.16, INK.label, 'center');
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.016));
}

/** The transparent format's card is a frosted strip along the top edge. */
function drawTransparentStrip(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, '#f4ece0');
  fill(ctx, r.x, r.y, r.w, r.h * 0.14, colour);
  symbol(ctx, symbolId, r.x + r.w * 0.08, r.y + r.h * 0.6, r.h * 0.62, INK.line);
  text(ctx, number, r.x + r.w * 0.94, r.y + r.h * 0.6, r.h * 0.55, INK.line, 'right');
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.06));
}

/**
 * Cardboard slipcase: kraft board with the colour printed as diagonal stripes
 * that run across the sleeve, the symbol and number on the top corner, and the
 * thumb notch at the open end with the cassette's coloured edge showing in it.
 */
function drawSlipcaseFace(ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string): void {
  fill(ctx, r.x, r.y, r.w, r.h, '#efe3c8');
  // Three stripes that wrap the board: full-bleed, leaning, so they read as
  // printed on the sleeve rather than as a panel inside it.
  for (let i = 0; i < 3; i += 1) {
    const top = r.y + r.h * (0.36 + i * 0.2);
    ctx.beginPath();
    ctx.moveTo(r.x, top + r.h * 0.13);
    ctx.lineTo(r.x + r.w, top - r.h * 0.02);
    ctx.lineTo(r.x + r.w, top + r.h * 0.06);
    ctx.lineTo(r.x, top + r.h * 0.21);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  symbol(ctx, symbolId, r.x + r.w * 0.09, r.y + r.h * 0.16, r.h * 0.24, INK.line);
  text(ctx, number, r.x + r.w * 0.18, r.y + r.h * 0.16, r.h * 0.2, INK.line, 'left');
  // The open end at the top of the design, where the camera can see it: a band
  // of the cassette's colour showing through, then the thumb notch cut into it.
  const openY = r.y + r.h * 0.1;
  fill(ctx, r.x + r.w * 0.06, openY - r.h * 0.02, r.w * 0.88, r.h * 0.06, colour);
  ctx.beginPath();
  ctx.arc(r.x + r.w * 0.5, openY + r.h * 0.04, r.h * 0.1, Math.PI, 0);
  ctx.fillStyle = '#cbb894';
  ctx.fill();
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.016));
}

const FACE_PAINTERS: Record<
  FormatId,
  (ctx: Ctx, r: Rect, colour: string, symbolId: number, number: string) => void
> = {
  standard: drawStandardFace,
  double_wide: drawDoubleFace,
  micro: drawMicroFace,
  transparent: drawTransparentStrip,
  slipcase: drawSlipcaseFace,
};

/**
 * The spine: colour band, cream panel, symbol. No number, by the user's
 * decision, because a spine is 24 px wide at reading distance at 150% and 12 px
 * at 75%, and a 2-digit number does not survive that. Landscape too: the band
 * runs the length of the tape, so the symbol sits in the middle of a long band.
 */
function drawSpine(ctx: Ctx, r: Rect, colour: string, symbolId: number): void {
  fill(ctx, r.x, r.y, r.w, r.h, colour);
  // A slim cream label, not a full panel: on a tape lying flat the spine card
  // faces the player, and a wide cream band there out-weighed the face it was
  // meant to sit beside. 56% of the spine, and the symbol smaller than before.
  fill(ctx, r.x + r.w * 0.1, r.y + r.h * 0.22, r.w * 0.8, r.h * 0.56, INK.label);
  const size = Math.min(r.h * 0.46, r.w * 0.1);
  symbol(ctx, symbolId, r.x + r.w * 0.5, r.y + r.h * 0.5, size, INK.line);
  stroke(ctx, r.x, r.y, r.w, r.h, INK.line, Math.max(1, r.h * 0.07));
}

export function drawDecals(ctx: Ctx, format: Format, layout: AtlasLayout): void {
  for (let group = 0; group < layout.face.cols * layout.face.rows; group += 1) {
    const colorId = Math.floor(group / ROWS);
    const symbolId = group % ROWS;
    const colour = colourOf(colorId);
    const number = groupNumber(group);
    FACE_PAINTERS[format.id](ctx, cellRect(layout.face, group), colour, symbolId, number);
    drawSpine(ctx, cellRect(layout.spine, group), colour, symbolId);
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
  drawDecals(ctx, format, layout);
  const texture = new THREE.CanvasTexture(canvas);
  // Printed art is display-space by definition: the texel is the colour that
  // must reach the screen, so the texture is never colour-managed.
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  // Mipmaps on, unlike the shelf tags: a per-tape card is minified hard at
  // room distance and shimmer reads worse than a slightly greyed glyph. The
  // ink promise is asserted at reading distance (0.9 m).
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, layout };
}

/**
 * The decal material: one atlas cell per instance, selected by two per-instance
 * uv offsets and a per-vertex block flag (0 face, 1 spine), so a tape's cards
 * are one draw call.
 *
 * Alpha 0.625 marks the pixel as printed art, which is how the ink pass knows
 * not to grade or outline it.
 */
export function decalMaterial(atlas: THREE.Texture, layout: AtlasLayout): THREE.ShaderMaterial {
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
  material.name = 'tape-decal';
  return material;
}
