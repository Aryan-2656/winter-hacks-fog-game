import * as THREE from "three";
import { CONFIG } from "./config";
import type { Input } from "./input";
import { buildInterior } from "./interior";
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
      light.position.set(x, 0.7, -2.0);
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
    if (input.isDown("KeyW")) this.speed += c.accel * dt;
    else if (input.isDown("KeyS")) this.speed -= c.brakeDecel * dt;
    else this.speed -= c.coastDecel * dt;
    this.speed = Math.min(Math.max(this.speed, 0), c.maxSpeedKmh / 3.6);

    this.group.position.z -= this.speed * dt;

    this.dashboard.update(this.speedKmh, this.highBeam);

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
    const interior = buildInterior();
    interior.traverse((o) => o.layers.set(INTERIOR_LAYER));
    this.group.add(interior);

    // Instrument cluster, angled up towards the driver's eyes
    this.dashboard.mesh.layers.set(INTERIOR_LAYER);
    this.dashboard.mesh.position.set(seatOffsetX, 0.84, -0.62);
    this.dashboard.mesh.rotation.x = -0.45;
    this.group.add(this.dashboard.mesh);

    const g = CONFIG.interior.clusterGlow;
    const glow = new THREE.PointLight(g.color, g.intensity, g.distance, 1);
    glow.layers.enableAll();
    glow.position.set(seatOffsetX, 0.85, -0.55);
    this.group.add(glow);
  }
}
