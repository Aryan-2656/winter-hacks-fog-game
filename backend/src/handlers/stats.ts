// GET /stats. Reads the counters table only.
import type { StatsResponse } from "../../types.ts";
import { realDeps, type GetDeps } from "../deps.ts";
import { respond, type LambdaEvent } from "../http.ts";
import { toStats } from "../stats.ts";

export function makeHandler(getDeps: GetDeps) {
  return (event: LambdaEvent) =>
    respond(event, "GET", async () => {
      const deps = await getDeps();
      const body: StatsResponse = { stats: toStats(await deps.storage.getCounters()) };
      return { status: 200, body };
    });
}

export const handler = makeHandler(realDeps);
