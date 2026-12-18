import * as THREE from "three";
import { CONFIG } from "./config";

// An endless straight road made of segments that get moved ahead of the car
// once the car has passed them.
export class Road {
  group = new THREE.Group();
  private segments: THREE.Group[] = [];
  private ground: THREE.Mesh;

  constructor() {
    const { width, segmentLength, segmentCount, dashLength, dashPeriod, postSpacing, treesPerSegment } =
      CONFIG.road;

    const asphalt = new THREE.MeshLambertMaterial({ color: 0x2b2b2d });
    const paint = new THREE.MeshLambertMaterial({ color: 0xd8d8d0 });
    const post = new THREE.MeshLambertMaterial({ color: 0xe6e6e6 });
    const reflector = new THREE.MeshBasicMaterial({ color: 0x8a2a1a });
    const tree = new THREE.MeshLambertMaterial({ color: 0x1c241c });

    const roadGeo = new THREE.PlaneGeometry(width, segmentLength);
    const dashGeo = new THREE.PlaneGeometry(0.15, dashLength);
    const edgeGeo = new THREE.PlaneGeometry(0.12, segmentLength);
    const postGeo = new THREE.BoxGeometry(0.12, 1.0, 0.12);
    const reflectorGeo = new THREE.BoxGeometry(0.13, 0.12, 0.13);
    const treeGeo = new THREE.ConeGeometry(1.6, 6, 6);

    for (let i = 0; i < segmentCount; i++) {
      const seg = new THREE.Group();

      const surface = new THREE.Mesh(roadGeo, asphalt);
      surface.rotation.x = -Math.PI / 2;
      seg.add(surface);

      // Centre dashes
      for (let z = -segmentLength / 2; z < segmentLength / 2; z += dashPeriod) {
        const dash = new THREE.Mesh(dashGeo, paint);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(0, 0.01, z + dashLength / 2);
        seg.add(dash);
      }

      // Edge lines
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(edgeGeo, paint);
        edge.rotation.x = -Math.PI / 2;
        edge.position.set(side * (width / 2 - 0.2), 0.01, 0);
        seg.add(edge);
      }

      // Roadside posts
      for (let z = -segmentLength / 2; z < segmentLength / 2; z += postSpacing) {
        for (const side of [-1, 1]) {
          const p = new THREE.Mesh(postGeo, post);
          p.position.set(side * (width / 2 + 1), 0.5, z);
          seg.add(p);
          const r = new THREE.Mesh(reflectorGeo, reflector);
          r.position.set(side * (width / 2 + 1), 0.85, z);
          seg.add(r);
        }
      }

      // A few trees further out
      for (let t = 0; t < treesPerSegment; t++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const m = new THREE.Mesh(treeGeo, tree);
        m.position.set(side * (width / 2 + 4 + Math.random() * 10), 3, (Math.random() - 0.5) * segmentLength);
        seg.add(m);
      }

      seg.position.z = segmentLength - i * segmentLength;
      this.segments.push(seg);
      this.group.add(seg);
    }

    // Dirt on both sides, follows the car.
    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshLambertMaterial({ color: 0x1d1a16 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -0.02;
    this.group.add(this.ground);
  }

  update(carZ: number) {
    const { segmentLength, segmentCount } = CONFIG.road;
    const total = segmentCount * segmentLength;
    const edge = carZ + segmentLength; // the nearest end of the road: one segment behind the car
    for (const seg of this.segments) {
      // Keep every segment within one road-length ahead of that edge. This works both ways, so the
      // road is still there when the car is put back at the start (the rewind does that).
      const behind = edge - seg.position.z;
      const wrapped = ((behind % total) + total) % total;
      seg.position.z = edge - wrapped;
    }
    this.ground.position.z = carZ;
  }
}
