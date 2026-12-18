import * as THREE from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";

// Tools for modelling the car's body parts properly, instead of stacking boxes and cylinders.
//
// loft: a part that runs along a curved centreline (pillars, rails, seals). You give it the centreline
//   as a few 3D points, and a cross-section at each point. The cross-sections can all be different
//   (width, depth, corner roundness), and the part blends smoothly from one to the next.
// surface: a curved panel (door cards, roof lining) given as a function (u, v) -> point.

// A cross-section, drawn flat. x runs across the part (+x towards the outside of the car),
// y is depth (+y towards the inside of the cabin). Every profile in one loft needs the same point count.
export type Profile = THREE.Vector2[];

// A rounded rectangle cross-section, with its own radius at each corner, in this order:
// [outside-cabin, inside-cabin, inside-glass, outside-glass], i.e. (+x,+y), (-x,+y), (-x,-y), (+x,-y).
// Always gives 4 * (seg + 1) points, so profiles with different radii still line up.
export function roundRect(w: number, d: number, r: [number, number, number, number], shiftX = 0, shiftY = 0, seg = 4): Profile {
  const pts: Profile = [];
  const signs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let c = 0; c < 4; c++) {
    const rr = Math.max(0.002, Math.min(r[c], w / 2 - 0.001, d / 2 - 0.001));
    const cx = signs[c][0] * (w / 2 - rr);
    const cy = signs[c][1] * (d / 2 - rr);
    for (let i = 0; i <= seg; i++) {
      const a = ((c + i / seg) * Math.PI) / 2;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rr + shiftX, cy + Math.sin(a) * rr + shiftY));
    }
  }
  return pts;
}

// Sweep cross-sections along a smooth curve through `path`. profiles[i] is the shape at path[i].
// `inward` says which way the profile's +y should face (into the cabin); `outward` which way +x faces.
// Both ends are capped.
export function loft(path: THREE.Vector3[], profiles: Profile[], inward: THREE.Vector3, outward: THREE.Vector3, samples = 28) {
  const curve = new THREE.CatmullRomCurve3(path, false, "centripetal");
  const m = profiles[0].length;
  const pos: number[] = [];
  const idx: number[] = [];
  const rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const n = inward.clone().addScaledVector(tan, -inward.dot(tan)).normalize();
    const u = new THREE.Vector3().crossVectors(tan, n);
    if (u.dot(outward) < 0) u.negate();
    // Which two stations we're between, and how far along
    const s = t * (profiles.length - 1);
    const k = Math.min(Math.floor(s), profiles.length - 2);
    const f = s - k;
    const ring: THREE.Vector3[] = [];
    for (let j = 0; j < m; j++) {
      const a = profiles[k][j];
      const b = profiles[k + 1][j];
      ring.push(p.clone().addScaledVector(u, a.x + (b.x - a.x) * f).addScaledVector(n, a.y + (b.y - a.y) * f));
    }
    rings.push(ring);
    for (const v of ring) pos.push(v.x, v.y, v.z);
  }
  for (let i = 0; i < samples; i++) {
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      const c = (i + 1) * m + j;
      const d = (i + 1) * m + ((j + 1) % m);
      idx.push(a, c, b, b, c, d);
    }
  }
  // End caps get their own vertices, so the sides keep their smooth normals
  for (const [ring, flip] of [[rings[0], true], [rings[samples], false]] as const) {
    const base = pos.length / 3;
    const centre = new THREE.Vector3();
    for (const v of ring) {
      pos.push(v.x, v.y, v.z);
      centre.add(v);
    }
    centre.divideScalar(m);
    pos.push(centre.x, centre.y, centre.z);
    for (let j = 0; j < m; j++) {
      const a = base + j;
      const b = base + ((j + 1) % m);
      if (flip) idx.push(base + m, b, a);
      else idx.push(base + m, a, b);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// A curved panel: fn(u, v, out) writes the point at (u, v), both 0..1.
export function surface(fn: (u: number, v: number, out: THREE.Vector3) => void, nu: number, nv: number) {
  return new ParametricGeometry(fn, nu, nv);
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// 1 inside [a, b], 0 outside, with soft edges `e` wide
export const band = (x: number, a: number, b: number, e: number) => smooth(a - e, a + e, x) * (1 - smooth(b - e, b + e, x));
