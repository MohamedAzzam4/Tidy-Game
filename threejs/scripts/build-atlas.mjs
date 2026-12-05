#!/usr/bin/env node
/**
 * Writes the 8x4 label atlas to public/label-atlas.svg.
 *
 * The runtime draws the same grid procedurally in `src/three/materials.ts`
 * (`buildAtlas`) so the build needs no binary asset. This script exists so the
 * atlas can be inspected, diffed and compared against the approved
 * `tag_c{color}_s{symbol}.png` set without booting the game.
 *
 * Layout: colourId across columns (SHELL[GAME_COLORS[col]]), symbolId down rows.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHELL = [
  '#b25449', '#c08374', '#e0a93f', '#c08a3e', '#8fa173', '#4f8a86',
  '#5b7fa6', '#6f7f96', '#7d4f68', '#9c7b8a', '#e8d6b4', '#4a4038',
];
const GAME_COLORS = [0, 2, 3, 4, 5, 6, 8, 9];
const INK_LINE = '#2C1B15';
const INK_LABEL = '#f6ecd8';
const COLS = 8;
const ROWS = 4;
const CELL_W = 128;
const CELL_H = 80;

const SYMBOLS = [
  // star
  (cx, cy, s) => {
    const points = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? s * 0.34 : s * 0.15;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      points.push(`${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`);
    }
    return `<polygon points="${points.join(' ')}" fill="${INK_LINE}"/>`;
  },
  // heart
  (cx, cy, s) => `<path d="M ${cx} ${cy + 0.28 * s} C ${cx - 0.45 * s} ${cy} ${cx - 0.3 * s} ${cy - 0.34 * s} ${cx} ${cy - 0.16 * s} C ${cx + 0.3 * s} ${cy - 0.34 * s} ${cx + 0.45 * s} ${cy} ${cx} ${cy + 0.28 * s} Z" fill="${INK_LINE}"/>`,
  // moon
  (cx, cy, s) => `<path d="M ${cx - 0.18 * s} ${cy - 0.32 * s} a ${0.32 * s} ${0.32 * s} 0 1 0 0 ${0.64 * s} a ${0.26 * s} ${0.26 * s} 0 1 1 0 ${-0.64 * s} Z" fill="${INK_LINE}"/>`,
  // bolt
  (cx, cy, s) => `<polygon points="${cx + 0.08 * s},${cy - 0.36 * s} ${cx - 0.18 * s},${cy + 0.04 * s} ${cx - 0.02 * s},${cy + 0.04 * s} ${cx - 0.1 * s},${cy + 0.36 * s} ${cx + 0.18 * s},${cy - 0.06 * s} ${cx + 0.02 * s},${cy - 0.06 * s}" fill="${INK_LINE}"/>`,
];

const width = CELL_W * COLS;
const height = CELL_H * ROWS;
const cells = [];
for (let row = 0; row < ROWS; row += 1) {
  for (let col = 0; col < COLS; col += 1) {
    const x = col * CELL_W;
    const y = row * CELL_H;
    cells.push(`<rect x="${x}" y="${y}" width="${CELL_W}" height="${CELL_H}" fill="${INK_LABEL}"/>`);
    cells.push(`<rect x="${x + 8}" y="${y + 8}" width="${(CELL_W * 0.24).toFixed(1)}" height="${CELL_H - 16}" fill="${SHELL[GAME_COLORS[col]]}"/>`);
    cells.push(SYMBOLS[row](x + CELL_W * 0.52, y + CELL_H / 2, Math.min(CELL_W, CELL_H) * 0.62));
  }
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
${cells.join('\n')}
</svg>
`;

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../public/label-atlas.svg');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, svg, 'utf8');
console.log(`wrote ${out} (${width}x${height}, ${COLS * ROWS} cells)`);
