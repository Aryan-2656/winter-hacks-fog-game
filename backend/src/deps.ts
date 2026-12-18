import { randomUUID } from "node:crypto";
import type { FetchFn } from "./forecast.ts";
import type { Storage } from "./storage.ts";

// Everything a handler needs from the outside world. Tests pass fakes for all of it.
export interface Deps {
  storage: Storage;
  fetch: FetchFn;
  nowMs: () => number;
  newId: () => string;
}

let cached: Promise<Deps> | undefined;

// The real thing: DynamoDB (table names come from the function's environment), the real fetch, the real clock.
// Loaded on first use, so importing a handler in a test never touches the AWS SDK.
export function realDeps(): Promise<Deps> {
  cached ??= (async () => {
    const [{ DynamoDBClient }, { DynamoDBDocumentClient }, { DynamoStorage }] = await Promise.all([
      import("@aws-sdk/client-dynamodb"),
      import("@aws-sdk/lib-dynamodb"),
      import("./dynamo.ts"),
    ]);
    const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
    const storage = new DynamoStorage(doc, {
      forecast: process.env["FORECAST_TABLE"],
      runs: process.env["RUNS_TABLE"],
      counters: process.env["COUNTERS_TABLE"],
    });
    return { storage, fetch: (url, init) => fetch(url, init), nowMs: () => Date.now(), newId: randomUUID };
  })();
  return cached;
}

export type GetDeps = () => Promise<Deps>;
