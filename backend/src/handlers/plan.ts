// POST /plan. Reads and writes the forecast table only.
import type { PlanResponse } from "../../types.ts";
import { getCorridor } from "../../corridors.ts";
import { buildPlan } from "../../plan.ts";
import { realDeps, type GetDeps } from "../deps.ts";
import { loadForecast, visibilityAt } from "../forecast.ts";
import { readJsonObject, respond, type LambdaEvent } from "../http.ts";
import { validatePlanRequest } from "../validate.ts";

export function makeHandler(getDeps: GetDeps) {
  return (event: LambdaEvent) =>
    respond(event, "POST", async () => {
      const req = validatePlanRequest(readJsonObject(event));
      const corridor = getCorridor(req.corridor);
      if (!corridor) throw new Error("validated corridor vanished"); // can't happen

      const deps = await getDeps();
      const departMs = req.departISO ? Date.parse(req.departISO) : deps.nowMs();

      const { record, source } = await loadForecast(deps, corridor);
      const plan = record ? buildPlan(corridor, departMs, (i, eta) => visibilityAt(record, i, eta)) : null;

      if (plan && record) {
        const body: PlanResponse = {
          ...plan,
          source,
          forecastFetchedAtISO: new Date(record.fetchedAtS * 1000).toISOString(),
        };
        return { status: 200, body };
      }

      // No forecast, or it doesn't reach the departure time: made-up numbers, and we say so.
      const illustrative = buildPlan(corridor, departMs, (i) => corridor.illustrativeVisibilityM[i] ?? null);
      if (!illustrative) throw new Error("illustrative plan failed"); // can't happen
      const body: PlanResponse = { ...illustrative, source: "illustrative", forecastFetchedAtISO: null };
      return { status: 200, body };
    });
}

export const handler = makeHandler(realDeps);
