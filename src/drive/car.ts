import * as THREE from "three";
import { CONFIG } from "./config";
import type { Input } from "./input";
import { buildInterior, type Interior } from "./interior";
import { Dashboard } from "./dashboard";
import { INTERIOR_LAYER } from "./fog";

// The player's car: a simple interior, the camera at the driver's eyes,
// headlights, and speed. It drives itself down the left lane.
export class Car {
  group = new THREE.Group();
  speed = CONFIG.car.startSpeedKmh / 3.6; // m/s
  highBeam = false;

  private lights: THREE.SpotLight[] = [];
  private dashboard = new Dashboard();
  private interior!: Interior;

  constructor(public camera: THREE.PerspectiveCamera) {
    const { seatOffsetX, eyeHeight } = CONFIG.driver;
    this.group.position.x = CONFIG.road.laneX;

    camera.position.set(seatOffsetX, eyeHeight, 0);
    camera.rotation.order = "YXZ";
    this.group.add(camera);

    this.buildInterior();

    for (const x of [-0.65, 0.65]) {
      const light = new THREE.SpotLight(0xfff2d8);
      light.decay = 1;
      light.layers.enableAll();
      light.position.set(x, 0.62, -2.47); // in front of the nose: anywhere further back and they light the bonnet from inside
      this.group.add(light);
      this.group.add(light.target);
      this.lights.push(light);
    }
    this.applyBeam();
  }

  get speedKmh() {
    return this.speed * 3.6;
  }

  toggleBeam() {
    this.highBeam = !this.highBeam;
    this.applyBeam();
  }

  update(dt: number, input: Input) {
    const c = CONFIG.car;
    const before = this.speed;
    if (input.isDown("KeyW")) this.speed += c.accel * dt;
    else if (input.isDown("KeyS")) this.speed -= c.brakeDecel * dt;
    else this.speed -= c.coastDecel * dt;
    this.speed = Math.min(Math.max(this.speed, 0), c.maxSpeedKmh / 3.6);

    this.group.position.z -= this.speed * dt;

    this.dashboard.update(this.speedKmh, this.highBeam);
    this.interior.update(dt, dt > 0 ? (this.speed - before) / dt : 0, this.speed);

    this.camera.rotation.y = input.yaw;
    this.camera.rotation.x = input.pitch;
  }

  private applyBeam() {
    const b = this.highBeam ? CONFIG.headlights.high : CONFIG.headlights.low;
    for (const light of this.lights) {
      light.intensity = b.intensity;
      light.distance = b.distance;
      light.angle = b.angle;
      light.penumbra = b.penumbra;
      light.target.position.set(light.position.x, b.aimHeight, -b.aimDistance);
    }
  }

  private buildInterior() {
    const { seatOffsetX } = CONFIG.driver;
    this.interior = buildInterior();
    this.interior.group.traverse((o) => o.layers.set(INTERIOR_LAYER));
    this.group.add(this.interior.group);

    // Instrument cluster, on the front of its housing in the dashboard
    const mount = this.interior.clusterMount;
    this.dashboard.mesh.layers.set(INTERIOR_LAYER);
    this.dashboard.mesh.position.copy(mount.position);
    this.dashboard.mesh.rotation.x = -mount.tilt;
    this.group.add(this.dashboard.mesh);

    // Light coming into the cabin from outside. On the interior layer only, so the road isn't lit by it.
    const l = CONFIG.interior.lighting;
    for (const { color, intensity, from } of [l.fogLight, l.sideLight]) {
      const light = new THREE.DirectionalLight(color, intensity);
      light.layers.set(INTERIOR_LAYER);
      light.position.set(from[0], from[1], from[2]);
      light.target.position.set(0, 0.7, 0.4); // middle of the cabin
      this.group.add(light, light.target);
    }

    const g = CONFIG.interior.clusterGlow;
    const glow = new THREE.PointLight(g.color, g.intensity, g.distance, 1);
    glow.layers.enableAll();
    glow.position.set(seatOffsetX, 0.8, -0.5); // just in front of the cluster, so it lights the wheel and dash top
    this.group.add(glow);
  }
}
