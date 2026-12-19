// TEMPORARY. Same logic as src/drive/mockPlan.ts, so the sim and the API agree until
// Ishaan's shared/stopping.ts and shared/plan.ts exist. Then delete this file and call his.
//
//   stopping distance = reaction distance + braking distance
//   reaction: 1.5 s at the current speed
//   braking:  7 m/s² (a dry-ish road, ABS, a decent car)
//   gapM:     stopping distance at 80 km/h minus the visibility. Above 0 = can't stop in time.
//             80 km/h is the planned cruising speed. DUTIES.md still has this as an open point.
import type { Plan, PlanSegment } from "./types.ts";
import type { CorridorDef } from "./corridors.ts";

export const REACTION_S = 1.5;
export const BRAKE_MS2 = 7;
export const GAP_SPEED_KMH = 80;
// No road in the plan allows more than this, so a clear-day "safe speed" is capped.
export const MAX_SAFE_SPEED_KMH = 120;
// Used for the ETAs: the driver goes at the safe speed, but not slower than 20 or faster than 80.
const MIN_TRAVEL_KMH = 20;
const MAX_TRAVEL_KMH = 80;

const KMH_TO_MS = 1 / 3.6;

export function stoppingDistanceM(speedKmh: number): number {
  const v = speedKmh * KMH_TO_MS;
  return v * REACTION_S + (v * v) / (2 * BRAKE_MS2);
}

// Inverse of stoppingDistanceM: the fastest speed whose stopping distance fits inside the visibility.
export function safeSpeedKmh(visibilityM: number): number {
  const root = Math.sqrt(REACTION_S * REACTION_S + (2 * visibilityM) / BRAKE_MS2);
  const v = BRAKE_MS2 * (root - REACTION_S); // m/s
  // Round down: a "safe" speed should never be a hair too fast. This matches the numbers in mockPlan.ts.
  return Math.min(MAX_SAFE_SPEED_KMH, Math.floor(v * 3.6));
}

export function gapM(visibilityM: number): number {
  return Math.round(stoppingDistanceM(GAP_SPEED_KMH) - visibilityM);
}

// "2026-12-19T23:10:00+05:30": Indian time, like the mock plan.
export function toIstISO(ms: number): string {
  const ist = new Date(ms + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 19) + "+05:30";
}

// visibilityAt(pointIndex, etaMs) gives the forecast visibility in metres, or null if it has none.
// Returns null if any stretch has no number, so the caller can fall back for the whole plan.
export function buildPlan(
  corridor: CorridorDef,
  departMs: number,
  visibilityAt: (pointIndex: number, etaMs: number) => number | null,
): Plan | null {
  const segments: PlanSegment[] = [];
  let etaMs = departMs;

  for (let i = 0; i < corridor.points.length; i++) {
    const p = corridor.points[i];
    if (!p) continue;
    const vis = visibilityAt(i, etaMs);
    if (vis === null) return null;
    const visibilityM = Math.max(1, Math.round(vis));
    const safe = safeSpeedKmh(visibilityM);
    segments.push({
      km: p.km,
      etaISO: toIstISO(etaMs),
      visibilityM,
      safeSpeedKmh: safe,
      gapM: gapM(visibilityM),
      roadType: p.roadType,
    });

    const next = corridor.points[i + 1];
    const lengthKm = (next ? next.km : corridor.lengthKm) - p.km;
    const travelKmh = Math.min(MAX_TRAVEL_KMH, Math.max(MIN_TRAVEL_KMH, safe));
    etaMs += (lengthKm / travelKmh) * 3600 * 1000;
  }

  return { corridor: corridor.id, segments };
}
