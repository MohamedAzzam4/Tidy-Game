import * as THREE from 'three';
import { INK } from './materials';

export interface InkOptions {
  ink?: string;
  thickness?: number;
  strength?: number;
  saturation?: number;
  contrast?: number;
  lumGateLo?: number;
  lumGateHi?: number;
  edgeLow?: number;
  edgeHigh?: number;
}

/**
 * The visible ink line: one full-screen depth-edge pass over the rendered
 * frame, ported from `ink_depth.gdshader`. The canvas grade pass of the
 * approved build is folded in here (strength 0 for the line, saturation and
 * contrast only), so one pass does both.
 *
 * Tapes are excluded from the line by a mask render, matching the approved
 * decision that cassettes carry no outline.
 */
export class InkPass {
  readonly material: THREE.ShaderMaterial;
  private target: THREE.WebGLRenderTarget;
  private maskTarget: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    width: number,
    height: number,
    options: InkOptions = {},
  ) {
    this.target = new THREE.WebGLRenderTarget(width, height, {
      depthBuffer: true,
      depthTexture: new THREE.DepthTexture(width, height),
    });
    this.maskTarget = new THREE.WebGLRenderTarget(width, height);
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        tMask: { value: this.maskTarget.texture },
        texel: { value: new THREE.Vector2(1 / width, 1 / height) },
        inkColor: { value: new THREE.Color(options.ink ?? INK.line) },
        thickness: { value: options.thickness ?? 1.3 },
        strength: { value: options.strength ?? 0.74 },
        saturation: { value: options.saturation ?? 1.02 },
        contrast: { value: options.contrast ?? 1.08 },
        lumGateLo: { value: options.lumGateLo ?? 0.02 },
        lumGateHi: { value: options.lumGateHi ?? 0.26 },
        edgeLow: { value: options.edgeLow ?? 0.000004 },
        edgeHigh: { value: options.edgeHigh ?? 0.00012 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform sampler2D tMask;
        uniform vec2 texel;
        uniform vec3 inkColor;
        uniform float thickness;
        uniform float strength;
        uniform float saturation;
        uniform float contrast;
        uniform float lumGateLo;
        uniform float lumGateHi;
        uniform float edgeLow;
        uniform float edgeHigh;
        varying vec2 vUv;

        float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          vec2 px = texel * thickness;
          float d = texture2D(tDepth, vUv).x;
          float dl = texture2D(tDepth, vUv - vec2(px.x, 0.0)).x;
          float dr = texture2D(tDepth, vUv + vec2(px.x, 0.0)).x;
          float du = texture2D(tDepth, vUv + vec2(0.0, px.y)).x;
          float dd = texture2D(tDepth, vUv - vec2(0.0, px.y)).x;
          float edge = abs(dl + dr - 2.0 * d) + abs(du + dd - 2.0 * d);
          edge = smoothstep(edgeLow, edgeHigh, edge);

          float tape = texture2D(tMask, vUv).r;
          float gate = smoothstep(lumGateLo, lumGateHi, lum(c));

          float g = lum(c);
          vec3 graded = mix(vec3(g), c, saturation);
          graded = clamp((graded - 0.5) * contrast + 0.5, 0.0, 1.0);

          vec3 line = mix(graded, inkColor, edge * strength * gate * (1.0 - tape));
          // The target stores linear light; encode once for the canvas.
          vec3 srgb = mix(line * 12.92, 1.055 * pow(max(line, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
                          step(vec3(0.0031308), line));
          gl_FragColor = vec4(srgb, 1.0);
        }
      `,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(width: number, height: number): void {
    this.target.setSize(width, height);
    this.maskTarget.setSize(width, height);
    this.material.uniforms.texel.value.set(1 / width, 1 / height);
  }

  setStrength(value: number): void {
    this.material.uniforms.strength.value = value;
  }

  /** Render `scene`, then the ink pass over it. `maskScene` holds the tapes. */
  render(scene: THREE.Scene, camera: THREE.Camera, maskScene?: THREE.Scene): void {
    const renderer = this.renderer;
    if (maskScene) {
      const clearColor = renderer.getClearColor(new THREE.Color());
      const clearAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(this.maskTarget);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(maskScene, camera);
      renderer.setClearColor(clearColor, clearAlpha);
    } else {
      renderer.setRenderTarget(this.maskTarget);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
    }
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.target.dispose();
    this.maskTarget.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
