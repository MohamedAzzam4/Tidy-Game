import * as THREE from 'three';

/**
 * The eight tape colours, revised 2026-12-12.
 *
 * The user's five-format specification replaced the approved Godot palette with
 * these eight, and he confirmed the swap on 2026-12-12: "adopt the eight new
 * colours officially, reopen the look gate and re-measure T-PALETTE". The
 * reason is separation: the approved eight carried no orange, no pink, and two
 * near-pairs (gold/ochre, plum/mauve), which five formats x 32 groups cannot
 * afford. The ink does not move: `#2C1B15` stays, on his instruction.
 *
 * Order is the reference chart's order: red, orange, yellow, green, teal, blue,
 * purple, pink.
 */
export const SHELL = [
  '#d94e41', '#ee8636', '#f4c542', '#6ea85c',
  '#4fa39b', '#4c82b8', '#8e67a8', '#df6c98',
] as const;

/** Gameplay colours, as indexes into SHELL. All eight are in play. */
export const GAME_COLORS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/** The cardboard of a slipcase: the one format whose body is not the tape colour. */
export const KRAFT = '#d9c39a';

export const INK = {
  /** The visible line: depth-pass ink, `ink_depth.gdshader:10`. */
  line: '#2C1B15',
  /** Hull backstop only, `style.gd:5`. */
  hull: '#2b1a12',
  warm: '#3a241a',
  label: '#f6ecd8',
} as const;

/**
 * Shell colour for a group id. `layout.ts` defines colorId = floor(group / 4)
 * and symbolId = group % 4 (`config-2d.ts:206`), so the four groups that share
 * a colour id share a shell: a colour unit is four symbols, one shell.
 */
export function shellColor(group: number): THREE.Color {
  return shellForColorId(Math.floor(group / 4) % GAME_COLORS.length);
}

/**
 * Shell colour for a gameplay colour id (0..7, `GAME_COLORS` order).
 *
 * Use this, not `shellColor(id)`: `shellColor` takes a *group* id, so passing
 * a colour id 0..7 silently collapses to colour ids 0 and 1 (floor(id / 4)).
 * That is how the probe's desk stack came to show two shells out of eight.
 */
export function shellForColorId(colorId: number): THREE.Color {
  return new THREE.Color(SHELL[GAME_COLORS[colorId % GAME_COLORS.length]]);
}

/** Three-band gradient map: shade floor, mid, lit (`toon.gdshader` 0.48 / 0.52). */
const GRADIENT = (() => {
  // A shade band must be a darkened albedo, never black: 0 in the gradient map
  // multiplies the diffuse to zero and turns every unlit face into a void.
  const texture = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
})();

export interface ToonOptions {
  color: THREE.ColorRepresentation;
  /**
   * Multiply by the geometry's vertex colours. The five-format factory shades
   * its parts with vertex colour (a darker shade of the tape's own colour, and
   * the cream of a hub), so every shell material turns this on.
   */
  vertexColors?: boolean;
}

/**
 * Cel-shaded surface lit by the scene's real lights.
 *
 * This is three's `MeshToonMaterial` with a three-step gradient map, not a
 * hand-written shader: a custom shader that shades from its own uniforms makes
 * every `DirectionalLight` and `AmbientLight` in the scene inert, which is what
 * happened in the first T1.2 pass. The engine material also handles
 * `instanceColor` and receives shadows.
 *
 * Alpha 0 marks a lit surface: the ink pass tone-maps and grades those pixels,
 * and leaves alpha-1 printed art (row tags) in display space.
 */
export function toonMaterial(options: ToonOptions): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({
    color: options.color,
    gradientMap: GRADIENT,
    vertexColors: options.vertexColors ?? false,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      '#include <opaque_fragment>\n\tgl_FragColor.a = 0.0;',
    );
  };
  return material;
}

/** Cream label with an ink symbol, drawn procedurally at 64x40 per cell. */
export const SYMBOLS: Record<number, (ctx: CanvasRenderingContext2D, s: number) => void> = {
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
export function buildAtlas(matchLabels = false): THREE.CanvasTexture {
  // Same cell ratio as the shipped atlas (option A, 160x310): a fallback with a
  // different aspect would stretch every glyph while it is on screen.
  const cellW = matchLabels ? 256 : 160;
  const cellH = matchLabels ? 128 : 310;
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
      if (matchLabels) {
        ctx.fillStyle = SHELL[GAME_COLORS[col]];
        ctx.fillRect(x, y, 24, cellH);
        ctx.fillStyle = INK.line;
        ctx.save();
        ctx.translate(x + 27, y + 13);
        SYMBOLS[row](ctx, 102);
        ctx.restore();
        ctx.font = 'bold 75px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const number = String(col * ATLAS_ROWS + row + 1).padStart(2, '0');
        ctx.fillText(number, x + 186, y + 67);
        continue;
      }
      // Colour chip on top, symbol below: the option A layout.
      ctx.fillStyle = SHELL[GAME_COLORS[col]];
      ctx.fillRect(x + cellW * 0.22, y + cellH * 0.11, cellW * 0.56, cellW * 0.56);
      ctx.fillStyle = INK.line;
      const size = cellW * 0.66;
      ctx.save();
      ctx.translate(x + (cellW - size) / 2, y + cellH * 0.55);
      SYMBOLS[row](ctx, size);
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  // Printed art is display-space by definition: the atlas texel IS the colour
  // that must appear on screen (#2C1B15 ink on #f6ecd8 cream), so it is stored
  // raw and never colour-managed or tone-mapped.
  texture.colorSpace = THREE.NoColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

/**
 * The approved tag atlas, composed from the `tag_cX_sY.png` textures by
 * `scripts/build-atlas.mjs`. Printed art is display-space, so the texture is
 * never colour-managed: the texel is the colour that must appear on screen.
 */
export function loadAtlas(url = '/label-atlas.png'): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = THREE.NoColorSpace;
        texture.magFilter = THREE.LinearFilter;
        // No mipmaps: a mip averages the glyph with the cream and the printed
        // ink stops being #2C1B15 on screen, which is a promise, not a detail.
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        resolve(texture);
      },
      undefined,
      () => reject(new Error(`label atlas failed to load: ${url}`)),
    );
  });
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
export function labelMaterial(atlas: THREE.Texture, preservePrint = false): THREE.ShaderMaterial {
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
        // 0.625 identifies the matching stickers to the screen-space ink pass.
        gl_FragColor = vec4(texture2D(uAtlas, vUv).rgb, ${preservePrint ? '0.625' : '1.0'});
      }
    `,
    uniforms: { uAtlas: { value: atlas } },
  });
}

/**
 * A display-space colour: the value that must reach the screen, never
 * converted into the linear working space.
 */
function displayColour(hex: string): THREE.Color {
  const value = parseInt(hex.replace('#', ''), 16);
  return new THREE.Color().setRGB(
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
    THREE.NoColorSpace,
  );
}

/**
 * Printed-art material: a flat display-space colour written with alpha 0.625 so
 * the ink pass passes it through untouched (`ink.ts:147-150`). This is how a
 * line can land at exactly `#2C1B15` without the screen-space pass drawing it,
 * which is what the transparent tape's silhouette edge needs: tapes are masked
 * out of that pass, so their edge has to be geometry.
 */
export function printedArtMaterial(hex: string, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: displayColour(hex) } },
    vertexShader: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 0.625);
      }
    `,
    side,
    depthWrite: false,
  });
  material.name = `printed-${hex}`;
  return material;
}

/**
 * The translucent shell.
 *
 * This is NOT `toonMaterial()`: that material injects `gl_FragColor.a = 0.0` so
 * the ink pass can tell a lit surface from printed art, and a blended material
 * with a zero alpha multiplies its colour away and renders nothing. Measured
 * the hard way on 2026-12-12; see LESSONS_LEARNED.
 */
export function translucentShellMaterial(): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({
    color: '#ffffff',
    gradientMap: GRADIENT,
    vertexColors: true,
    transparent: true,
    // Light, not milky: the shell is a tinted window over the reels, and the
    // toon band alone reads dark on an unlit face. A little emissive keeps the
    // plastic bright in the shade instead of turning it into dark glass.
    opacity: 0.38,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.1,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  material.name = 'shell-translucent';
  return material;
}

/**
 * The colour a format's body is tinted with. Four formats are the tape's own
 * colour; a slipcase is kraft board and carries the colour in its printed
 * stripes, so its shell is the board, not the tape.
 */
export function tapeShellColor(format: string, group: number): THREE.Color {
  if (format === 'slipcase') return new THREE.Color(KRAFT);
  return shellColor(group);
}
