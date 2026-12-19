// Runs every 3 hours (EventBridge). Fetches the forecast for each corridor and caches it.
// Writes the forecast table only. If Open-Meteo is down, the old copy stays and plans use it as stale.
import { CORRIDORS } from "../../corridors.ts";
import { realDeps, type GetDeps } from "../deps.ts";
import { fetchForecast } from "../forecast.ts";

export interface RefreshResult {
  refreshed: string[];
  failed: string[];
}

export function makeHandler(getDeps: GetDeps) {
  return async (): Promise<RefreshResult> => {
    const deps = await getDeps();
    const result: RefreshResult = { refreshed: [], failed: [] };
    for (const corridor of Object.values(CORRIDORS)) {
      try {
        const record = await fetchForecast(corridor, deps.fetch, Math.floor(deps.nowMs() / 1000));
        await deps.storage.putForecast(record);
        result.refreshed.push(corridor.id);
      } catch (err) {
        console.error(`refresh failed for ${corridor.id}:`, err instanceof Error ? err.message : String(err));
        result.failed.push(corridor.id);
      }
    }
    return result;
  };
}

export const handler = makeHandler(realDeps);
