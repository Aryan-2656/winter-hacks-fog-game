import type { Plan } from "./plan";

// A made-up Delhi to Karnal night trip, for building the sim before the real planner exists.
// Visibility thins out towards Panipat, then lifts a little.
//
// safeSpeedKmh: fastest speed where reaction distance (1.5 s) plus braking (7 m/s²)
// fits inside the visibility. gapM: that stopping distance at 80 km/h (69 m) minus visibility.
export const MOCK_PLAN: Plan = {
  corridor: "delhi-karnal",
  segments: [
    { km: 0, etaISO: "2026-12-19T23:10:00+05:30", visibilityM: 120, safeSpeedKmh: 114, gapM: -51, roadType: "town" },
    { km: 8, etaISO: "2026-12-19T23:22:00+05:30", visibilityM: 60, safeSpeedKmh: 73, gapM: 9, roadType: "highway" },
    { km: 16, etaISO: "2026-12-19T23:33:00+05:30", visibilityM: 35, safeSpeedKmh: 50, gapM: 34, roadType: "highway" },
    { km: 24, etaISO: "2026-12-19T23:45:00+05:30", visibilityM: 20, safeSpeedKmh: 33, gapM: 49, roadType: "village" },
    { km: 32, etaISO: "2026-12-20T00:02:00+05:30", visibilityM: 45, safeSpeedKmh: 60, gapM: 24, roadType: "highway" },
    { km: 40, etaISO: "2026-12-20T00:12:00+05:30", visibilityM: 80, safeSpeedKmh: 88, gapM: -11, roadType: "highway" },
  ],
};
