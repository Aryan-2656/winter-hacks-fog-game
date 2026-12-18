import { DELHI_KARNAL } from "../corridors.ts";
import type { RunSummary } from "../types.ts";
import type { Deps } from "../src/deps.ts";
import type { FetchFn } from "../src/forecast.ts";
import type { LambdaEvent } from "../src/http.ts";
import { MemoryStorage } from "../src/storage.ts";

export const NOW_MS = Date.parse("2026-12-19T12:00:00Z");

export function makeEvent(
  method: string,
  opts: { body?: unknown; rawBody?: string; origin?: string; base64?: boolean } = {},
): LambdaEvent {
  const raw = opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  return {
    version: "2.0",
    routeKey: `${method} /x`,
    rawPath: "/x",
    rawQueryString: "",
    headers: opts.origin ? { origin: opts.origin } : {},
    requestContext: { http: { method } },
    body: opts.base64 && raw !== undefined ? Buffer.from(raw).toString("base64") : raw,
    isBase64Encoded: opts.base64 ?? false,
  } as unknown as LambdaEvent;
}

export function validRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    v: 1,
    corridor: "delhi-karnal",
    drive: "first",
    guessStopM: 40,
    actualStopM: 62,
    brakeSpeedKmh: 62,
    visibilityM: 45,
    beam: { lowS: 80, highS: 12, fogS: 30 },
    phoneGlances: 2,
    speedSamplesKmh: [0, 20, 40, 62, 60],
    ...overrides,
  };
}

export const typedRun = (overrides: Record<string, unknown> = {}) => validRun(overrides) as unknown as RunSummary;

// A pretend Open-Meteo. One visibility per point, hourly for three days from midnight UTC on the 19th.
export const FAKE_VISIBILITY = [200, 150, 100, 60, 40, 300];

export interface FakeMeteo {
  fetch: FetchFn;
  calls: string[];
  failWith: { status?: number; throws?: boolean } | null;
}

export function fakeOpenMeteo(): FakeMeteo {
  const start = Date.parse("2026-12-19T00:00:00Z") / 1000;
  const times = Array.from({ length: 72 }, (_, i) => start + i * 3600);
  const fake: FakeMeteo = {
    calls: [],
    failWith: null,
    fetch: async (url) => {
      fake.calls.push(url);
      if (fake.failWith?.throws) throw new TypeError("network down");
      if (fake.failWith?.status) return { ok: false, status: fake.failWith.status, json: async () => ({}) };
      const body = DELHI_KARNAL.points.map((p, i) => ({
        latitude: p.lat,
        longitude: p.lon,
        hourly: { time: times, visibility: times.map(() => FAKE_VISIBILITY[i] as number) },
      }));
      return { ok: true, status: 200, json: async () => body };
    },
  };
  return fake;
}

export function makeDeps(overrides: Partial<Deps> = {}) {
  const storage = new MemoryStorage();
  const meteo = fakeOpenMeteo();
  let id = 0;
  const deps: Deps = {
    storage,
    fetch: meteo.fetch,
    nowMs: () => NOW_MS,
    newId: () => `run-${++id}`,
    ...overrides,
  };
  return { deps, storage, meteo, getDeps: async () => deps };
}

export function parse(res: { body?: string }): any {
  return JSON.parse(res.body ?? "null");
}
