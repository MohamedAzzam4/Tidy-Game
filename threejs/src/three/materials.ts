import * as THREE from 'three';

/** Approved palette (`style.gd:10-16`), in source order. */
export const SHELL = [
  '#b25449', '#c08374', '#e0a93f', '#c08a3e', '#8fa173', '#4f8a86',
  '#5b7fa6', '#6f7f96', '#7d4f68', '#9c7b8a', '#e8d6b4', '#4a4038',
] as const;

/** Gameplay colours (`game_data.gd:13`), as indexes into SHELL. */
export const GAME_COLORS = [0, 2, 3, 4, 5, 6, 8, 9] as const;

export const INK = {
  /** The visible line: depth-pass ink, `ink_depth.gdshader:10`. */
  line: '#2C1B15',
  /** Hull backstop only, `style.gd:5`. */
  hull: '#2b1a12',
  warm: '#3a241a',
  label: '#f6ecd8',
} as const;

export function shellColor(gameIndex: number): THREE.Color {
  return new THREE.Color(SHELL[GAME_COLORS[gameIndex % GAME_COLORS.length]]);
}

const TOON_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vTint = instanceColor;
    #else
      vTint = vec3(1.0);
    #endif
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    vec4 mv = modelViewMatrix * local;
    vViewPosition = -mv.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }
`;

/** Two-band cel, ported from `toon.gdshader` (bands 0.48 / 0.52). */
const TOON_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uLightDirection;
  uniform float uAmbient;
  uniform float uShadeFloor;
  varying vec3 vTint;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec2 vUv;
  void main() {
    vec3 n = normalize(vNormal);
    float ndl = dot(n, normalize(uLightDirection));
    float band = smoothstep(-0.20, 0.02, ndl) * 0.48 + smoothstep(0.34, 0.50, ndl) * 0.52;
    band = max(band, uShadeFloor);
    vec3 base = uColor * vTint;
    vec3 lit = base * (uAmbient + band * (1.0 - uAmbient));
    gl_FragColor = vec4(lit, 0.0);
  }
`;

export interface ToonOptions {
  color: THREE.ColorRepresentation;
  ambient?: number;
  shadeFloor?: number;
  lightDirection?: THREE.Vector3;
}

export function toonMaterial(options: ToonOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: TOON_VERTEX,
    fragmentShader: TOON_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color(options.color) },
      uAmbient: { value: options.ambient ?? 0.42 },
      uShadeFloor: { value: options.shadeFloor ?? 0.0 },
      uLightDirection: { value: (options.lightDirection ?? new THREE.Vector3(0.45, 0.8, 0.4)).clone().normalize() },
    },
  });
}

/** Cream label with an ink symbol, drawn procedurally at 64x40 per cell. */
const SYMBOLS: Record<number, (ctx: CanvasRenderingContext2D, s: number) => void> = {
  0: (ctx, s) => { // star
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? s * 0.34 : s * 0.15;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 0.5 * s + Math.cos(a) * r;
      const y = 0.5 * s + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  },
  1: (ctx, s) => { // heart
    ctx.beginPath();
    ctx.moveTo(0.5 * s, 0.78 * s);
    ctx.bezierCurveTo(0.05 * s, 0.5 * s, 0.2 * s, 0.16 * s, 0.5 * s, 0.34 * s);
    ctx.bezierCurveTo(0.8 * s, 0.16 * s, 0.95 * s, 0.5 * s, 0.5 * s, 0.78 * s);
    ctx.fill();
  },
  2: (ctx, s) => { // moon
    ctx.beginPath();
    ctx.arc(0.5 * s, 0.5 * s, 0.32 * s, 0.5, Math.PI * 1.5);
    ctx.arc(0.62 * s, 0.5 * s, 0.26 * s, Math.PI * 1.5, 0.5, true);
    ctx.closePath();
    ctx.fill();
  },
  3: (ctx, s) => { // bolt
    ctx.beginPath();
    ctx.moveTo(0.58 * s, 0.14 * s);
    ctx.lineTo(0.32 * s, 0.54 * s);
    ctx.lineTo(0.48 * s, 0.54 * s);
    ctx.lineTo(0.4 * s, 0.86 * s);
    ctx.lineTo(0.68 * s, 0.44 * s);
    ctx.lineTo(0.52 * s, 0.44 * s);
    ctx.closePath();
    ctx.fill();
  },
};

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;

/**
 * One 8x4 atlas of label cells: colour chip + printed symbol on cream, the
 * same layout the approved `tag_cX_sY.png` set uses. Drawn here so the build
 * needs no binary assets; the approved PNGs stay the visual reference.
 */
export function buildAtlas(): THREE.CanvasTexture {
  const cellW = 128;
  const cellH = 80;
  const canvas = document.createElement('canvas');
  canvas.width = cellW * ATLAS_COLS;
  canvas.height = cellH * ATLAS_ROWS;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  for (let row = 0; row < ATLAS_ROWS; row += 1) {
    for (let col = 0; col < ATLAS_COLS; col += 1) {
      const x = col * cellW;
      const y = row * cellH;
      ctx.fillStyle = INK.label;
      ctx.fillRect(x, y, cellW, cellH);
      ctx.fillStyle = SHELL[GAME_COLORS[col]];
      ctx.fillRect(x + 8, y + 8, cellW * 0.24, cellH - 16);
      ctx.fillStyle = INK.line;
      const size = Math.min(cellW, cellH) * 0.62;
      ctx.save();
      ctx.translate(x + cellW * 0.52, y + (cellH - size) / 2);
      SYMBOLS[row](ctx, size);
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  // Printed art is display-space by definition: the atlas texel IS the colour
  // that must appear on screen (#2C1B15 ink on #f6ecd8 cream), so it is stored
  // raw and never colour-managed or tone-mapped.
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

/** Atlas cell offset for a group id: one 8x4 grid, column = group % 8. */
export function labelCellOffset(group: number): [number, number] {
  // buildAtlas draws colourId across columns and symbolId down rows
  // (`tape_manager.gd` tags are `tag_c{color}_s{symbol}.png`).
  const colorId = Math.floor(group / 4);
  const symbolId = group % 4;
  const col = colorId;
  const row = symbolId;
  // CanvasTexture is flipY, so the top atlas row sits at the highest v.
  return [col / ATLAS_COLS, (ATLAS_ROWS - 1 - row) / ATLAS_ROWS];
}

/** Label material: one atlas cell per instance, offset from `aUvOffset`. */
export function labelMaterial(atlas: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute vec2 aUvOffset;
      varying vec2 vUv;
      void main() {
        vUv = uv * vec2(${(1 / ATLAS_COLS).toFixed(6)}, ${(1 / ATLAS_ROWS).toFixed(6)}) + aUvOffset;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      void main() {
        // alpha 1 marks printed art: the grade pass keeps it in display space.
        gl_FragColor = vec4(texture2D(uAtlas, vUv).rgb, 1.0);
      }
    `,
    uniforms: { uAtlas: { value: atlas } },
  });
}
