import * as THREE from "three";
import { CONFIG } from "./config";

// The last step of every frame:
//  - bloom: a soft glow around anything bright (the speedometer, tail lights, headlights in the fog)
//  - a light film grain, so the picture feels like a low-quality recording.
// Tuning is in CONFIG.filter.

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

function pass(uniforms: Record<string, THREE.IUniform>, fragmentShader: string) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VERTEX, fragmentShader }),
  );
}

function glowTarget() {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
}

export class ScreenFilter {
  // Draw the frame into this, then call render() to put it on screen.
  readonly target: THREE.WebGLRenderTarget;

  // The bloom is worked out at a quarter of the screen size: cheaper, and softer.
  private glowA = glowTarget();
  private glowB = glowTarget();
  private bright: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private blur: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private final: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();
  private time = 0;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    const b = CONFIG.filter.bloom;

    // Keeps only what's brighter than the threshold, averaged down to a quarter size.
    this.bright = pass(
      {
        tScene: { value: this.target.texture },
        texel: { value: new THREE.Vector2() },
        threshold: { value: b.threshold },
      },
      /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 texel;
        uniform float threshold;
        varying vec2 vUv;
        void main() {
          vec3 c = vec3(0.0);
          for (int x = -1; x <= 2; x++)
            for (int y = -1; y <= 2; y++)
              c += texture2D(tScene, vUv + vec2(float(x) - 0.5, float(y) - 0.5) * texel).rgb;
          c /= 16.0;
          gl_FragColor = vec4(max(c - threshold, 0.0), 1.0);
        }
      `,
    );

    // A soft blur in one direction. Run across, then down.
    this.blur = pass(
      {
        tInput: { value: null },
        step: { value: new THREE.Vector2() },
      },
      /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 step;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tInput, vUv).rgb * 0.227;
          c += (texture2D(tInput, vUv + step * 1.385).rgb + texture2D(tInput, vUv - step * 1.385).rgb) * 0.316;
          c += (texture2D(tInput, vUv + step * 3.231).rgb + texture2D(tInput, vUv - step * 3.231).rgb) * 0.070;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    );

    this.final = pass(
      {
        tScene: { value: this.target.texture },
        tGlow: { value: this.glowA.texture },
        glowStrength: { value: b.strength },
        grainTime: { value: 0 },
        grain: { value: CONFIG.filter.grain },
      },
      /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tGlow;
        uniform float glowStrength;
        uniform float grainTime;
        uniform float grain;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec3 c = texture2D(tScene, vUv).rgb + texture2D(tGlow, vUv).rgb * glowStrength;
          gl_FragColor = vec4(min(c, 1.0), 1.0);
          #include <colorspace_fragment>
          // Grain on the final screen colours, so it's equally visible in dark and light areas.
          gl_FragColor.rgb += (hash(gl_FragCoord.xy + grainTime * 17.0) - 0.5) * grain;
        }
      `,
    );
  }

  update(dt: number) {
    this.time += dt;
    this.final.material.uniforms.grainTime.value = Math.floor(this.time * CONFIG.filter.grainFps);
  }

  // Keeps the targets the same size as the screen. Call before drawing into `target`.
  resize() {
    this.renderer.getDrawingBufferSize(this.size);
    const { x, y } = this.size;
    if (this.target.width === x && this.target.height === y) return;
    this.target.setSize(x, y);
    const gx = Math.max(1, Math.floor(x / 4)), gy = Math.max(1, Math.floor(y / 4));
    this.glowA.setSize(gx, gy);
    this.glowB.setSize(gx, gy);
    this.bright.material.uniforms.texel.value.set(1 / x, 1 / y);
  }

  render() {
    const r = this.renderer;
    const blur = this.blur.material.uniforms;
    const gx = this.glowA.width, gy = this.glowA.height;

    r.setRenderTarget(this.glowA);
    r.render(this.bright, this.quadCamera);
    for (let i = 0; i < CONFIG.filter.bloom.passes; i++) {
      blur.tInput.value = this.glowA.texture;
      blur.step.value.set(1 / gx, 0);
      r.setRenderTarget(this.glowB);
      r.render(this.blur, this.quadCamera);
      blur.tInput.value = this.glowB.texture;
      blur.step.value.set(0, 1 / gy);
      r.setRenderTarget(this.glowA);
      r.render(this.blur, this.quadCamera);
    }

    r.setRenderTarget(null);
    r.render(this.final, this.quadCamera);
  }
}
