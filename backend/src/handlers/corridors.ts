// GET /corridors. The list of routes we know. Touches no tables.
import { corridorList } from "../../corridors.ts";
import { respond, type LambdaEvent } from "../http.ts";

export async function handler(event: LambdaEvent) {
  return respond(event, "GET", async () => ({ status: 200, body: { corridors: corridorList() } }));
}
