import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamoStorage, type DocSender } from "../src/dynamo.ts";
import { FORECAST_TTL_S, RUN_TTL_S } from "../src/storage.ts";
import { typedRun } from "./helpers.ts";

// A fake DocumentClient: records each command and answers with a canned reply.
function fakeDoc(reply: unknown = {}) {
  const sent: { name: string; input: any }[] = [];
  const doc: DocSender = {
    send: async (command) => {
      sent.push({ name: command.constructor.name, input: (command as unknown as { input: unknown }).input });
      return reply;
    },
  };
  return { doc, sent };
}

const TABLES = { forecast: "forecast-t", runs: "runs-t", counters: "counters-t" };

test("counters are updated with one UpdateItem that uses ADD, never read-then-write", async () => {
  const { doc, sent } = fakeDoc();
  const storage = new DynamoStorage(doc, TABLES);
  await storage.addToCounters({ runs: 1, firstRuns: 1, secondRuns: 0, tooShort: 1, errSumFirstM: 22, errSumSecondM: 0 });

  assert.equal(sent.length, 1, "exactly one call");
  const call = sent[0];
  assert.equal(call?.name, "UpdateCommand");
  assert.equal(call?.input.TableName, "counters-t");
  assert.match(call?.input.UpdateExpression, /^ADD /);
  assert.doesNotMatch(call?.input.UpdateExpression, /\bSET\b/);
  assert.equal(call?.input.ExpressionAttributeValues[":runs"], 1);
  assert.equal(call?.input.ExpressionAttributeValues[":errSumFirstM"], 22);
  assert.equal(call?.input.ConditionExpression, undefined);
});

test("every counter in the ADD maps to a name and a value", async () => {
  const { doc, sent } = fakeDoc();
  await new DynamoStorage(doc, TABLES).addToCounters({ runs: 1, firstRuns: 0, secondRuns: 1, tooShort: 0, errSumFirstM: 0, errSumSecondM: 3 });
  const input = sent[0]?.input;
  const aliases = Object.keys(input.ExpressionAttributeNames);
  for (const alias of aliases) assert.ok(input.UpdateExpression.includes(alias), alias);
  assert.equal(aliases.length, Object.keys(input.ExpressionAttributeValues).length);
});

test("a forecast is stored with an expiry 3 hours after it was fetched", async () => {
  const { doc, sent } = fakeDoc();
  const record = { corridor: "delhi-karnal", fetchedAtS: 1_000_000, points: [{ times: [1], visibilityM: [100] }] };
  await new DynamoStorage(doc, TABLES).putForecast(record);
  assert.equal(sent[0]?.name, "PutCommand");
  assert.equal(sent[0]?.input.TableName, "forecast-t");
  assert.equal(sent[0]?.input.Item.expiresAtS, 1_000_000 + FORECAST_TTL_S);
  assert.equal(sent[0]?.input.Item.corridor, "delhi-karnal");
});

test("a run is stored with an expiry 30 days out, and never overwrites another run", async () => {
  const { doc, sent } = fakeDoc();
  await new DynamoStorage(doc, TABLES).putRun("abc", typedRun(), 2_000_000);
  const input = sent[0]?.input;
  assert.equal(input.TableName, "runs-t");
  assert.equal(input.Item.runId, "abc");
  assert.equal(input.Item.expiresAtS, 2_000_000 + RUN_TTL_S);
  assert.match(input.ConditionExpression, /attribute_not_exists/);
  // The stored row holds the summary and a random id and times. Nothing about who played.
  assert.deepEqual(
    Object.keys(input.Item).sort(),
    [...Object.keys(typedRun()), "runId", "createdAtS", "expiresAtS"].sort(),
  );
});

test("getForecast and getCounters read what was stored, and handle an empty table", async () => {
  const empty = new DynamoStorage(fakeDoc({}).doc, TABLES);
  assert.equal(await empty.getForecast("delhi-karnal"), null);
  assert.equal(await empty.getCounters(), null);

  const forecast = new DynamoStorage(
    fakeDoc({ Item: { corridor: "delhi-karnal", fetchedAtS: 5, points: [], expiresAtS: 9 } }).doc,
    TABLES,
  );
  assert.deepEqual(await forecast.getForecast("delhi-karnal"), { corridor: "delhi-karnal", fetchedAtS: 5, points: [] });

  const counters = new DynamoStorage(fakeDoc({ Item: { pk: "global", runs: 3, tooShort: 2 } }).doc, TABLES);
  assert.deepEqual(await counters.getCounters(), {
    runs: 3,
    firstRuns: 0,
    secondRuns: 0,
    tooShort: 2,
    errSumFirstM: 0,
    errSumSecondM: 0,
  });
});

test("a function that wasn't given a table can't use it", async () => {
  const storage = new DynamoStorage(fakeDoc().doc, { forecast: "only-this" });
  await assert.rejects(() => storage.addToCounters({ runs: 1, firstRuns: 1, secondRuns: 0, tooShort: 0, errSumFirstM: 0, errSumSecondM: 0 }), /counters table/);
  await assert.rejects(() => storage.putRun("x", typedRun(), 1), /runs table/);
});
