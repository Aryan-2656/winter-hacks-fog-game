import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { CONFIG } from "./config";
import { makeTexture, type TextureKind } from "./textures";

// Building blocks for the inside of the car: materials that glow faintly on their own
// (so the cabin isn't pitch black) and boxes whose textures stay the same size on every face.

// A matte material for the cabin. With a texture kind, the surface gets that texture.
// It's lit by the cabin lights (see Car), and gets darker the lower it sits in the car,
// the way shadow gathers in footwells and under seats.
export function cabinMat(color: number, texture?: TextureKind, tilesPerMetre: number = CONFIG.interior.texturesPerMetre) {
  const map = texture ? makeTexture(texture, tilesPerMetre) : null;
  const m = new THREE.MeshLambertMaterial({
    color,
    map,
    emissive: color,
    emissiveMap: map,
    emissiveIntensity: CONFIG.interior.selfLight,
    fog: false,
  });
  addFloorShadow(m);
  return m;
}

// Darkens a material towards the floor of the car. Cheap stand-in for real shadows.
export function addFloorShadow(m: THREE.Material) {
  const s = CONFIG.interior.lighting.floorShadow;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.shadowStrength = { value: s.strength };
    shader.uniforms.shadowRange = { value: new THREE.Vector2(s.floorY, s.clearY) };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vCabinY;\nvoid main() {")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n  vCabinY = (modelMatrix * vec4(transformed, 1.0)).y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "varying float vCabinY;\nuniform float shadowStrength;\nuniform vec2 shadowRange;\nvoid main() {",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
  float cabinShade = mix(1.0 - shadowStrength, 1.0, smoothstep(shadowRange.x, shadowRange.y, vCabinY));
  diffuseColor.rgb *= cabinShade;
  totalEmissiveRadiance *= cabinShade;`,
      );
  };
}

// Something that gives off its own light, like a display or a bulb.
export function glowMat(color: number, brightness = 1, map: THREE.Texture | null = null) {
  const m = new THREE.MeshBasicMaterial({ color, map, fog: false, toneMapped: false });
  m.color.multiplyScalar(brightness);
  return m;
}

// Texture coordinates in metres, projected from whichever side each point faces.
// A texture then repeats at the same size on a big panel and a small knob, on any shape.
function metreUVs(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (ax >= ay && ax >= az) uv.setXY(i, z, y);
    else if (ay >= az) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
}

type Rot = [number, number, number];

// A side view of a part, as [z, y] corner points in car coordinates, with an optional rounding
// radius per corner. Every corner is rounded by `radius` unless it has its own.
// Used with Kit.extrude to build curved, cushioned shapes like a dashboard or a seat.
export type Corner = [z: number, y: number, radius?: number];

export function roundedOutline(corners: Corner[], radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const [z, y, r = radius] = corners[i];
    const prev = corners[(i + n - 1) % n];
    const next = corners[(i + 1) % n];
    const toPrev = new THREE.Vector2(prev[0] - z, prev[1] - y);
    const toNext = new THREE.Vector2(next[0] - z, next[1] - y);
    const a = toPrev.clone().setLength(Math.min(r, toPrev.length() / 2)).add(new THREE.Vector2(z, y));
    const b = toNext.clone().setLength(Math.min(r, toNext.length() / 2)).add(new THREE.Vector2(z, y));
    if (i === 0) shape.moveTo(a.x, a.y);
    else shape.lineTo(a.x, a.y);
    shape.quadraticCurveTo(z, y, b.x, b.y);
  }
  shape.closePath();
  return shape;
}

// Adds parts to a group (or to another part, so they move together).
export class Kit {
  constructor(public parent: THREE.Object3D) {}

  box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [0, 0, 0]) {
    return this.mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, rot);
  }

  // A box with rounded edges, for anything moulded or padded: seats, dashboard, armrests.
  // radius: how round the edges are, in metres. It can't be more than half the smallest side.
  rbox(w: number, h: number, d: number, radius: number, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [0, 0, 0]) {
    const r = Math.min(radius, Math.min(w, h, d) / 2 - 0.0005);
    return this.mesh(new RoundedBoxGeometry(w, h, d, CONFIG.interior.roundness, r), m, x, y, z, rot);
  }

  // A curved part: a side-view outline (see roundedOutline) pushed out sideways to `width`.
  // The edges are softened by `bevel`, which also adds that much to the outline all round.
  extrude(outline: THREE.Shape, width: number, bevel: number, m: THREE.Material, x: number, y = 0, z = 0, rot: Rot = [0, 0, 0]) {
    const depth = Math.max(width - 2 * bevel, 0.001);
    const geo = new THREE.ExtrudeGeometry(outline, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: CONFIG.interior.roundness + 1,
      curveSegments: 10,
    });
    geo.translate(0, 0, -depth / 2); // centre it sideways
    geo.rotateY(-Math.PI / 2); // outline's x becomes car z, and it extrudes along car x
    return this.mesh(geo, m, x, y, z, rot);
  }

  // A curved part seen from the front: a cross-section outline (x, y) pushed out along z, front to back.
  // For things that run the length of the car, like door cards. The part starts at `z` and runs `length`
  // towards the back. The outline is drawn with roundedOutline, using [x, y] pairs.
  along(outline: THREE.Shape, length: number, bevel: number, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [0, 0, 0]) {
    const depth = Math.max(length - 2 * bevel, 0.001);
    const geo = new THREE.ExtrudeGeometry(outline, {
      depth,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: CONFIG.interior.roundness + 1,
      curveSegments: 10,
    });
    geo.translate(0, 0, bevel); // the bevel adds a little at the front, so the part really starts at z
    return this.mesh(geo, m, x, y, z, rot);
  }

  // A tapered tube squashed to an oval, for pillars and rails. It runs along its own y axis (turn it with rot).
  // flat: 1 = round, less than 1 = thinner from side to side.
  tube(radiusTop: number, radiusBottom: number, length: number, flat: number, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [0, 0, 0]) {
    const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 14);
    geo.scale(flat, 1, 1);
    return this.mesh(geo, m, x, y, z, rot);
  }

  // A cylinder lying along z, facing the driver, like a knob or a vent. Pass rot to turn it.
  disc(radius: number, depth: number, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [Math.PI / 2, 0, 0], sides = 20) {
    return this.mesh(new THREE.CylinderGeometry(radius, radius, depth, sides), m, x, y, z, rot);
  }

  ball(radius: number, m: THREE.Material, x: number, y: number, z: number, detail = 1) {
    return this.mesh(new THREE.IcosahedronGeometry(radius, detail), m, x, y, z);
  }

  mesh<G extends THREE.BufferGeometry>(geo: G, m: THREE.Material, x: number, y: number, z: number, rot: Rot = [0, 0, 0]) {
    metreUVs(geo);
    return this.add(new THREE.Mesh(geo, m), x, y, z, rot);
  }

  add<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, [rx, ry, rz]: Rot = [0, 0, 0]) {
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    this.parent.add(o);
    return o;
  }

  // A kit that adds to `o` instead, in o's own coordinates.
  on(o: THREE.Object3D) {
    return new Kit(o);
  }
}
