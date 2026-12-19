// The DynamoDB version of Storage. Three tables, each with one plain string key:
//   forecast  key "corridor"  (TTL attribute "expiresAtS")
//   runs      key "runId"     (TTL attribute "expiresAtS")
//   counters  key "pk"        (one row, pk = "global")
// Each Lambda only gets IAM permission for the tables it uses (see template.yaml).
import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { RunSummary } from "../types.ts";
import {
  FORECAST_TTL_S,
  RUN_TTL_S,
  type CounterDelta,
  type Counters,
  type ForecastRecord,
  type Storage,
} from "./storage.ts";

// The bit of DynamoDBDocumentClient we use. Tests pass a fake with the same shape.
export interface DocSender {
  send(command: GetCommand | PutCommand | UpdateCommand): Promise<unknown>;
}

export interface TableNames {
  forecast?: string;
  runs?: string;
  counters?: string;
}

const COUNTER_ROW = "global";

function table(name: string | undefined, what: string): string {
  if (!name) throw new Error(`The ${what} table name is not set for this function.`);
  return name;
}

export class DynamoStorage implements Storage {
  private doc: DocSender;
  private tables: TableNames;

  constructor(doc: DocSender, tables: TableNames) {
    this.doc = doc;
    this.tables = tables;
  }

  async getForecast(corridor: string): Promise<ForecastRecord | null> {
    const out = (await this.doc.send(
      new GetCommand({ TableName: table(this.tables.forecast, "forecast"), Key: { corridor } }),
    )) as { Item?: Record<string, unknown> };
    const item = out.Item;
    if (!item || !Array.isArray(item["points"]) || typeof item["fetchedAtS"] !== "number") return null;
    return {
      corridor,
      fetchedAtS: item["fetchedAtS"],
      points: item["points"] as ForecastRecord["points"],
    };
  }

  async putForecast(record: ForecastRecord): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: table(this.tables.forecast, "forecast"),
        Item: { ...record, expiresAtS: record.fetchedAtS + FORECAST_TTL_S },
      }),
    );
  }

  async putRun(runId: string, run: RunSummary, nowS: number): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: table(this.tables.runs, "runs"),
        Item: { runId, ...run, createdAtS: nowS, expiresAtS: nowS + RUN_TTL_S },
        // Never overwrite an existing run, even on a (very unlikely) id clash.
        ConditionExpression: "attribute_not_exists(#id)",
        ExpressionAttributeNames: { "#id": "runId" },
      }),
    );
  }

  // One UpdateItem with ADD. DynamoDB does the adding on its side, so two runs at the same time
  // can't read the same old total and both write back old + 1.
  async addToCounters(d: CounterDelta): Promise<void> {
    await this.doc.send(
      new UpdateCommand({
        TableName: table(this.tables.counters, "counters"),
        Key: { pk: COUNTER_ROW },
        UpdateExpression:
          "ADD #runs :runs, #firstRuns :firstRuns, #secondRuns :secondRuns, " +
          "#tooShort :tooShort, #errSumFirstM :errSumFirstM, #errSumSecondM :errSumSecondM",
        ExpressionAttributeNames: {
          "#runs": "runs",
          "#firstRuns": "firstRuns",
          "#secondRuns": "secondRuns",
          "#tooShort": "tooShort",
          "#errSumFirstM": "errSumFirstM",
          "#errSumSecondM": "errSumSecondM",
        },
        ExpressionAttributeValues: {
          ":runs": d.runs,
          ":firstRuns": d.firstRuns,
          ":secondRuns": d.secondRuns,
          ":tooShort": d.tooShort,
          ":errSumFirstM": d.errSumFirstM,
          ":errSumSecondM": d.errSumSecondM,
        },
      }),
    );
  }

  async getCounters(): Promise<Counters | null> {
    const out = (await this.doc.send(
      new GetCommand({ TableName: table(this.tables.counters, "counters"), Key: { pk: COUNTER_ROW } }),
    )) as { Item?: Record<string, unknown> };
    const item = out.Item;
    if (!item) return null;
    const n = (key: string): number => (typeof item[key] === "number" ? (item[key] as number) : 0);
    return {
      runs: n("runs"),
      firstRuns: n("firstRuns"),
      secondRuns: n("secondRuns"),
      tooShort: n("tooShort"),
      errSumFirstM: n("errSumFirstM"),
      errSumSecondM: n("errSumSecondM"),
    };
  }
}
