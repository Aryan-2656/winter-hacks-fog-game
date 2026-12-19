import { maxSafeSpeedKmh } from "../../shared/stopping";
import { GUIDE } from "../story/guide";
import { hideHint, showHint, tickHint } from "../ui/hint";
import type { Car } from "./car";
import { CONFIG } from "./config";
import type { Encounter } from "./encounter";
import type { FogRenderer } from "./fog";
import { reactionForStopping } from "./runLog";

// The guided drive: after the first rewind, the same road, one task at a time. The car starts too
// fast, on high beam, with the windscreen misting. Each task waits until it's done, and the trucks
// wait until the player is ready for them. Words in src/story/guide.ts, numbers in CONFIG.guide.
type StageId = keyof typeof GUIDE.stages;
const ORDER: StageId[] = [
  "slow", "lowBeam", "fogLamps", "demist", "steady", "distance", "brake", "hazards", "pullAway", "patch", "slowTruck",
];

export class Guide {
  private active = false;
  private forAttempt = 0; // the drive the opening was set up for
  private stage = -1; // index into ORDER, -1 during the intro
  private wait = 0; // seconds before the next thing shows
  private held = 0; // seconds a "hold it for a while" condition has held
  private patchT = 0; // seconds into the fog patch
  private done = false;
  private ticked = new Set<number>(); // finished tasks, by index into ORDER
  private listHidden = false;
  private showing = false; // the current task's instruction is on screen
  private list = document.createElement("div");

  constructor(
    private car: Car,
    private encounter: Encounter,
    private fog: FogRenderer,
  ) {
    this.list.style.cssText =
      "position: fixed; left: 18px; top: 16px; pointer-events: none; font-family: monospace; font-size: 13px;" +
      "line-height: 1.7; color: #cfd3d6; text-shadow: 0 0 4px #000; white-space: pre; display: none;";
    document.body.insertBefore(this.list, document.getElementById("start"));
  }

  // Every task done: the ending can start
  get complete() {
    return this.done;
  }

  // Take the task list off the screen (the ending)
  hideList() {
    this.listHidden = true;
    this.list.style.display = "none";
  }

  // Low-beam visibility for the fog, or null to leave it to the trip plan.
  get visibility(): number | null {
    if (!this.active) return null;
    const G = CONFIG.guide;
    if (this.id === "patch" && !this.done) return this.patchT < G.patchClearSeconds ? G.patchClear : G.patchWall;
    return G.visibility;
  }

  private get id(): StageId | null {
    return this.stage >= 0 && this.stage < ORDER.length ? ORDER[this.stage] : null;
  }

  // The fastest speed that stops inside the low-beam visibility, with the player's own reaction time
  private safeKmh(lowBeamMetres: number) {
    return Math.floor(maxSafeSpeedKmh(lowBeamMetres, { reactionTimeS: reactionForStopping() }));
  }

  update(dt: number) {
    tickHint();
    const e = this.encounter;
    const car = this.car;
    const G = CONFIG.guide;

    // A new guided drive starts when the rewind hands over the road
    if (e.attempt >= GUIDE.guidedFromTry && e.attempt !== this.forAttempt && e.driving) this.begin();
    if (!this.active) return;
    e.hold = this.id !== "distance" && this.id !== "slowTruck";
    // The drive ends when the slow truck turns off: tick the last task
    if (this.id === "slowTruck" && e.state === "finished" && !this.done) this.finishNow();
    if (!e.driving) {
      hideHint();
      return;
    }
    if (dt === 0) return;
    this.render();
    if (this.done) return;

    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
      return;
    }
    const id = this.id;
    if (!id) return;

    const kmh = car.speedKmh;
    const safe = this.safeKmh(G.visibility);
    const inOtherLane = car.laneX !== CONFIG.road.laneX;
    let finished = false;
    let urgent: string | null = null;

    switch (id) {
      case "slow":
        this.held = kmh <= safe + G.marginKmh ? this.held + dt : 0;
        finished = this.held > G.slowHold;
        break;
      case "lowBeam":
        finished = !car.highBeam;
        break;
      case "fogLamps":
        finished = car.fogLamps;
        break;
      case "demist":
        finished = car.demister && car.mist.level < G.mistClear;
        break;
      case "steady":
        this.held = kmh <= safe + G.marginKmh && kmh >= G.steadyMinKmh && !inOtherLane ? this.held + dt : 0;
        finished = this.held > G.steadySeconds;
        break;
      case "distance":
        // The task only shows once the tail lights are actually in sight: later on high beam
        if (!this.showing && e.truckGap > this.fog.visibility) return hideHint();
        if (e.truckBrakingAhead) {
          // No pause: the brake task has to show at once
          this.ticked.add(this.stage);
          this.next();
          return;
        }
        break;
      case "brake":
        finished = e.state === "stopped";
        break;
      case "hazards":
        if (kmh > 3) {
          // Only while stopped. If the player drove on once the road cleared, move on without a tick
          if (e.state === "waiting") this.next();
          return hideHint();
        }
        finished = car.hazards;
        break;
      case "pullAway":
        if (e.state === "stopped" || e.state === "leaving") return hideHint(); // the truck is still there
        finished = kmh > G.pullAwayKmh && !car.hazards;
        break;
      case "patch": {
        this.patchT += dt;
        const wall = this.patchT >= G.patchClearSeconds;
        if (wall && kmh > this.safeKmh(G.patchWall) + G.marginKmh) urgent = GUIDE.tooFastWall;
        finished = this.patchT > G.patchClearSeconds + G.patchWallSeconds && !urgent;
        break;
      }
      case "slowTruck":
        if (!this.showing && e.slowGap > this.fog.visibility && e.state !== "slowLeaving") return hideHint();
        if (inOtherLane) urgent = GUIDE.backInLane;
        finished = e.state === "finished";
        break;
    }
    if (finished) return this.finishNow();
    this.showing = true;
    showHint(urgent ?? this.text(id), 0.5);
  }

  private begin() {
    const G = CONFIG.guide;
    this.active = true;
    this.forAttempt = this.encounter.attempt;
    this.stage = -1;
    this.done = false;
    this.ticked.clear();
    this.wait = G.introSeconds;
    // The opening: too fast, on high beam, windscreen misting, and no traffic yet
    this.car.speed = G.startKmh / 3.6;
    this.car.cruise = true;
    this.car.setHighBeam(true);
    this.car.mist.level = G.startMist;
    showHint(GUIDE.intro, G.introSeconds);
  }

  private finishNow() {
    this.held = 0;
    if (this.stage === ORDER.length - 1) {
      this.ticked.add(this.stage);
      this.done = true;
      this.stage = ORDER.length;
      hideHint();
      this.render();
      return;
    }
    this.ticked.add(this.stage); // ticked in the list now, the next one shows after the pause
    this.wait = CONFIG.guide.gapSeconds;
    hideHint();
    this.render();
  }

  // Move on to the next task. Ones the player has already done (low beam before being asked) tick at once.
  private next() {
    this.showing = false;
    this.stage++;
    this.held = 0;
    this.patchT = 0;
    const car = this.car;
    const already: Partial<Record<StageId, boolean>> = {
      lowBeam: !car.highBeam,
      fogLamps: car.fogLamps,
      demist: car.demister && car.mist.level < CONFIG.guide.mistClear,
    };
    const id = this.id;
    if (id && already[id]) {
      this.ticked.add(this.stage);
      this.next();
    }
  }

  private text(id: StageId) {
    const G = CONFIG.guide;
    const metres = id === "patch" && this.patchT >= G.patchClearSeconds ? G.patchWall : G.visibility;
    const stage = id === "patch" && this.patchT >= G.patchClearSeconds ? GUIDE.stages.patchWall : GUIDE.stages[id];
    return stage.text.replace("{safe}", String(this.safeKmh(metres)));
  }

  // The task list, top left: finished tasks ticked, the current one, nothing of what's coming
  private render() {
    const lines = [GUIDE.listTitle];
    ORDER.forEach((id, i) => {
      if (this.ticked.has(i)) lines.push(`${GUIDE.doneMark} ${GUIDE.stages[id].label}`);
      else if (i === this.stage && this.showing) lines.push(`> ${GUIDE.stages[id].label}`);
    });
    this.list.textContent = lines.join("\n");
    this.list.style.display = this.active && !this.listHidden ? "block" : "none";
  }

  dispose() {
    hideHint();
    this.list.remove();
  }
}
