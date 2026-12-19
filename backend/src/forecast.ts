// Open-Meteo: hourly visibility in metres for each point of a corridor, in one call.
// Weather data by Open-Meteo.com, CC BY 4.0 (https://open-meteo.com). See CREDITS.md.
import type { PlanSource } from "../types.ts";
import type { CorridorDef } from "../corridors.ts";
import { FORECAST_TTL_S, type ForecastPoint, type ForecastRecord, type Storage } from "./storage.ts";

export const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
export const FETCH_TIMEOUT_MS = 4000;
const MAX_OFFSET_S = 3600; // the hourly value we use must be within an hour of the ETA

export type FetchFn = (url: string, init?: { signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

export function forecastUrl(corridor: CorridorDef): string {
  const lat = corridor.points.map((p) => p.lat).join(",");
  const lon = corridor.points.map((p) => p.lon).join(",");
  return `${OPEN_METEO_URL}?latitude=${lat}&longitude=${lon}&hourly=visibility&timeformat=unixtime&forecast_days=3`;
}

function asPoint(raw: unknown): ForecastPoint {
  const hourly = (raw as { hourly?: { time?: unknown; visibility?: unknown } } | null)?.hourly;
  const time = hourly?.time;
  const vis = hourly?.visibility;
  if (!Array.isArray(time) || !Array.isArray(vis) || time.length !== vis.length || time.length === 0) {
    throw new Error("Open-Meteo answered in a shape we don't know.");
  }
  if (!time.every((t) => typeof t === "number" && Number.isFinite(t))) {
    throw new Error("Open-Meteo times are not numbers.");
  }
  return {
    times: time as number[],
    visibilityM: vis.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null)),
  };
}

// One request for every point. Throws if it fails, times out or comes back wrong.
export async function fetchForecast(corridor: CorridorDef, fetchFn: FetchFn, nowS: number): Promise<ForecastRecord> {
  const res = await fetchFn(forecastUrl(corridor), { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}.`);
  const body = await res.json();
  // One location comes back as an object, several as a list.
  const list = Array.isArray(body) ? body : [body];
  if (list.length !== corridor.points.length) throw new Error("Open-Meteo returned the wrong number of places.");
  return { corridor: corridor.id, fetchedAtS: nowS, points: list.map(asPoint) };
}

// The visibility near the given time at one point, or null if the forecast doesn't reach that far.
export function visibilityAt(record: ForecastRecord, pointIndex: number, etaMs: number): number | null {
  const point = record.points[pointIndex];
  if (!point) return null;
  const etaS = etaMs / 1000;
  let best: number | null = null;
  let bestOffset = Infinity;
  for (let i = 0; i < point.times.length; i++) {
    const v = point.visibilityM[i];
    const t = point.times[i];
    if (v === null || v === undefined || t === undefined) continue;
    const offset = Math.abs(t - etaS);
    if (offset < bestOffset) {
      bestOffset = offset;
      best = v;
    }
  }
  return bestOffset <= MAX_OFFSET_S ? best : null;
}

export interface ForecastDeps {
  storage: Storage;
  fetch: FetchFn;
  nowMs: () => number;
}

export interface LoadedForecast {
  record: ForecastRecord | null; // null = nothing at all, use illustrative numbers
  source: Exclude<PlanSource, "snapshot">;
}

// Fresh copy if we have one. Otherwise fetch and cache. If the fetch fails, the old copy, marked stale.
// If there never was a copy, nothing, and the caller says so with source "illustrative".
export async function loadForecast(deps: ForecastDeps, corridor: CorridorDef): Promise<LoadedForecast> {
  const nowS = Math.floor(deps.nowMs() / 1000);
  let cached: ForecastRecord | null = null;
  try {
    cached = await deps.storage.getForecast(corridor.id);
  } catch (err) {
    console.error("forecast cache read failed:", err instanceof Error ? err.message : String(err));
  }
  if (cached && nowS - cached.fetchedAtS < FORECAST_TTL_S) return { record: cached, source: "open-meteo" };

  try {
    const fresh = await fetchForecast(corridor, deps.fetch, nowS);
    try {
      await deps.storage.putForecast(fresh);
    } catch (err) {
      // We still have the data, so use it for this request.
      console.error("forecast cache write failed:", err instanceof Error ? err.message : String(err));
    }
    return { record: fresh, source: "open-meteo" };
  } catch (err) {
    console.error("forecast fetch failed:", err instanceof Error ? err.message : String(err));
    if (cached) return { record: cached, source: "open-meteo-stale" };
    return { record: null, source: "illustrative" };
  }
}
