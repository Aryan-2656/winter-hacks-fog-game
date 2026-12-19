import assert from "node:assert/strict";
import { test } from "node:test";
import { api, createApiClient } from "../../src/api/index.ts";
import { SNAPSHOT_PLAN } from "../../src/api/snapshot.ts";
import { typedRun } from "./helpers.ts";

type FakeFetch = typeof fetch;

const reply = (status: number, body: unknown): Response =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

// A fetch that answers from a script, one entry per call, and counts the calls.
function scripted(...steps: (Response | Error | "hang")[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn: FakeFetch = (url, init) => {
    calls.push({ url: String(url), init });
    const step = steps[Math.min(calls.length - 1, steps.length - 1)];
    if (step === "hang") {
      // Never answers, but gives up when the client aborts, like a real fetch.
      return new Promise((_, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }
    return step instanceof Error ? Promise.reject(step) : Promise.resolve(step as Response);
  };
  return { fn, calls };
}

const BASE = "https://api.example.test";
const PLAN = { ...SNAPSHOT_PLAN, source: "open-meteo" as const };

test("with no API address it never touches the network and uses the snapshot", async () => {
  const { fn, calls } = scripted(reply(200, PLAN));
  const client = createApiClient({ baseUrl: "", fetch: fn });
  const res = await client.postPlan({ corridor: "delhi-karnal" });
  assert.equal(calls.length, 0);
  assert.equal(res.offline, true);
  assert.equal(res.data.source, "snapshot");
  assert.deepEqual(res.data, SNAPSHOT_PLAN);
});

test("the default client (no VITE_API_URL in Node) is offline too", async () => {
  const res = await api.getStats();
  assert.equal(res.offline, true);
  assert.deepEqual(res.data, { stats: null });
});

test("a good answer comes through, with no fallback", async () => {
  const { fn, calls } = scripted(reply(200, PLAN));
  const client = createApiClient({ baseUrl: BASE + "/", fetch: fn });
  const res = await client.postPlan({ corridor: "delhi-karnal", departISO: "2026-12-19T23:10:00+05:30" });
  assert.equal(res.offline, false);
  assert.equal(res.data.source, "open-meteo");
  assert.equal(calls[0]?.url, `${BASE}/plan`);
  assert.equal(calls[0]?.init?.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)), { corridor: "delhi-karnal", departISO: "2026-12-19T23:10:00+05:30" });
  assert.deepEqual(calls[0]?.init?.headers, { "Content-Type": "application/json" });
});

test("GET calls send no body", async () => {
  const { fn, calls } = scripted(reply(200, { stats: null }));
  await createApiClient({ baseUrl: BASE, fetch: fn }).getStats();
  assert.equal(calls[0]?.url, `${BASE}/stats`);
  assert.equal(calls[0]?.init?.method, "GET");
  assert.equal(calls[0]?.init?.body, undefined);
});

test("a server error is retried once, and the retry can succeed", async () => {
  const { fn, calls } = scripted(reply(503, {}), reply(200, PLAN));
  const res = await createApiClient({ baseUrl: BASE, fetch: fn }).postPlan({ corridor: "delhi-karnal" });
  assert.equal(calls.length, 2);
  assert.equal(res.offline, false);
  assert.equal(res.data.source, "open-meteo");
});

test("two server errors in a row: exactly two tries, then the snapshot", async () => {
  const { fn, calls } = scripted(reply(500, {}));
  const res = await createApiClient({ baseUrl: BASE, fetch: fn }).postPlan({ corridor: "delhi-karnal" });
  assert.equal(calls.length, 2);
  assert.equal(res.offline, true);
  assert.deepEqual(res.data, SNAPSHOT_PLAN);
  assert.match(res.reason ?? "", /500/);
});

test("a network failure is retried once, then falls back", async () => {
  const { fn, calls } = scripted(new TypeError("Failed to fetch"));
  const res = await createApiClient({ baseUrl: BASE, fetch: fn }).getCorridors();
  assert.equal(calls.length, 2);
  assert.equal(res.offline, true);
  assert.equal(res.data.corridors[0]?.id, "delhi-karnal");
});

test("a call that never answers times out, is retried once, then falls back", async () => {
  const { fn, calls } = scripted("hang");
  const started = Date.now();
  const res = await createApiClient({ baseUrl: BASE, fetch: fn, timeoutMs: 30 }).postPlan({ corridor: "delhi-karnal" });
  assert.equal(calls.length, 2);
  assert.equal(res.offline, true);
  assert.match(res.reason ?? "", /no answer/);
  assert.ok(Date.now() - started >= 55, "waited the timeout twice");
});

test("the default timeout is 4 seconds", async () => {
  const { API_TIMEOUT_MS, API_RETRIES } = await import("../../src/api/client.ts");
  assert.equal(API_TIMEOUT_MS, 4000);
  assert.equal(API_RETRIES, 1);
});

test("a 400 is not retried (the request is wrong, not the server) but still falls back", async () => {
  const { fn, calls } = scripted(reply(400, { error: "bad_request", message: "no" }));
  const res = await createApiClient({ baseUrl: BASE, fetch: fn }).postDebrief(typedRun());
  assert.equal(calls.length, 1);
  assert.equal(res.offline, true);
  assert.equal(res.data.source, "snapshot");
});

test("an answer that isn't JSON falls back", async () => {
  const bad = { ok: true, status: 200, json: async () => JSON.parse("{oops") } as Response;
  const res = await createApiClient({ baseUrl: BASE, fetch: scripted(bad).fn }).getStats();
  assert.equal(res.offline, true);
});

test("a run that can't be sent says it wasn't stored", async () => {
  const { fn } = scripted(new TypeError("offline"));
  const res = await createApiClient({ baseUrl: BASE, fetch: fn }).postRun(typedRun());
  assert.equal(res.offline, true);
  assert.deepEqual(res.data, { ok: false });
});

test("the baked snapshot is a real plan: illustrative, sorted, with the gap and safe speed filled in", () => {
  assert.equal(SNAPSHOT_PLAN.source, "snapshot");
  assert.equal(SNAPSHOT_PLAN.forecastFetchedAtISO, null);
  const kms = SNAPSHOT_PLAN.segments.map((s) => s.km);
  assert.deepEqual([...kms].sort((a, b) => a - b), kms);
  for (const s of SNAPSHOT_PLAN.segments) {
    assert.ok(s.visibilityM > 0 && s.safeSpeedKmh > 0);
    assert.equal(s.gapM, 69 - s.visibilityM); // stopping distance at 80 km/h is 69 m
  }
});
