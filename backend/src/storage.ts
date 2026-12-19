import type { RunSummary } from "../types.ts";

export const FORECAST_TTL_S = 3 * 3600; // a cached forecast is fresh for 3 hours
export const RUN_TTL_S = 30 * 24 * 3600; // run summaries are deleted after 30 days

// Hourly visibility for one town. times are unix seconds, visibilityM lines up with them.
export interface ForecastPoint {
  times: number[];
  visibilityM: (number | null)[];
}

export interface ForecastRecord {
  corridor: string;
  fetchedAtS: number;
  points: ForecastPoint[]; // same order as the corridor's points
}

// Running totals, one row for the whole game. All of them only ever go up.
export interface Counters {
  runs: number;
  firstRuns: number;
  secondRuns: number;
  tooShort: number; // runs where the guess was shorter than the real stopping distance
  errSumFirstM: number; // sum of |guess - actual| over first drives
  errSumSecondM: number;
}

export type CounterDelta = Counters;

export interface Storage {
  getForecast(corridor: string): Promise<ForecastRecord | null>;
  putForecast(record: ForecastRecord): Promise<void>;
  putRun(runId: string, run: RunSummary, nowS: number): Promise<void>;
  // Adds the delta to the totals in one step. Two runs at once can't lose a count.
  addToCounters(delta: CounterDelta): Promise<void>;
  getCounters(): Promise<Counters | null>;
}

export function emptyCounters(): Counters {
  return { runs: 0, firstRuns: 0, secondRuns: 0, tooShort: 0, errSumFirstM: 0, errSumSecondM: 0 };
}

export interface StoredRun {
  runId: string;
  run: RunSummary;
  expiresAtS: number;
}

// For tests. Does what the DynamoDB version does, minus the network.
export class MemoryStorage implements Storage {
  forecasts = new Map<string, ForecastRecord>();
  runs: StoredRun[] = [];
  counters: Counters | null = null;

  async getForecast(corridor: string): Promise<ForecastRecord | null> {
    return this.forecasts.get(corridor) ?? null;
  }

  async putForecast(record: ForecastRecord): Promise<void> {
    this.forecasts.set(record.corridor, record);
  }

  async putRun(runId: string, run: RunSummary, nowS: number): Promise<void> {
    this.runs.push({ runId, run, expiresAtS: nowS + RUN_TTL_S });
  }

  async addToCounters(delta: CounterDelta): Promise<void> {
    const c = (this.counters ??= emptyCounters());
    c.runs += delta.runs;
    c.firstRuns += delta.firstRuns;
    c.secondRuns += delta.secondRuns;
    c.tooShort += delta.tooShort;
    c.errSumFirstM += delta.errSumFirstM;
    c.errSumSecondM += delta.errSumSecondM;
  }

  async getCounters(): Promise<Counters | null> {
    return this.counters ? { ...this.counters } : null;
  }
}
