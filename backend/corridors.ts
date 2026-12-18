// TEMPORARY. Ishaan owns the real corridors (data/corridors/ in DUTIES.md).
// This is one route, Delhi to Karnal along NH44, with APPROXIMATE coordinates, only good enough
// to ask Open-Meteo for the weather near each town. Not for navigation, and the km numbers are rough.
//
// illustrativeVisibilityM is what the plan uses when there is no forecast at all. Made-up numbers
// with the same shape as src/drive/mockPlan.ts: thin towards Panipat, then lifting a little.
import type { Corridor, RoadType } from "./types.ts";

export interface CorridorDef extends Corridor {
  illustrativeVisibilityM: number[]; // one per point
}

function pt(name: string, km: number, lat: number, lon: number, roadType: RoadType) {
  return { name, km, lat, lon, roadType };
}

export const DELHI_KARNAL: CorridorDef = {
  id: "delhi-karnal",
  name: "Delhi to Karnal (NH44)",
  lengthKm: 125,
  points: [
    pt("Delhi (Azadpur)", 0, 28.707, 77.17, "town"),
    pt("Sonipat", 44, 28.994, 77.019, "town"),
    pt("Gannaur", 56, 29.133, 77.013, "highway"),
    pt("Samalkha", 75, 29.238, 77.016, "village"),
    pt("Panipat", 90, 29.39, 76.97, "highway"),
    pt("Karnal", 110, 29.686, 76.99, "highway"),
  ],
  illustrativeVisibilityM: [120, 60, 35, 20, 45, 80],
};

export const CORRIDORS: Record<string, CorridorDef> = {
  [DELHI_KARNAL.id]: DELHI_KARNAL,
};

export function getCorridor(id: string): CorridorDef | undefined {
  return Object.hasOwn(CORRIDORS, id) ? CORRIDORS[id] : undefined;
}

export function corridorList(): Corridor[] {
  return Object.values(CORRIDORS).map(({ illustrativeVisibilityM: _unused, ...c }) => c);
}
