import * as THREE from "three";
import { CONFIG } from "./config";
import type { Car } from "./car";
import { Truck } from "./truck";
import { TrafficCar } from "./vehicles";
import { CrashScreen } from "./crash";
import { Recorder, RewindEffect, rewindSeconds } from "./replay";
import { REWIND } from "../story/rewind";
import { DRIVES } from "../story/drives";
import { HAZARDS } from "../story/hazards";
import { horn } from "../audio/cabin";
import { RunLog, reactionForStopping } from "./runLog";
import { GUIDE } from "../story/guide";
import { GhostReplay } from "./ghostReplay";
import { SideRoad } from "./sideRoad";
import type { Road } from "./road";

// The things that happen on the road, one after another, in the fog.
//
// Two kinds of event take turns, starting with the braking truck:
//
//   brake     a truck shows up ahead, brakes without warning, and either you stop in time or you don't
//   overtake  a slow truck you catch up with. It never brakes. You can wait behind it until it turns
//             off, or pull into the other lane and pass it. Cars keep coming the other way
//
// Running all the time, on top of those:
//
//   oncoming  a car now and then in the right lane, coming at you. You see its lights, then the car, late
//   follower  if you stop on the road for a while, a car comes up behind you. Hazard lights make it slow
//
// Phases of the current event:
//
//   waiting      nothing yet
//   approaching  a truck is still hidden in the fog, you're catching it up
//   ahead        close enough to see its tail lights, driving at its own speed
//   braking      it's braking
//   stopped      you both stopped. You made it
//   leaving      it drives off, then we go back to waiting
//   slowAhead    the slow truck is ahead, doing its slow speed
//   slowLeaving  it has turned off the road
//   crashed      black screen, the bang and what happened
//   rewinding    the drive plays backwards, like a tape
//   caption      black again, "Let's try that again."
//   finished     the scene is over
//
// After the caption the car is back where it started and everything turns up at the same moment:
// same road, same vehicles, a new chance. The timing comes from seeds that are reused on each try.
type Phase =
  | "waiting" | "approaching" | "ahead" | "braking" | "stopped" | "leaving"
  | "slowAhead" | "slowLeaving"
  | "crashed" | "replay" | "rewinding" | "caption" | "finished";

// A small seeded random number generator, so a retry can repeat the same timing.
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

type Follower = "none" | "coming" | "braking" | "blind" | "waiting" | "passing";

export class Encounter {
  phase: Phase = "waiting";
  attempt = 1; // which try this is: 1 is the first drive, 2 the second

  private truck = new Truck();
  private slow = new Truck();
  private traffic = [new TrafficCar(), new TrafficCar()];
  private follower = new TrafficCar();
  private screen = new CrashScreen();
  private recorder = new Recorder();
  private effect = new RewindEffect();

  private seed = Math.floor(Math.random() * 2 ** 32);
  private rng = seeded(this.seed);
  private trafficRng = seeded(this.seed ^ 0x9e3779b9);
  private kind: "brake" | "overtake" = "brake";

  private speed = 0; // the brake truck's speed, m/s
  private timer: number = this.random(CONFIG.truck.firstWait);
  private farTime = 0; // how long the player has been hanging back
  private brakedAt = ""; // how the player was driving when the truck braked
  private brakedKmh = 0;
  private brakedBeam = "low";
  private hazardZ = 0; // where the car was when the truck's brake lights came on
  private hazardGap = 0; // metres to the truck at that moment
  private hazardVisibility = 60; // how far the player could see at that moment
  private replay: GhostReplay;
  private sideRoad: SideRoad;
  // The slow truck's turn: where its cab started (x, z), where its back is, how far along it is
  private turnStart = new THREE.Vector2();
  private turnRear = new THREE.Vector2();
  private turnDistance = 0;
  private turnTime = 0;
  private turning = false; // past the corner: it doesn't stop again
  private log = new RunLog();
  visibilityM = 60; // the fog scene keeps this up to date, for the run summary
  hold = false; // the guided drive holds the next truck back until the player is ready for it
  private cleanRun = false; // the first drive ended without a crash: rewind into the guided drive
  private truckBraking = false;
  private startZ: number;

  private slowSpeed = 0;
  private behindTime = 0; // seconds spent waiting behind the slow truck

  private trafficTimer: number = this.trafficRandom(CONFIG.traffic.gap);

  private stillFor = 0; // seconds stopped on the road
  private followerState: Follower = "none";
  private followerSpeed = 0;
  private followerWait = 0;

  private horned = new Set<object>(); // vehicles that have already sounded their horn
  private rewindT = 0;
  private rewindLen = 0;

  constructor(scene: THREE.Scene, private car: Car, private road?: Road) {
    for (const v of this.vehicles()) scene.add(v);
    this.sideRoad = new SideRoad(scene);
    this.replay = new GhostReplay(scene);
    this.startZ = car.group.position.z;
  }

  // Everything that moves besides your car, in a fixed order (the recorder relies on it).
  private vehicles() {
    return [this.truck.group, this.slow.group, ...this.traffic.map((t) => t.group), this.follower.group];
  }

  private random([min, max]: readonly [number, number]) {
    return min + this.rng() * (max - min);
  }

  private trafficRandom([min, max]: readonly [number, number]) {
    return min + this.trafficRng() * (max - min);
  }

  private brake(on: boolean) {
    this.truckBraking = on;
    this.truck.setBraking(on);
  }

  // Metres between the front of your car and the back of the brake truck.
  get gap() {
    return this.car.group.position.z - CONFIG.truck.carFront - this.truck.group.position.z;
  }

  // For the tips: is the player driving (not crashed, replaying, rewinding or reading a caption)?
  get driving() {
    return !["crashed", "replay", "rewinding", "caption", "finished"].includes(this.phase);
  }

  // Clear the line in the middle of the screen (the ending takes over)
  clearMessage() {
    this.screen.say("");
  }

  // What's happening, for the guided drive
  get state() {
    return this.phase;
  }

  get truckBrakingAhead() {
    return this.truckBraking && this.phase === "braking";
  }

  // For the tips: metres to what's ahead, or Infinity when there's nothing there.
  get truckGap() {
    const live = this.phase === "approaching" || this.phase === "ahead" || this.phase === "braking";
    return live && this.truck.group.position.y > -100 ? this.gap : Infinity;
  }

  get slowGap() {
    const s = this.slow.group.position;
    const live = this.phase === "slowAhead" || this.phase === "slowLeaving";
    return live && s.y > -100 ? this.car.group.position.z - CONFIG.truck.carFront - s.z : Infinity;
  }

  get oncomingGap() {
    const front = this.car.group.position.z - CONFIG.truck.carFront;
    let best = Infinity;
    for (const t of this.traffic) {
      const p = t.group.position;
      if (p.y < -100) continue;
      const gap = front - (p.z + t.length / 2);
      if (gap > -2 && gap < best) best = gap;
    }
    return best;
  }

  // The camera to draw from instead of the driver's eyes, while the ghost replay is on.
  get view() {
    return this.replay.active ? this.replay.camera : null;
  }

  // True once the scene is over (see src/story/drives.ts).
  get finished() {
    return this.phase === "finished";
  }

  // Is your car overlapping a box on the road? x is the box's middle, z runs from zMin (front) to zMax.
  private hits(x: number, zMin: number, zMax: number, halfWidth: number) {
    const car = this.car.group.position;
    const front = car.z - CONFIG.truck.carFront;
    const back = car.z + CONFIG.follower.carBack;
    return Math.abs(car.x - x) < 0.95 + halfWidth && front < zMax && back > zMin;
  }

  private crashWith(detail: string, tip = "", canReplay = false) {
    this.screen.crash(detail, tip, canReplay);
    this.screen.onRetry = () => {
      if (this.phase === "crashed") this.startRewind();
    };
    this.screen.onReplay = () => {
      if (this.phase !== "crashed") return;
      // Clear the road for the replay: only the truck, where the lights reached, and the ghosts
      for (const v of this.vehicles()) if (v !== this.truck.group) v.position.y = -1000;
      this.truck.setBraking(true);
      const front = this.car.group.position.z - CONFIG.truck.carFront;
      this.replay.start(front, this.hazardVisibility, this.truck, reactionForStopping());
      this.screen.reveal();
      this.phase = "replay";
    };
    this.car.speed = 0;
    this.timer = 0;
    this.phase = "crashed";
  }

  update(dt: number) {
    if (dt === 0) return;
    const c = CONFIG.truck;
    const car = this.car;

    // Remember every frame of the drive, so a crash can be played backwards
    if (this.phase !== "crashed" && this.phase !== "replay" && this.phase !== "rewinding" && this.phase !== "caption") {
      this.log.tick(dt, car.speedKmh, car.highBeam, car.fogLamps);
      const p = this.truck.group.position;
      const others: number[] = [];
      for (const v of this.vehicles()) others.push(v.position.x, v.position.y, v.position.z);
      this.recorder.add(dt, {
        carZ: car.group.position.z,
        carX: car.group.position.x,
        carYaw: car.yaw,
        carSpeed: car.speed,
        truckX: p.x,
        truckY: p.y,
        truckZ: p.z,
        truckBraking: this.truckBraking,
        others,
      });
    }

    // Cars coming the other way, and the one that comes up behind if you stop. They run through every
    // phase of the drive except the crash, the rewind and the end.
    if (this.phase !== "crashed" && this.phase !== "replay" && this.phase !== "rewinding" && this.phase !== "caption" && this.phase !== "finished") {
      this.updateTraffic(dt);
      this.updateFollower(dt);
      if ((this.phase as Phase) === "crashed") return;
    }

    switch (this.phase) {
      case "waiting":
        if (car.speedKmh > 15 && !this.hold) this.timer -= dt;
        if (this.timer <= 0) {
          if (this.kind === "brake") {
            this.truck.place(CONFIG.road.laneX, car.group.position.z - c.carFront - c.spawnGap);
            this.brake(false);
            this.speed = Math.max(0, car.speed - c.closingSpeed);
            this.phase = "approaching";
          } else {
            this.slow.place(CONFIG.road.laneX, car.group.position.z - c.carFront - c.spawnGap);
            this.slowSpeed = CONFIG.overtake.slowSpeed;
            this.behindTime = 0;
            this.phase = "slowAhead";
          }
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
          this.brakedAt = "yes";
          this.brakedKmh = Math.round(car.speedKmh);
          this.brakedBeam = car.highBeam ? "high" : "low";
          this.hazardZ = car.group.position.z;
          this.hazardGap = this.gap;
          this.hazardVisibility = this.visibilityM;
          this.phase = "braking";
        }
        break;

      case "braking":
        this.speed = Math.max(0, this.speed - c.brakeDecel * dt);
        if (this.speed === 0 && car.speed < 0.3 && this.gap > 0) {
          const guessLine = this.log.finish(
            this.attempt,
            this.brakeEvent(true, this.gap),
            this.hazardZ - car.group.position.z,
          );
          this.screen.say(`You stopped with ${Math.max(this.gap, 0.1).toFixed(1)} m to spare.${guessLine ? `\n${guessLine}` : ""}`);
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
          this.kind = "overtake"; // next up: the slow truck
          this.phase = "waiting";
          return;
        }
        break;

      case "slowAhead":
        this.updateSlowTruck(dt, false);
        return;

      case "slowLeaving":
        this.updateSlowTruck(dt, true);
        return;

      case "finished":
        return;

      case "crashed":
        car.speed = 0;
        this.timer += dt; // seconds since the crash
        this.screen.tick(this.timer);
        return; // waits for the try again button


      case "replay":
        car.speed = 0;
        if (this.replay.update(dt)) {
          this.replay.stop();
          this.startRewind();
        }
        return;

      case "rewinding": {
        this.rewindT += dt;
        const p = Math.min(this.rewindT / this.rewindLen, 1);
        // Starts slow, runs fast, slows at the end, like a tape getting up to speed
        const eased = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
        const f = this.recorder.at(eased);
        car.group.position.z = f.carZ;
        car.group.position.x = f.carX;
        car.setYaw(f.carYaw);
        car.speed = f.carSpeed;
        this.truck.group.position.set(f.truckX, f.truckY, f.truckZ);
        this.truck.setBraking(f.truckBraking);
        this.vehicles().forEach((v, i) => {
          if (i > 0) v.position.set(f.others[i * 3], f.others[i * 3 + 1], f.others[i * 3 + 2]);
        });
        this.effect.update(p, this.recorder.duration, performance.now() / 1000);
        if (p >= 1) {
          this.effect.stop();
          const lines = REWIND.retryLines;
          this.screen.caption(this.cleanRun ? GUIDE.cleanFirstDrive : lines[Math.min(this.attempt - 1, lines.length - 1)]);
          this.cleanRun = false;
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

    // The brake truck moves, and you either hit it or you don't. Hitting needs you to be in its lane:
    // pulling out round it is possible, if the other lane is clear.
    const t = this.truck.group.position;
    t.z -= this.speed * dt;
    const length = CONFIG.overtake.length;
    if (this.hits(t.x, t.z - length, t.z, 1.25)) {
      this.crashWith(
        this.brakeTruckLine(),
        this.brakedBeam === "high" ? HAZARDS.tips.brakeTruckHighBeam : HAZARDS.tips.brakeTruckSpeed,
        this.brakedAt !== "",
      );
    } else if (this.gap < -(length + 2) && (this.phase === "approaching" || this.phase === "ahead" || this.phase === "braking")) {
      // You went round it and are past. It is behind you now
      this.truck.hide();
      this.brake(false);
      this.brakedAt = "";
      this.speed = 0;
      this.timer = this.random(c.nextWait);
      this.kind = "overtake";
      this.phase = "waiting";
    }
  }

  // The slow truck: ahead of you at its own slow speed. It never brakes. If you wait behind it long
  // enough it turns off the road. If you pull out and pass it, that works too, if the lane is clear.
  private updateSlowTruck(dt: number, leaving: boolean) {
    const O = CONFIG.overtake;
    const car = this.car;
    const s = this.slow.group.position;
    const gap = car.group.position.z - CONFIG.truck.carFront - s.z; // positive while you are behind it
    if (leaving) this.turnSlowTruck(dt, gap);
    else {
      // If you're slower than it, it waits out of sight ahead instead of driving away for good
      this.slowSpeed = gap > CONFIG.truck.spawnGap ? Math.min(O.slowSpeed, car.speed * 0.7) : O.slowSpeed;
      s.z -= this.slowSpeed * dt;
    }
    // Hitting it: only while it's still mostly straight in the lane
    if (Math.abs(this.slow.group.rotation.y) < 0.3 && this.hits(s.x, s.z - O.length, s.z, 1.25)) {
      const rear = Math.abs(car.group.position.x - s.x) < 0.8;
      this.crashWith(
        rear ? HAZARDS.crash.slowTruckRear : HAZARDS.crash.slowTruckSide,
        rear ? HAZARDS.tips.slowTruckRear : HAZARDS.tips.slowTruckSide,
      );
      return;
    }
    if (!leaving && gap > 0 && gap < O.behindWithin && Math.abs(car.group.position.x - s.x) < 2.2) this.behindTime += dt;
    if (!leaving && this.behindTime > O.turnOffAfter) this.beginTurn();

    // Past it (you overtook), or it has gone off down the side road
    if ((!leaving && gap < -(O.length + 3)) || (leaving && s.x <= O.turn.goneAtX)) {
      this.slow.hide();
      this.timer = this.random(CONFIG.truck.nextWait);
      this.kind = "brake";
      if (this.attempt >= DRIVES.endFromTry) {
        // The scene is over: no more cars, just a line on the screen
        for (const t of this.traffic) t.hide();
        this.follower.hide();
        this.screen.say(GUIDE.finished);
        this.phase = "finished";
      } else {
        // A clean first drive: rewind into the guided one
        this.cleanRun = true;
        this.startRewind();
      }
    }
  }

  // The slow truck turns off: a side road appears ahead on the left, and the truck signals, slows and
  // swings into it. Its cab follows the path; the back of it trails behind, like a real truck.
  private beginTurn() {
    const T = CONFIG.overtake.turn;
    const s = this.slow.group.position;
    this.turnStart.set(s.x, s.z - CONFIG.overtake.length); // the front of the cab
    this.turnRear.set(s.x, s.z);
    this.turnDistance = 0;
    this.turnTime = 0;
    this.turning = false;
    const sideZ = this.turnStart.y - T.approach - T.radius; // the side road's centre line
    this.sideRoad.place(sideZ);
    const S = CONFIG.sideRoad;
    const half = S.width / 2 + S.flare + 1;
    this.road?.setClearArea({ xMin: -200, xMax: -CONFIG.road.width / 2 - 0.5, zMin: sideZ - half, zMax: sideZ + half });
    this.phase = "slowLeaving";
  }

  private turnSlowTruck(dt: number, gap: number) {
    const T = CONFIG.overtake.turn;
    const arc = (T.radius * Math.PI) / 2;
    this.turnTime += dt;
    // Slow down on the way to the turn, go round slowly, then drive off down the side road
    if (!this.turning && gap > T.within && this.turnDistance >= T.approach - 2.5) {
      // Wait at the corner, indicator going, until you're close enough to see it turn
      this.slowSpeed = Math.max(0, this.slowSpeed - 2.5 * dt);
    } else if (this.turnDistance < T.approach) this.slowSpeed = Math.max(T.speed, this.slowSpeed - T.slowDecel * dt);
    else if (this.turnDistance > T.approach + arc) this.slowSpeed = Math.min(T.awaySpeed, this.slowSpeed + T.awayAccel * dt);
    else this.slowSpeed = T.speed;
    this.turnDistance += this.slowSpeed * dt;
    if (!this.turning && gap > T.within) this.turnDistance = Math.min(this.turnDistance, T.approach - 0.5);
    if (this.turnDistance >= T.approach) this.turning = true;

    // Where the front of the cab is on the path
    const d = this.turnDistance;
    const { x: x0, y: z0 } = this.turnStart;
    const zA = z0 - T.approach;
    const front = new THREE.Vector2();
    if (d < T.approach) front.set(x0, z0 - d);
    else if (d < T.approach + arc) {
      const a = (d - T.approach) / T.radius;
      front.set(x0 - T.radius + T.radius * Math.cos(a), zA - T.radius * Math.sin(a));
    } else front.set(x0 - T.radius - (d - T.approach - arc), zA - T.radius);

    // The back follows the front at the truck's length, so it cuts the corner a little
    const dir = front.clone().sub(this.turnRear).normalize();
    this.turnRear.copy(front).addScaledVector(dir, -CONFIG.overtake.length);
    const g = this.slow.group;
    g.position.x = this.turnRear.x;
    g.position.z = this.turnRear.y;
    g.rotation.y = Math.atan2(-dir.x, -dir.y);
    this.slow.setIndicator(Math.floor(this.turnTime * T.blinkHz * 2) % 2 === 0);
  }

  // Cars coming the other way in the right lane. They are always there, so pulling out is always a risk.
  private updateTraffic(dt: number) {
    const T = CONFIG.traffic;
    const car = this.car;
    this.trafficTimer -= dt;
    for (const t of this.traffic) {
      const p = t.group.position;
      if (t.hidden) {
        if (this.trafficTimer <= 0) {
          t.place(CONFIG.lane.rightX, car.group.position.z - T.spawnDistance, "towards");
          this.trafficTimer = this.trafficRandom(T.gap);
        }
        continue;
      }
      p.z += T.speed * dt;
      // If you are in its lane, it sounds its horn once when it is close
      const closing = car.group.position.z - CONFIG.truck.carFront - p.z; // metres between you, positive while it is ahead
      if (car.group.position.x > -0.5 && closing > 0 && closing < 55 && !this.horned.has(t)) {
        this.horned.add(t);
        horn(0.1, 0.6);
      }
      if (p.z > car.group.position.z) this.horned.delete(t);
      if (this.hits(p.x, p.z - T.length / 2, p.z + T.length / 2, 0.85)) {
        this.crashWith(HAZARDS.crash.oncoming, HAZARDS.tips.oncoming);
        return;
      }
      if (p.z > car.group.position.z + 40) t.hide();
    }
  }

  // A car that comes up behind you if you stop on the road for a while. If your hazard lights are on when
  // it gets close, it sees you and slows. If not, it doesn't see you in time.
  private updateFollower(dt: number) {
    const F = CONFIG.follower;
    const car = this.car;
    const f = this.follower;
    const p = f.group.position;
    const waiting = this.phase === "waiting" || this.phase === "approaching" || this.phase === "ahead" || this.phase === "slowAhead";

    if (f.hidden) {
      this.stillFor = waiting && car.speed < 0.5 ? this.stillFor + dt : 0;
      if (this.stillFor > F.after) {
        f.place(car.group.position.x, car.group.position.z + F.spawnDistance, "away");
        this.horned.delete(f);
        this.followerSpeed = F.speed;
        this.followerState = "coming";
        this.followerWait = 0;
      }
      return;
    }
    // You drove off, so it has nothing to do with you any more
    if (car.speed > 3 && this.followerState !== "passing") {
      f.hide();
      this.followerState = "none";
      this.stillFor = 0;
      return;
    }

    const gap = p.z - 1.9 - (car.group.position.z + F.carBack); // its nose to your rear bumper
    if (this.followerState === "coming" && gap < F.seeHazardsAt) {
      this.followerState = car.hazards ? "braking" : "blind";
    }
    if (this.followerState === "braking") {
      // Slow down smoothly to stop about 6 m behind you
      const cap = Math.sqrt(2 * F.brakeDecel * Math.max(gap - 6, 0));
      this.followerSpeed = Math.min(this.followerSpeed, cap);
      if (this.followerSpeed < 0.05 && gap < 12) {
        this.followerSpeed = 0;
        this.followerState = "waiting";
      }
    } else if (this.followerState === "waiting") {
      this.followerWait += dt;
      if (this.followerWait > F.waitAfterStop) this.followerState = "passing";
    } else if (this.followerState === "passing") {
      this.followerSpeed = Math.min(this.followerSpeed + 3 * dt, 9);
      p.x = Math.min(p.x + 1.5 * dt, CONFIG.lane.rightX);
    }
    p.z -= this.followerSpeed * dt;

    if (this.followerState === "blind" && gap < 30 && !this.horned.has(f)) {
      this.horned.add(f);
      horn(0.14, 0.9);
    }
    if (this.followerState === "blind" && this.hits(p.x, p.z - 1.9, p.z + 1.9, 0.85)) {
      this.crashWith(HAZARDS.crash.follower, HAZARDS.tips.follower);
      return;
    }
    if (this.followerState === "passing" && p.z < car.group.position.z - 30) {
      f.hide();
      this.followerState = "none";
      this.stillFor = 0;
    }
  }

  // Take everything out of the world and clear any message, for when the scene ends.
  dispose() {
    this.effect.stop();
    this.replay.stop();
    this.screen.clear();
    this.screen.say("");
    for (const v of this.vehicles()) v.removeFromParent();
  }

  // The black screen is gone and the tape is rolling: show the world running backwards.
  // What went wrong with the brake truck, in numbers: how fast you were, and how far that takes to stop
  // (1.5 s to react, then braking at the same rate the car brakes).
  private brakeTruckLine() {
    if (!this.brakedAt) return "";
    const stop = Math.round(RunLog.needed(this.brakedKmh));
    // In a crash: how far short the gap at the brake lights was of what this speed needs. If there
    // was room and the player just braked too late, it's 0: the sim can't tell how far in they went.
    const guessLine = this.log.finish(this.attempt, this.brakeEvent(false, Math.min(this.hazardGap - stop, 0)), stop);
    return HAZARDS.brakeTruck
      .replace("{kmh}", String(this.brakedKmh))
      .replace("{beam}", this.brakedBeam)
      .replace("{stop}", String(stop)) + (guessLine ? `\n${guessLine}` : "");
  }

  // The braking truck moment, for the run summary.
  private brakeEvent(stoppedInTime: boolean, marginM: number) {
    return {
      km: (this.startZ - this.hazardZ) / CONFIG.plan.metresPerKm,
      speedKmh: this.brakedKmh,
      visibilityM: Math.round(this.visibilityM),
      stoppedInTime,
      marginM,
    };
  }

  private startRewind() {
    this.slow.group.rotation.y = 0; // the rewind only plays positions back
    this.slow.setIndicator(false);
    this.rewindT = 0;
    this.rewindLen = rewindSeconds(this.recorder.duration);
    this.screen.reveal();
    this.effect.start();
    this.phase = "rewinding";
  }

  // Back to the start of the road for another try, with the same vehicles at the same moments.
  private reset() {
    this.attempt++;
    this.log.reset();
    this.truck.setCloth(this.attempt >= DRIVES.clothFromTry, DRIVES.cloth);
    this.recorder.clear();
    this.rng = seeded(this.seed);
    this.trafficRng = seeded(this.seed ^ 0x9e3779b9);
    this.truck.hide();
    this.slow.hide();
    this.sideRoad.hide();
    this.road?.setClearArea(null);
    for (const t of this.traffic) t.hide();
    this.follower.hide();
    this.horned.clear();
    this.followerState = "none";
    this.stillFor = 0;
    this.kind = "brake";
    this.brake(false);
    this.car.resetControls();
    this.car.group.position.z = this.startZ;
    this.car.speed = CONFIG.car.startSpeedKmh / 3.6;
    this.brakedAt = "";
    this.speed = 0;
    this.timer = this.random(CONFIG.truck.firstWait);
    this.trafficTimer = this.trafficRandom(CONFIG.traffic.gap);
    this.phase = "waiting";
  }
}
