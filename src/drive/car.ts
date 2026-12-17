import * as THREE from "three";
import { CONFIG } from "./config";
import type { Input } from "./input";

// The player's car: a simple interior, the camera at the driver's eyes,
// headlights, and speed. It drives itself down the left lane.
export class Car {
  group = new THREE.Group();
  speed = CONFIG.car.startSpeedKmh / 3.6; // m/s
  highBeam = false;

  private lights: THREE.SpotLight[] = [];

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
    const dark = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, fog: false });
    const darker = new THREE.MeshBasicMaterial({ color: 0x050505, fog: false });
    const glow = new THREE.MeshBasicMaterial({ color: 0x3a2410, fog: false });

    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      this.group.add(m);
      return m;
    };

    // Dashboard across the car
    add(new THREE.BoxGeometry(1.7, 0.3, 0.6), dark, 0, 0.62, -1.05);
    // Instrument cluster glow behind the wheel
    add(new THREE.PlaneGeometry(0.22, 0.05), glow, seatOffsetX, 0.775, -0.85).rotation.x = -0.6;

    // Steering wheel
    const wheel = add(new THREE.TorusGeometry(0.17, 0.02, 6, 16), darker, seatOffsetX, 0.74, -0.6);
    wheel.rotation.x = -0.35;

    // A-pillars, leaning back towards the roof
    for (const x of [-0.82, 0.82]) {
      const pillar = add(new THREE.BoxGeometry(0.06, 0.8, 0.06), darker, x, 1.15, -0.95);
      pillar.rotation.x = -0.6;
    }

    // Roof edge above the windshield
    add(new THREE.BoxGeometry(1.7, 0.1, 0.4), darker, 0, 1.55, -0.55);

    // Rear-view mirror
    add(new THREE.BoxGeometry(0.2, 0.05, 0.02), darker, 0, 1.45, -0.75);
  }
}
