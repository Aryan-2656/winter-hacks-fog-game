// POST /debrief. Template text built from the run summary. Touches no tables, calls no AI.
import type { DebriefResponse } from "../../types.ts";
import { buildDebrief } from "../debrief.ts";
import { readJsonObject, respond, type LambdaEvent } from "../http.ts";
import { validateRunSummary } from "../validate.ts";

export async function handler(event: LambdaEvent) {
  return respond(event, "POST", async () => {
    const run = validateRunSummary(readJsonObject(event));
    const body: DebriefResponse = { source: "template", lines: buildDebrief(run) };
    return { status: 200, body };
  });
}
