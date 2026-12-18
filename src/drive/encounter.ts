import type * as THREE from "three";
import { CONFIG } from "./config";
import type { Car } from "./car";
import { Truck } from "./truck";
import { CrashScreen } from "./crash";

// One truck at a time. It shows up in the fog ahead, brakes without warning,
// and either you stop in time or you don't.
//
//   waiting      no truck yet
//   approaching  still hidden in the fog, you're catching it up
//   ahead        close enough to see its tail lights, driving at its own speed
//   braking      it's braking
//   stopped      you both stopped. You made it
//   leaving      it drives off, then we go back to waiting
//   crashed      black screen, then reset
type Phase = "waiting" | "approaching" | "ahead" | "braking" | "stopped" | "leaving" | "crashed";

const random = ([min, max]: readonly [number, number]) => min + Math.random() * (max - min);

export class Encounter {
  phase: Phase = "waiting";

  private truck = new Truck();
  private screen = new CrashScreen();
  private speed = 0; // the truck's speed, m/s
  private timer: number = random(CONFIG.truck.firstWait);
  private farTime = 0; // how long the player has been hanging back
  private brakedAt = ""; // how the player was driving when the truck braked

  constructor(scene: THREE.Scene, private car: Car) {
    scene.add(this.truck.group);
  }

  // Metres between the front of your car and the back of the truck.
  get gap() {
    return this.car.group.position.z - CONFIG.truck.carFront - this.truck.group.position.z;
  }

  update(dt: number) {
    if (dt === 0) return;
    const c = CONFIG.truck;
    const car = this.car;

    switch (this.phase) {
      case "waiting":
        if (car.speedKmh > 15) this.timer -= dt;
        if (this.timer <= 0) {
          this.truck.place(CONFIG.road.laneX, car.group.position.z - c.carFront - c.spawnGap);
          this.truck.setBraking(false);
          this.speed = Math.max(0, car.speed - c.closingSpeed);
          this.phase = "approaching";
        }
        return;

      case "approaching":
        this.speed = Math.max(0, car.speed - c.closingSpeed);
        if (this.gap <= c.lockGap) {
          this.timer = random(c.followTime);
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
          this.truck.setBraking(true);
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
          this.truck.setBraking(false);
          this.brakedAt = "";
          this.phase = "leaving";
        }
        break;

      case "leaving":
        this.speed += c.leaveAccel * dt;
        if (this.gap > c.spawnGap) {
          this.truck.hide();
          this.timer = random(c.nextWait);
          this.phase = "waiting";
          return;
        }
        break;

      case "crashed":
        car.speed = 0;
        this.timer += dt; // seconds since the crash
        this.screen.tick(this.timer);
        if (this.timer >= CONFIG.crash.resetAfter) this.reset();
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
    this.screen.clear();
    this.screen.say("");
    this.truck.group.removeFromParent();
  }

  private reset() {
    this.screen.clear();
    this.screen.say("");
    this.truck.hide();
    this.car.speed = CONFIG.car.startSpeedKmh / 3.6;
    this.brakedAt = "";
    this.speed = 0;
    this.timer = random(CONFIG.truck.nextWait);
    this.phase = "waiting";
  }
}
