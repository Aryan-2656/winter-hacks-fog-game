import type * as THREE from "three";
import { CONFIG } from "./config";
import type { Car } from "./car";
import { Truck } from "./truck";
import { CrashScreen } from "./crash";
import { Recorder, RewindEffect, rewindSeconds } from "./replay";
import { REWIND } from "../story/rewind";

// One truck at a time. It shows up in the fog ahead, brakes without warning,
// and either you stop in time or you don't.
//
//   waiting      no truck yet
//   approaching  still hidden in the fog, you're catching it up
//   ahead        close enough to see its tail lights, driving at its own speed
//   braking      it's braking
//   stopped      you both stopped. You made it
//   leaving      it drives off, then we go back to waiting
//   crashed      black screen, the bang and how fast you were going
//   rewinding    the drive plays backwards, like a tape
//   caption      black again, "Let's try that again."
// After the caption the car is back where it started and the same truck turns up at the same moment:
// same road, same truck, a new chance. The trucks' timing comes from a seed that is reused on each try.
type Phase = "waiting" | "approaching" | "ahead" | "braking" | "stopped" | "leaving" | "crashed" | "rewinding" | "caption";

// A small seeded random number generator, so a retry can repeat the same truck timing.
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Encounter {
  phase: Phase = "waiting";

  private truck = new Truck();
  private screen = new CrashScreen();
  private speed = 0; // the truck's speed, m/s
  private seed = Math.floor(Math.random() * 2 ** 32);
  private rng = seeded(this.seed);
  private timer: number = this.random(CONFIG.truck.firstWait);
  private recorder = new Recorder();
  private effect = new RewindEffect();
  private startZ: number;
  private truckBraking = false;
  private rewindT = 0;
  private rewindLen = 0;
  attempt = 1; // which try this is: 1 is the first drive, 2 the second
  private farTime = 0; // how long the player has been hanging back
  private brakedAt = ""; // how the player was driving when the truck braked

  constructor(scene: THREE.Scene, private car: Car) {
    scene.add(this.truck.group);
    this.startZ = car.group.position.z;
  }

  private random([min, max]: readonly [number, number]) {
    return min + this.rng() * (max - min);
  }

  private brake(on: boolean) {
    this.truckBraking = on;
    this.truck.setBraking(on);
  }

  // Metres between the front of your car and the back of the truck.
  get gap() {
    return this.car.group.position.z - CONFIG.truck.carFront - this.truck.group.position.z;
  }

  update(dt: number) {
    if (dt === 0) return;
    const c = CONFIG.truck;
    const car = this.car;

    // Remember every frame of the drive, so a crash can be played backwards
    if (this.phase !== "crashed" && this.phase !== "rewinding" && this.phase !== "caption") {
      const p = this.truck.group.position;
      this.recorder.add(dt, {
        carZ: car.group.position.z,
        carSpeed: car.speed,
        truckX: p.x,
        truckY: p.y,
        truckZ: p.z,
        truckBraking: this.truckBraking,
      });
    }

    switch (this.phase) {
      case "waiting":
        if (car.speedKmh > 15) this.timer -= dt;
        if (this.timer <= 0) {
          this.truck.place(CONFIG.road.laneX, car.group.position.z - c.carFront - c.spawnGap);
          this.brake(false);
          this.speed = Math.max(0, car.speed - c.closingSpeed);
          this.phase = "approaching";
        }
        return;

      case "approaching":
        this.speed = Math.max(0, car.speed - c.closingSpeed);
        if (this.gap <= c.lockGap) {
          this.timer = this.random(c.followTime);
          this.farTime = 0;
          this.phase = "ahead";
        }
        break;

      case "ahead":
        this.timer -= dt;
        this.farTime = this.gap > c.lockGap + 5 ? this.farTime + dt : 0;
        if (this.farTime > c.patience) {
          this.phase = "approaching";
        } else if (this.gap <= c.brakeGap || (this.timer <= 0 && this.gap <= c.lockGap)) {
          this.brake(true);
          this.brakedAt = `${Math.round(car.speedKmh)} km/h on ${car.highBeam ? "high" : "low"} beam`;
          this.phase = "braking";
        }
        break;

      case "braking":
        this.speed = Math.max(0, this.speed - c.brakeDecel * dt);
        if (this.speed === 0 && car.speed < 0.3 && this.gap > 0) {
          this.screen.say(`You stopped with ${Math.max(this.gap, 0.1).toFixed(1)} m to spare.`);
          this.timer = CONFIG.crash.messageTime;
          this.phase = "stopped";
        }
        break;

      case "stopped":
        this.timer -= dt;
        if (this.timer <= 0) {
          this.screen.say("");
          this.brake(false);
          this.brakedAt = "";
          this.phase = "leaving";
        }
        break;

      case "leaving":
        this.speed += c.leaveAccel * dt;
        if (this.gap > c.spawnGap) {
          this.truck.hide();
          this.timer = this.random(c.nextWait);
          this.phase = "waiting";
          return;
        }
        break;

      case "crashed":
        car.speed = 0;
        this.timer += dt; // seconds since the crash
        this.screen.tick(this.timer);
        if (this.timer >= REWIND.holdBlack) this.startRewind();
        return;

      case "rewinding": {
        this.rewindT += dt;
        const p = Math.min(this.rewindT / this.rewindLen, 1);
        // Starts slow, runs fast, slows at the end, like a tape getting up to speed
        const eased = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
        const f = this.recorder.at(eased);
        car.group.position.z = f.carZ;
        car.speed = f.carSpeed;
        this.truck.group.position.set(f.truckX, f.truckY, f.truckZ);
        this.truck.setBraking(f.truckBraking);
        this.effect.update(p, this.recorder.duration, performance.now() / 1000);
        if (p >= 1) {
          this.effect.stop();
          const lines = REWIND.retryLines;
          this.screen.caption(lines[Math.min(this.attempt - 1, lines.length - 1)]);
          this.timer = 0;
          this.phase = "caption";
        }
        return;
      }

      case "caption":
        car.speed = 0;
        this.timer += dt;
        if (this.timer >= REWIND.captionFadeIn + REWIND.captionHold) {
          this.reset();
          this.screen.lift(REWIND.captionFadeOut);
        }
        return;
    }

    this.truck.group.position.z -= this.speed * dt;

    if (this.gap <= 0) {
      this.screen.crash(this.brakedAt ? `You were doing ${this.brakedAt} when it braked.` : "");
      car.speed = 0;
      this.timer = 0;
      this.phase = "crashed";
    }
  }

  // Take the truck out of the world and clear any message, for when the scene ends.
  dispose() {
    this.effect.stop();
    this.screen.clear();
    this.screen.say("");
    this.truck.group.removeFromParent();
  }

  // The black screen is gone and the tape is rolling: show the world running backwards.
  private startRewind() {
    this.rewindT = 0;
    this.rewindLen = rewindSeconds(this.recorder.duration);
    this.screen.reveal();
    this.effect.start();
    this.phase = "rewinding";
  }

  // Back to the start of the road for another try, with the same truck at the same moment.
  private reset() {
    this.attempt++;
    this.recorder.clear();
    this.rng = seeded(this.seed);
    this.truck.hide();
    this.brake(false);
    this.car.group.position.z = this.startZ;
    this.car.speed = CONFIG.car.startSpeedKmh / 3.6;
    this.brakedAt = "";
    this.speed = 0;
    this.timer = this.random(CONFIG.truck.firstWait);
    this.phase = "waiting";
  }
}
