// What the game uses when the API can't be reached: one baked Delhi to Karnal plan and the corridor list.
// The visibility numbers are ILLUSTRATIVE (made up, same shape as src/drive/mockPlan.ts), not a forecast.
// Marked source: "snapshot" so nothing downstream can mistake it for real weather.
import type { Corridor, DebriefResponse, PlanResponse, StatsResponse } from "../../backend/types.ts";

export const SNAPSHOT_CORRIDORS: Corridor[] = [
  {
    id: "delhi-karnal",
    name: "Delhi to Karnal (NH44)",
    lengthKm: 125,
    points: [
      { name: "Delhi (Azadpur)", km: 0, lat: 28.707, lon: 77.17, roadType: "town" },
      { name: "Sonipat", km: 44, lat: 28.994, lon: 77.019, roadType: "town" },
      { name: "Gannaur", km: 56, lat: 29.133, lon: 77.013, roadType: "highway" },
      { name: "Samalkha", km: 75, lat: 29.238, lon: 77.016, roadType: "village" },
      { name: "Panipat", km: 90, lat: 29.39, lon: 76.97, roadType: "highway" },
      { name: "Karnal", km: 110, lat: 29.686, lon: 76.99, roadType: "highway" },
    ],
  },
];

export const SNAPSHOT_PLAN: PlanResponse = {
  corridor: "delhi-karnal",
  source: "snapshot",
  forecastFetchedAtISO: null,
  segments: [
    { km: 0, etaISO: "2026-12-19T23:10:00+05:30", visibilityM: 120, safeSpeedKmh: 114, gapM: -51, roadType: "town" },
    { km: 44, etaISO: "2026-12-19T23:43:00+05:30", visibilityM: 60, safeSpeedKmh: 73, gapM: 9, roadType: "town" },
    { km: 56, etaISO: "2026-12-19T23:52:51+05:30", visibilityM: 35, safeSpeedKmh: 50, gapM: 34, roadType: "highway" },
    { km: 75, etaISO: "2026-12-20T00:15:39+05:30", visibilityM: 20, safeSpeedKmh: 33, gapM: 49, roadType: "village" },
    { km: 90, etaISO: "2026-12-20T00:42:56+05:30", visibilityM: 45, safeSpeedKmh: 60, gapM: 24, roadType: "highway" },
    { km: 110, etaISO: "2026-12-20T01:02:56+05:30", visibilityM: 80, safeSpeedKmh: 88, gapM: -11, roadType: "highway" },
  ],
};

export const SNAPSHOT_STATS: StatsResponse = { stats: null };

export const SNAPSHOT_DEBRIEF: DebriefResponse = {
  source: "snapshot",
  lines: ["The debrief needs a connection. Your guess and the real stopping distance are shown above."],
};
