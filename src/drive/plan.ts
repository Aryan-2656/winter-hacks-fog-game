import { CONFIG } from "./config";

// Stand-in for the plan contract until Ishaan's shared/types.ts lands.
// When it does, delete these types and import his instead. Field names follow the
// proposed contract, so the rest of the sim shouldn't need to change.
export type RoadType = "highway" | "town" | "village";

export interface PlanSegment {
  km: number; // where this stretch starts, km from the start of the trip
  etaISO: string; // when the driver reaches it
  visibilityM: number; // forecast visibility, metres
  safeSpeedKmh: number; // fastest speed that still stops inside visibilityM
  gapM: number; // stopping distance minus visibility. Above 0 = can't stop in time
  roadType: RoadType;
}

export interface Plan {
  corridor: string;
  segments: PlanSegment[]; // sorted by km
}

// Which stretch of the plan the car is on, after `metres` of driving in the sim.
// The sim compresses the trip (see CONFIG.plan.metresPerKm) and loops it once it runs out,
// since the road is endless.
export function segmentAt(plan: Plan, metres: number): PlanSegment {
  const segs = plan.segments;
  const last = segs[segs.length - 1];
  // Give the last stretch the same length as the one before it, so the loop is even.
  const tripKm = last.km + (segs.length > 1 ? last.km - segs[segs.length - 2].km : 1);
  const km = (metres / CONFIG.plan.metresPerKm) % tripKm;

  let current = segs[0];
  for (const s of segs) {
    if (s.km <= km) current = s;
    else break;
  }
  return current;
}
