// Typed client for the backend API. The game must keep working if the API is down, slow or not set up,
// so every call times out after 4 s, retries once, and then answers from the baked snapshot.
//
// The API address comes from VITE_API_URL at build time. If it isn't set, nothing is fetched at all.
import type {
  Corridor,
  DebriefResponse,
  PlanRequest,
  PlanResponse,
  RunStored,
  RunSummary,
  StatsResponse,
} from "../../backend/types.ts";
import {
  SNAPSHOT_CORRIDORS,
  SNAPSHOT_DEBRIEF,
  SNAPSHOT_PLAN,
  SNAPSHOT_STATS,
} from "./snapshot.ts";

export const API_TIMEOUT_MS = 4000;
export const API_RETRIES = 1; // one retry, so two tries in all

// `offline` is true when the data came from the snapshot instead of the API. `reason` says why.
export interface ApiResult<T> {
  data: T;
  offline: boolean;
  reason?: string;
}

export interface ClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  retries?: number;
  fetch?: typeof fetch;
}

export interface ApiClient {
  getCorridors(): Promise<ApiResult<{ corridors: Corridor[] }>>;
  postPlan(req: PlanRequest): Promise<ApiResult<PlanResponse>>;
  postRun(run: RunSummary): Promise<ApiResult<RunStored | { ok: false }>>;
  postDebrief(run: RunSummary): Promise<ApiResult<DebriefResponse>>;
  getStats(): Promise<ApiResult<StatsResponse>>;
}

// Vite swaps import.meta.env.VITE_API_URL for the real value when it builds. In plain Node
// (the tests) import.meta.env doesn't exist, so reading it throws and we treat it as unset.
function envApiUrl(): string {
  try {
    return import.meta.env.VITE_API_URL ?? "";
  } catch {
    return "";
  }
}

class RetryableError extends Error {}

export function createApiClient(options: ClientOptions = {}): ApiClient {
  const baseUrl = (options.baseUrl ?? envApiUrl()).replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? API_TIMEOUT_MS;
  const retries = options.retries ?? API_RETRIES;
  const doFetch = options.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  async function attempt<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await doFetch(baseUrl + path, {
        method,
        signal: controller.signal,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status >= 500) throw new RetryableError(`server answered ${res.status}`);
      if (!res.ok) throw new Error(`server answered ${res.status}`); // our request is wrong, a retry won't help
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof RetryableError) throw err;
      if (controller.signal.aborted) throw new RetryableError(`no answer in ${timeoutMs} ms`);
      // A network failure (fetch throws a TypeError) is worth one more try; a 4xx isn't.
      if (err instanceof TypeError) throw new RetryableError(err.message);
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function call<T>(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    snapshot: T,
  ): Promise<ApiResult<T>> {
    if (!baseUrl) return { data: snapshot, offline: true, reason: "VITE_API_URL is not set" };
    let lastError = "unknown error";
    for (let i = 0; i <= retries; i++) {
      try {
        return { data: await attempt<T>(method, path, body), offline: false };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (!(err instanceof RetryableError)) break;
      }
    }
    return { data: snapshot, offline: true, reason: lastError };
  }

  return {
    getCorridors: () => call("GET", "/corridors", undefined, { corridors: SNAPSHOT_CORRIDORS }),
    postPlan: (req) => call("POST", "/plan", req, SNAPSHOT_PLAN),
    postRun: (run) => call<RunStored | { ok: false }>("POST", "/run", run, { ok: false }),
    postDebrief: (run) => call("POST", "/debrief", run, SNAPSHOT_DEBRIEF),
    getStats: () => call("GET", "/stats", undefined, SNAPSHOT_STATS),
  };
}

// The client the game uses: reads VITE_API_URL.
export const api = createApiClient();
