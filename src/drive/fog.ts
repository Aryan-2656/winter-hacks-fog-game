import * as THREE from "three";
import { CONFIG } from "./config";

// Things on this layer are drawn after the fog, so the inside of the car never gets foggy.
export const INTERIOR_LAYER = 1;

// Draws the world, lays fog over it, then draws the inside of the car on top.
//
// The fog does two things:
//  1. It hides things with distance. Bright lights get through further than objects do.
//  2. It lights up wherever the headlight beam passes through it. Low beam stays under
//     your line of sight. High beam goes straight into it, so you get a white wall.
export class FogRenderer {
  visibility: number = CONFIG.fog.low.visibility;

  private blend = 0; // 0 = low beam, 1 = high beam
  // Low-beam visibility right now, and where it's drifting to. High beam scales from it.
  private lowVisibility: number = CONFIG.fog.low.visibility;
  private targetLowVisibility: number = CONFIG.fog.low.visibility;
  private lowColor = new THREE.Color(CONFIG.fog.low.color);
  private highColor = new THREE.Color(CONFIG.fog.high.color);
  private target: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();

  constructor(private renderer: THREE.WebGLRenderer) {
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.target.depthTexture = new THREE.DepthTexture(1, 1);

    const material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        projectionInverse: { value: new THREE.Matrix4() },
        viewToCar: { value: new THREE.Matrix4() },
        fogColor: { value: this.lowColor.clone() },
        beamColor: { value: new THREE.Color(CONFIG.fog.beamColor) },
        visibility: { value: CONFIG.fog.low.visibility },
        lightReach: { value: CONFIG.fog.lightReach },
        glow: { value: CONFIG.fog.low.glow },
        beamTop: { value: CONFIG.fog.low.beamTop },
        wisps: { value: CONFIG.fog.wisps },
        carZ: { value: 0 },
        time: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform mat4 projectionInverse;
        uniform mat4 viewToCar;
        uniform vec3 fogColor;
        uniform vec3 beamColor;
        uniform float visibility;
        uniform float lightReach;
        uniform float glow;
        uniform float beamTop;
        uniform float wisps;
        uniform float carZ;
        uniform float time;
        varying vec2 vUv;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z);
        }

        // How much of something at distance d gets through the fog, 0 to 1.
        float through(float d, float range) {
          return exp(-3.5 * pow(d / range, 1.5));
        }

        void main() {
          vec3 scene = texture2D(tColor, vUv).rgb;
          float depth = texture2D(tDepth, vUv).r;

          // Work in car space, since that's where the headlights are.
          vec4 view = projectionInverse * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
          view /= view.w;
          vec3 eye = (viewToCar * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 ray = (viewToCar * view).xyz - eye;
          float dist = length(ray);
          vec3 dir = ray / dist;

          // 1. Fade things into the fog. Anything brighter than white counts as a light.
          vec3 col = mix(fogColor, min(scene, 1.0), through(dist, visibility));
          col += max(scene - 1.0, 0.0) * through(dist, visibility * lightReach);

          // 2. Walk along the line of sight and add up how much lit-up fog it crosses.
          const int STEPS = 16;
          float stepLen = min(dist, 40.0) / float(STEPS);
          float jitter = hash(vec3(gl_FragCoord.xy, 1.0));
          float lit = 0.0;
          for (int i = 0; i < STEPS; i++) {
            float s = (float(i) + jitter) * stepLen;
            vec3 p = eye + dir * s;
            vec3 fromLamp = p - vec3(0.0, 0.7, -2.0);
            float ahead = -fromLamp.z;
            if (ahead <= 0.0) continue;
            float beam = smoothstep(0.75, 0.2, abs(fromLamp.x) / ahead)
                       * smoothstep(beamTop, beamTop - 0.12, fromLamp.y / ahead);
            float patchy = mix(1.0, 2.0 * noise(vec3(p.x, p.y, p.z + carZ) * 0.3 + vec3(time * 0.15, 0.0, 0.0)), wisps);
            lit += beam * patchy * exp(-ahead / 14.0) * exp(-s / visibility) * stepLen;
          }
          col += beamColor * glow * lit * 0.02;

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  }

  // How far you can see on low beam, in metres. The fog drifts there over a few seconds.
  // High beam is always worse, by the same ratio as in CONFIG.fog.
  setLowBeamVisibility(metres: number) {
    this.targetLowVisibility = metres;
  }

  update(dt: number, highBeam: boolean) {
    const { low, high, switchSpeed, planChangeSpeed } = CONFIG.fog;
    this.blend += ((highBeam ? 1 : 0) - this.blend) * Math.min(1, switchSpeed * dt);
    this.lowVisibility +=
      (this.targetLowVisibility - this.lowVisibility) * Math.min(1, planChangeSpeed * dt);
    const mix = (a: number, b: number) => a + (b - a) * this.blend;

    const u = this.quad.material.uniforms;
    const highVisibility = this.lowVisibility * (high.visibility / low.visibility);
    this.visibility = mix(this.lowVisibility, highVisibility);
    u.visibility.value = this.visibility;
    u.glow.value = mix(low.glow, high.glow);
    u.beamTop.value = mix(low.beamTop, high.beamTop);
    u.fogColor.value.copy(this.lowColor).lerp(this.highColor, this.blend);
    u.time.value += dt;
  }

  // Draws the finished frame into `output`, or straight to the screen if it's null.
  render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    car: THREE.Object3D,
    output: THREE.WebGLRenderTarget | null = null,
  ) {
    const r = this.renderer;
    r.getDrawingBufferSize(this.size);
    if (this.target.width !== this.size.x || this.target.height !== this.size.y) {
      this.target.setSize(this.size.x, this.size.y);
    }

    scene.updateMatrixWorld();
    const u = this.quad.material.uniforms;
    u.viewToCar.value.copy(car.matrixWorld).invert().multiply(camera.matrixWorld);
    u.projectionInverse.value.copy(camera.projectionMatrixInverse);
    u.carZ.value = car.position.z;

    camera.layers.set(0);
    r.setRenderTarget(this.target);
    r.render(scene, camera);

    r.setRenderTarget(output);
    r.render(this.quad, this.quadCamera);

    r.autoClear = false;
    r.clearDepth();
    camera.layers.set(INTERIOR_LAYER);
    r.render(scene, camera);
    r.autoClear = true;
  }
}
