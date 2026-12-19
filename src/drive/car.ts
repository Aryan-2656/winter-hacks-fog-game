import * as THREE from "three";
import { CONFIG } from "./config";
import type { Input } from "./input";
import { buildInterior, type Interior } from "./interior";
import { Dashboard } from "./dashboard";
import { INTERIOR_LAYER } from "./fog";
import { Mist } from "./mist";
import { click } from "../audio/cabin";
import { showToast } from "../ui/toast";
import { TOASTS } from "../story/toasts";

// The player's car: a simple interior, the camera at the driver's eyes,
// headlights, and speed. It drives itself down the left lane.
export class Car {
  group = new THREE.Group();
  speed = CONFIG.car.startSpeedKmh / 3.6; // m/s
  highBeam = false;
  cruise = false;
  autoKmh: number | null = null; // the ending: the car drives itself at this speed and ignores the keys // holds its speed when neither W nor S is pressed (the guided drive's opening)
  fogLamps = false; // F
  hazards = false; // H
  demister = false; // C
  mist = new Mist();
  // Which lane the car is heading for. A and D change it. 0 = its own lane, the left one.
  laneX: number = CONFIG.road.laneX;
  private heading = 0; // radians the car is turned: + is towards the right of the road
  private blink = 0; // seconds, for the hazard lights
  private blinkLit = false;
  private fogSpots: THREE.SpotLight[] = [];
  private hazardMaterial = new THREE.MeshBasicMaterial();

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

    // Fog lamps: low and wide, under the bumper. Always in the scene, just turned to 0 when off, because
    // adding or removing a light makes three.js recompile every shader (a stutter).
    const f = CONFIG.fogLamps;
    for (const x of [-0.6, 0.6]) {
      const lamp = new THREE.SpotLight(0xfff2d8, 0, f.distance, f.angle, f.penumbra, 1);
      lamp.layers.enableAll();
      lamp.position.set(x, 0.3, -2.47);
      lamp.target.position.set(x, 0, -f.aimDistance);
      this.group.add(lamp, lamp.target);
      this.fogSpots.push(lamp);
    }

    // Hazard lamps at the four corners, on the world layer so they are fogged and glow like any lamp.
    const amber = new THREE.BoxGeometry(0.2, 0.1, 0.05);
    for (const [x, y, z] of [[-0.78, 0.62, -2.44], [0.78, 0.62, -2.44], [-0.78, 0.78, CONFIG.follower.carBack], [0.78, 0.78, CONFIG.follower.carBack]]) {
      const m = new THREE.Mesh(amber, this.hazardMaterial);
      m.position.set(x, y, z);
      this.group.add(m);
    }
    this.hazardMaterial.color.setRGB(0.15, 0.06, 0);

    this.group.add(this.mist.mesh);
  }

  get speedKmh() {
    return this.speed * 3.6;
  }

  setHighBeam(on: boolean) {
    if (this.highBeam !== on) this.toggleBeam();
  }

  toggleBeam() {
    this.highBeam = !this.highBeam;
    this.applyBeam();
    showToast(this.highBeam ? TOASTS.highBeam : TOASTS.lowBeam);
  }

  update(dt: number, input: Input) {
    const c = CONFIG.car;
    if (this.autoKmh === null) this.switches(dt, input);
    const before = this.speed;
    if (this.autoKmh !== null) this.speed += (this.autoKmh / 3.6 - this.speed) * Math.min(1, dt);
    else if (input.isDown("KeyW") || input.isDown("KeyS")) this.cruise = false;
    if (this.autoKmh !== null) {
      // driving itself: no keys
    } else if (input.isDown("KeyW")) this.speed += c.accel * dt;
    else if (input.isDown("KeyS")) this.speed -= c.brakeDecel * dt;
    else if (!this.cruise) this.speed -= c.coastDecel * dt;
    this.speed = Math.min(Math.max(this.speed, 0), c.maxSpeedKmh / 3.6);

    this.steer(dt);

    this.dashboard.update(this.speedKmh, this.highBeam, {
      fog: this.fogLamps,
      hazard: this.hazards,
      hazardLit: this.blinkLit,
      demist: this.demister,
    });
    this.interior.update(dt, dt > 0 ? (this.speed - before) / dt : 0, this.speed);

    this.camera.rotation.y = input.yaw;
    this.camera.rotation.x = input.pitch;
  }

  // The switches that aren't held down: fog lamps, hazards, demister, and the lane keys.
  private switches(dt: number, input: Input) {
    if (dt === 0) {
      // Paused: ignore key presses that happen now, so they don't all fire when you carry on
      for (const code of ["KeyF", "KeyH", "KeyC", "KeyA", "KeyD"]) input.justPressed(code);
      return;
    }
    if (input.justPressed("KeyF")) {
      this.fogLamps = !this.fogLamps;
      click();
      showToast(this.fogLamps ? TOASTS.fogLampsOn : TOASTS.fogLampsOff);
      const f = CONFIG.fogLamps;
      for (const lamp of this.fogSpots) lamp.intensity = this.fogLamps ? f.intensity : 0;
    }
    if (input.justPressed("KeyH")) {
      this.hazards = !this.hazards;
      this.blink = 0;
      this.blinkLit = this.hazards;
      this.interior.setHazards(this.hazards);
      click();
      showToast(this.hazards ? TOASTS.hazardsOn : TOASTS.hazardsOff);
    }
    if (input.justPressed("KeyC")) {
      this.demister = !this.demister;
      click(0.1, 1300);
      showToast(this.demister ? TOASTS.demisterOn : TOASTS.demisterOff);
    }
    if (input.justPressed("KeyD")) this.laneX = CONFIG.lane.rightX;
    if (input.justPressed("KeyA")) this.laneX = CONFIG.road.laneX;

    // Hazards blink, with a tick for each beat like the real relay
    if (this.hazards) {
      this.blink += dt;
      const lit = (this.blink * CONFIG.hazards.blinkHz) % 1 < 0.5;
      if (lit !== this.blinkLit) {
        this.blinkLit = lit;
        click(0.07, lit ? 2200 : 1500);
      }
    } else this.blinkLit = false;
    const h = CONFIG.hazards.colour;
    if (this.blinkLit) this.hazardMaterial.color.setRGB(h[0], h[1], h[2]);
    else this.hazardMaterial.color.setRGB(0.15, 0.06, 0);

    this.mist.update(dt, this.demister);
  }

  // Steering towards the chosen lane: aim the car across, drive, then straighten up. The sideways
  // movement is the forward speed times the sine of the heading, so no speed means no sideways.
  private steer(dt: number) {
    const L = CONFIG.lane;
    const err = this.laneX - this.group.position.x;
    const grip = Math.min(this.speed / L.fullSteerSpeed, 1); // barely steers while crawling
    const target = Math.min(Math.max(err * L.steerGain, -L.maxHeading), L.maxHeading) * grip;
    this.heading += (target - this.heading) * Math.min(1, L.response * dt);
    if (Math.abs(err) < 0.02 && Math.abs(this.heading) < 0.01) {
      this.heading = 0;
      this.group.position.x = this.laneX;
    }
    this.group.position.z -= this.speed * Math.cos(this.heading) * dt;
    this.group.position.x += this.speed * Math.sin(this.heading) * dt;
    this.group.rotation.y = -this.heading; // the whole car turns, and the view with it
  }

  // The turn right now, for the recorder.
  get yaw() {
    return this.group.rotation.y;
  }

  setYaw(rotationY: number) {
    this.group.rotation.y = rotationY;
    this.heading = -rotationY;
  }

  // A fresh try: everything the player switched on is off again, and the car is back in its lane.
  resetControls() {
    this.cruise = false;
    this.autoKmh = null;
    this.fogLamps = false;
    this.hazards = false;
    this.demister = false;
    this.blinkLit = false;
    this.interior.setHazards(false);
    for (const lamp of this.fogSpots) lamp.intensity = 0;
    this.hazardMaterial.color.setRGB(0.15, 0.06, 0);
    this.mist.reset();
    this.laneX = CONFIG.road.laneX;
    this.group.position.x = CONFIG.road.laneX;
    this.heading = 0;
    this.group.rotation.y = 0;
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
