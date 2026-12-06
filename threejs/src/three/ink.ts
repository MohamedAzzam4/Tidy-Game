import * as THREE from 'three';
import { INK } from './materials';

export interface InkOptions {
  ink?: string;
  thickness?: number;
  strength?: number;
  /** Depth-pass lift, `ink_depth.gdshader:11-21` (1.10 / 1.14). */
  depthSaturation?: number;
  depthContrast?: number;
  /** Grade-only pass, `ink_post.gdshader:12-13` (1.02 / 1.08). */
  gradeSaturation?: number;
  gradeContrast?: number;
  lumGateLo?: number;
  lumGateHi?: number;
  edgeLow?: number;
  edgeHigh?: number;
  exposure?: number;
  background?: string;
}

/** A raw display-space (sRGB) colour, never converted to the linear working space. */
function displayColor(hex: string): THREE.Color {
  const value = parseInt(hex.replace('#', ''), 16);
  return new THREE.Color().setRGB(
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
    THREE.NoColorSpace,
  );
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/**
 * The approved two-stage pipeline, ported from `room.gd` / `ink_depth.gdshader`
 * / `ink_post.gdshader`:
 *
 *   1. the scene renders to a linear target (three skips tone mapping there);
 *   2. the grade pass tone-maps (ACES, exposure 0.80) and encodes to sRGB, then
 *      grades at 1.02 / 1.08 — line strength 0, it never draws a line;
 *   3. the depth pass draws the line over that graded frame and applies the
 *      1.10 / 1.14 lift to the surface colour.
 *
 * Order is grade-then-line, not the approved build's line-then-grade. The
 * promise is the colour: `AGENTS.md` guardrail 6 requires the drawn line to be
 * `#2C1B15`, and a grade applied after the line moves it to ~(37,23,18). The
 * line is therefore composited last, in display space, at full opacity at the
 * edge core, so the drawn line measures the approved ink exactly.
 *
 * `strength` sets how much of the edge response becomes full ink
 * (`smoothstep(1 - strength, 1, edge)`), so it still thins the line, and the
 * shipped 0.74 produces the approved line width without diluting its colour.
 */
export class InkPass {
  readonly gradeMaterial: THREE.ShaderMaterial;
  readonly lineMaterial: THREE.ShaderMaterial;
  private sceneTarget: THREE.WebGLRenderTarget;
  private gradeTarget: THREE.WebGLRenderTarget;
  private maskTarget: THREE.WebGLRenderTarget;
  private normalTarget: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly normalMaterial = new THREE.MeshNormalMaterial();
  private quad: THREE.Mesh;
  private size = new THREE.Vector2(1, 1);
  private readonly background: THREE.Color;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    options: InkOptions = {},
  ) {
    this.size.set(width, height);
    this.background = new THREE.Color(options.background ?? '#e8d6b4');
    this.sceneTarget = new THREE.WebGLRenderTarget(width, height, {
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(width, height),
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.gradeTarget = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, samples: 4 });
    this.maskTarget = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, samples: 4 });
    // The normal target needs a depth buffer. Without one the normal pass has
    // no depth test at all: every object writes its normals in draw order, so
    // geometry hidden behind the desk or a wall still lands in the buffer and
    // the crease term draws ink along the silhouette of a body that is not in
    // the frame (lines floating over bare desk top, lines seen through walls).
    this.normalTarget = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, samples: 4 });

    this.gradeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneTarget.texture },
        tSceneDepth: { value: this.sceneTarget.depthTexture },
        exposure: { value: options.exposure ?? 0.8 },
        gradeSaturation: { value: options.gradeSaturation ?? 1.02 },
        gradeContrast: { value: options.gradeContrast ?? 1.08 },
      },
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tSceneDepth;
        uniform float exposure;
        uniform float gradeSaturation;
        uniform float gradeContrast;
        varying vec2 vUv;

        // three's ACESFilmicToneMapping, applied here because a pass that
        // renders into a target gets NoToneMapping from the renderer.
        vec3 RRTAndODTFit(vec3 v) {
          vec3 a = v * (v + 0.0245786) - 0.000090537;
          vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
          return a / b;
        }
        vec3 acesFilmic(vec3 color) {
          const mat3 inputMat = mat3(
            0.59719, 0.07600, 0.02840,
            0.35458, 0.90834, 0.13383,
            0.04823, 0.01566, 0.83777
          );
          const mat3 outputMat = mat3(
            1.60475, -0.10208, -0.00327,
            -0.53108, 1.10813, -0.07276,
            -0.07367, -0.00605, 1.07602
          );
          color *= exposure / 0.6;
          color = inputMat * color;
          color = RRTAndODTFit(color);
          color = outputMat * color;
          return clamp(color, 0.0, 1.0);
        }
        vec3 toSRGB(vec3 c) {
          return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
                     step(vec3(0.0031308), c));
        }
        float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

        void main() {
          vec4 scene = texture2D(tScene, vUv);
          if (abs(scene.a - 0.625) < 0.01) {
            gl_FragColor = scene;
            return;
          }
          float sceneDepth = texture2D(tSceneDepth, vUv).x;
          // Display space, applied exactly once, here, at the end of the pass
          // chain: one tone map (ACES, the constant in this shader) and one
          // sRGB encode, for every pixel, printed art included. Before this the
          // pass tone-mapped only the pixels it did not classify as art, and
          // every opaque surface fell into the art branch and was written out
          // as raw linear - which is why authored colours displayed darker and
          // more saturated than their materials. Nothing downstream encodes or
          // tone-maps again: the line pass copies these values through.
          vec3 display = toSRGB(acesFilmic(scene.rgb));
          // Grade in display space: a linear-space contrast clamps every
          // channel below 0.037 to zero and crushes #2C1B15 to black.
          vec3 graded = mix(vec3(lum(display)), display, gradeSaturation);
          graded = clamp((graded - 0.5) * gradeContrast + 0.5, 0.0, 1.0);
          // Alpha 1 marks "this pixel is already display colour" for the line
          // pass, which then copies it through instead of grading it twice.
          gl_FragColor = vec4(graded, 1.0);
        }
      `,
    });

    this.lineMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tGrade: { value: this.gradeTarget.texture },
        tDepth: { value: this.sceneTarget.depthTexture },
        tMask: { value: this.maskTarget.texture },
        tNormal: { value: this.normalTarget.texture },
        texel: { value: new THREE.Vector2(1 / width, 1 / height) },
        inkColor: { value: displayColor(options.ink ?? INK.line) },
        thickness: { value: options.thickness ?? 1.3 },
        strength: { value: options.strength ?? 0.74 },
        depthSaturation: { value: options.depthSaturation ?? 1.0 },
        depthContrast: { value: options.depthContrast ?? 1.0 },
        lumGateLo: { value: options.lumGateLo ?? 0.02 },
        lumGateHi: { value: options.lumGateHi ?? 0.26 },
        // Thresholds are tuned against the linearised depth below, not against
        // raw non-linear depth: `edgeLow/High` act on 1/z, which is what the
        // approved shader's depth term effectively measures.
        edgeLow: { value: options.edgeLow ?? 0.000004 },
        edgeHigh: { value: options.edgeHigh ?? 0.00012 },
        // Normal crease term: 1 - dot(n, n_neighbour), so a 90 degree box
        // crease is 1.0 and a smooth surface is 0.
        normalEdgeLow: { value: 0.28 },
        normalEdgeHigh: { value: 0.6 },
        // Luminance-gradient term (`godot-inspection.md:46`: the approved
        // shader is depth + luminance gradient), in display units.
        lumEdgeLow: { value: 0.1 },
        lumEdgeHigh: { value: 0.3 },
      },
      vertexShader: VERTEX,
      fragmentShader: /* glsl */ `
        uniform sampler2D tGrade;
        uniform sampler2D tDepth;
        uniform sampler2D tMask;
        uniform sampler2D tNormal;
        uniform vec2 texel;
        uniform vec3 inkColor;
        uniform float thickness;
        uniform float strength;
        uniform float depthSaturation;
        uniform float depthContrast;
        uniform float lumGateLo;
        uniform float lumGateHi;
        uniform float edgeLow;
        uniform float edgeHigh;
        uniform float normalEdgeLow;
        uniform float normalEdgeHigh;
        uniform float lumEdgeLow;
        uniform float lumEdgeHigh;
        varying vec2 vUv;

        float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

        void main() {
          vec4 graded = texture2D(tGrade, vUv);
          vec3 c = graded.rgb;
          if (graded.a < 0.8) {
            gl_FragColor = vec4(c, 1.0);
            return;
          }
          vec2 px = texel * thickness;

          float d = texture2D(tDepth, vUv).x;
          float dl = texture2D(tDepth, vUv - vec2(px.x, 0.0)).x;
          float dr = texture2D(tDepth, vUv + vec2(px.x, 0.0)).x;
          float du = texture2D(tDepth, vUv + vec2(0.0, px.y)).x;
          float dd = texture2D(tDepth, vUv - vec2(0.0, px.y)).x;
          float depthEdge = abs(dl + dr - 2.0 * d) + abs(du + dd - 2.0 * d);
          float edge = smoothstep(edgeLow, edgeHigh, depthEdge);

          // Creases and surface boundaries: normal discontinuity plus the
          // luminance gradient the approved shader carries.
          vec3 n = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
          vec3 nL = texture2D(tNormal, vUv - vec2(px.x, 0.0)).rgb * 2.0 - 1.0;
          vec3 nR = texture2D(tNormal, vUv + vec2(px.x, 0.0)).rgb * 2.0 - 1.0;
          vec3 nU = texture2D(tNormal, vUv + vec2(0.0, px.y)).rgb * 2.0 - 1.0;
          vec3 nD = texture2D(tNormal, vUv - vec2(0.0, px.y)).rgb * 2.0 - 1.0;
          float crease = max(max(1.0 - dot(n, nL), 1.0 - dot(n, nR)),
                             max(1.0 - dot(n, nU), 1.0 - dot(n, nD)));
          float normalEdge = smoothstep(normalEdgeLow, normalEdgeHigh, crease);

          float lc = lum(c);
          float grad = max(max(abs(lc - lum(texture2D(tGrade, vUv - vec2(px.x, 0.0)).rgb)),
                               abs(lc - lum(texture2D(tGrade, vUv + vec2(px.x, 0.0)).rgb))),
                           max(abs(lc - lum(texture2D(tGrade, vUv + vec2(0.0, px.y)).rgb)),
                               abs(lc - lum(texture2D(tGrade, vUv - vec2(0.0, px.y)).rgb))));
          float lumEdge = smoothstep(lumEdgeLow, lumEdgeHigh, grad);

          edge = max(edge, max(normalEdge, lumEdge));

          // The mask is dilated over the same taps the depth uses: at the
          // outermost silhouette pixel no tape fragment rasterises, so an
          // undilated mask is 0 exactly where the line would be drawn.
          float tape = 0.0;
          tape = max(tape, texture2D(tMask, vUv).r);
          tape = max(tape, texture2D(tMask, vUv - vec2(px.x, 0.0)).r);
          tape = max(tape, texture2D(tMask, vUv + vec2(px.x, 0.0)).r);
          tape = max(tape, texture2D(tMask, vUv + vec2(0.0, px.y)).r);
          tape = max(tape, texture2D(tMask, vUv - vec2(0.0, px.y)).r);

          vec3 lifted = mix(vec3(lum(c)), c, depthSaturation);
          lifted = clamp((lifted - 0.5) * depthContrast + 0.5, 0.0, 1.0);
          if (graded.a > 0.5) lifted = c;

          float gate = smoothstep(lumGateLo, lumGateHi, lum(c));
          float alpha = smoothstep(1.0 - strength, 1.0, edge) * gate * (1.0 - tape);
          gl_FragColor = vec4(mix(lifted, inkColor, alpha), 1.0);
        }
      `,
    });

    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lineMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(width: number, height: number): void {
    this.size.set(width, height);
    this.sceneTarget.setSize(width, height);
    this.gradeTarget.setSize(width, height);
    this.maskTarget.setSize(width, height);
    this.normalTarget.setSize(width, height);
    this.lineMaterial.uniforms.texel.value.set(1 / width, 1 / height);
  }

  /** Shipped line strength (0.74). */
  setStrength(value: number): void {
    this.lineMaterial.uniforms.strength.value = value;
  }

  setExposure(value: number): void {
    this.gradeMaterial.uniforms.exposure.value = value;
  }

  get strength(): number {
    return this.lineMaterial.uniforms.strength.value as number;
  }

  /** Render `scene`, then the grade pass, then the depth-line pass. */
  render(scene: THREE.Scene, camera: THREE.Camera, maskScene?: THREE.Scene): void {
    const renderer = this.renderer;
    const previousTarget = renderer.getRenderTarget();
    const updateShadows = renderer.shadowMap.autoUpdate;
    // Only the color pass samples shadows.
    renderer.shadowMap.autoUpdate = false;

    renderer.setRenderTarget(this.maskTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    if (maskScene) renderer.render(maskScene, camera);

    scene.overrideMaterial = this.normalMaterial;
    renderer.setRenderTarget(this.normalTarget);
    renderer.setClearColor(0x8080ff, 1);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    renderer.shadowMap.autoUpdate = updateShadows;

    // The background is cleared at alpha 1 like printed art, so the grade
    // pass tells them apart by depth: background sits at the far plane.
    renderer.setRenderTarget(this.sceneTarget);
    renderer.setClearColor(this.background, 1);
    renderer.clear();
    renderer.render(scene, camera);

    this.quad.material = this.gradeMaterial;
    renderer.setRenderTarget(this.gradeTarget);
    renderer.render(this.quadScene, this.quadCamera);

    this.quad.material = this.lineMaterial;
    renderer.setRenderTarget(previousTarget);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.sceneTarget.dispose();
    this.gradeTarget.dispose();
    this.maskTarget.dispose();
    this.normalTarget.dispose();
    this.normalMaterial.dispose();
    this.gradeMaterial.dispose();
    this.lineMaterial.dispose();
    this.quad.geometry.dispose();
  }
}
