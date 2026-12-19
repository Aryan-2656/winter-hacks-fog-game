import { maxSafeSpeedKmh } from "../../shared/stopping";
import { TIPS } from "../story/tips";
import { hideHint, showHint, tickHint } from "../ui/hint";
import type { Car } from "./car";
import { CONFIG } from "./config";
import type { Encounter } from "./encounter";
import { reactionForStopping } from "./runLog";

// Tips just before something happens, saying what to do and which key to press, so the player
// learns as they go instead of only after a crash. Words in src/story/tips.ts, timing below.
export class Coach {
  private shown = new Set<string>(); // once-a-drive tips already shown this drive
  private lastAt = new Map<string, number>(); // when each repeating tip last showed (seconds)
  private t = 0;
  private drive = 0;
  private stillFor = 0;
  private tooFastFor = 0;
  private busyUntil = 0; // a tip is being read until then; only urgent ones cut in

  constructor(
    private car: Car,
    private encounter: Encounter,
  ) {}

  update(dt: number, visibilityM: number) {
    tickHint();
    if (dt === 0) return;
    this.t += dt;
    const e = this.encounter;
    if (e.attempt !== this.drive) {
      // A new drive: the once-a-drive tips can show again
      this.drive = e.attempt;
      this.shown.clear();
      this.lastAt.clear();
    }
    if (!TIPS.enabled || (e.attempt > 1 && !TIPS.onSecondDrive) || !e.driving) {
      hideHint();
      return;
    }
    const C = CONFIG.coach;
    const car = this.car;
    const kmh = car.speedKmh;
    const inOtherLane = car.laneX !== CONFIG.road.laneX;

    // Urgent first: these stay up for as long as they apply
    if (e.truckBrakingAhead && e.truckGap < C.brakeWithin && kmh > 3) return showHint(TIPS.brakeNow, 0.4);
    if (inOtherLane && e.oncomingGap < C.oncomingWithin) return showHint(TIPS.oncomingNow, 0.4);
    // Stopped on the road with no hazards: a car will come up behind, so this one cuts in too
    this.stillFor = kmh < 1 ? this.stillFor + dt : 0;
    if (this.stillFor > C.stoppedAfter && !car.hazards) return showHint(TIPS.stopped, 0.4);

    if (this.t < this.busyUntil) return;

    // Then once a drive, as each thing first comes up
    if (e.truckGap < C.truckSeenWithin && this.once("truckAhead")) return;
    if (e.slowGap < C.slowSeenWithin && this.once("slowTruck")) return;
    if (inOtherLane && e.slowGap < Infinity && this.once("overtaking")) return;

    // Then the repeating ones
    if (car.highBeam && kmh > 5 && this.every("highBeam", TIPS.highBeam)) return;
    if (car.mist.level > C.mistAbove && !car.demister && this.every("mist", TIPS.mist)) return;
    const safe = Math.floor(maxSafeSpeedKmh(visibilityM, { reactionTimeS: reactionForStopping() }));
    this.tooFastFor = kmh > safe + C.tooFastBy ? this.tooFastFor + dt : 0;
    if (this.tooFastFor > C.tooFastAfter && this.every("tooFast", TIPS.tooFast.replace("{safe}", String(safe)))) return;
    if (!car.fogLamps && !car.highBeam && this.t > C.fogLampsAfter && this.once("fogLamps")) return;
  }

  // Show a once-a-drive tip if it hasn't shown yet. True if it showed.
  private once(key: "truckAhead" | "slowTruck" | "overtaking" | "fogLamps") {
    if (this.shown.has(key)) return false;
    this.shown.add(key);
    showHint(TIPS[key], TIPS.showFor);
    this.busyUntil = this.t + TIPS.minShow;
    return true;
  }

  // Show a repeating tip unless it showed in the last TIPS.repeatAfter seconds. True if it showed.
  private every(key: string, text: string) {
    const last = this.lastAt.get(key);
    if (last !== undefined && this.t - last < TIPS.repeatAfter) return false;
    this.lastAt.set(key, this.t);
    showHint(text, TIPS.showFor);
    this.busyUntil = this.t + TIPS.minShow;
    return true;
  }

  dispose() {
    hideHint();
  }
}
