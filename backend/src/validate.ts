// Hand-written validation. Every check rejects with a plain message saying what to fix.
import type { PlanRequest, RunSummary } from "../types.ts";
import { getCorridor } from "../corridors.ts";
import { badRequest } from "./http.ts";

export const LIMITS = {
  stopM: { min: 1, max: 500 },
  speedKmh: { min: 0, max: 200 },
  visibilityM: { min: 1, max: 50000 },
  phoneGlances: { min: 0, max: 100 },
  speedSamples: 600,
  beamS: { min: 0, max: 86400 }, // a day of seconds. Nobody drives that long, it's just a sanity cap
} as const;

type Obj = Record<string, unknown>;

function noExtraKeys(obj: Obj, allowed: readonly string[], where: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw badRequest(`${where}: unknown field "${key.slice(0, 40)}".`);
  }
}

function isNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function numberIn(v: unknown, name: string, min: number, max: number, whole = false): number {
  if (!isNumber(v) || v < min || v > max || (whole && !Number.isInteger(v))) {
    throw badRequest(`${name} must be ${whole ? "a whole number" : "a number"} from ${min} to ${max}.`);
  }
  return v;
}

function plainObject(v: unknown, name: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw badRequest(`${name} must be an object.`);
  return v as Obj;
}

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export function validatePlanRequest(input: Obj): PlanRequest {
  noExtraKeys(input, ["corridor", "departISO"], "plan");
  const corridor = knownCorridor(input["corridor"]);
  const out: PlanRequest = { corridor };
  if (input["departISO"] !== undefined) {
    const d = input["departISO"];
    if (typeof d !== "string" || d.length > 40 || !ISO_WITH_ZONE.test(d) || Number.isNaN(Date.parse(d))) {
      throw badRequest("departISO must be an ISO 8601 time with a zone, like 2026-12-19T23:10:00+05:30.");
    }
    out.departISO = d;
  }
  return out;
}

export function knownCorridor(v: unknown): string {
  if (typeof v !== "string" || !getCorridor(v)) throw badRequest("Unknown corridor.");
  return v;
}

const RUN_KEYS = [
  "v",
  "corridor",
  "drive",
  "guessStopM",
  "actualStopM",
  "brakeSpeedKmh",
  "visibilityM",
  "beam",
  "phoneGlances",
  "speedSamplesKmh",
] as const;

export function validateRunSummary(input: Obj): RunSummary {
  noExtraKeys(input, RUN_KEYS, "run");
  for (const key of RUN_KEYS) {
    if (!Object.hasOwn(input, key)) throw badRequest(`run: "${key}" is missing.`);
  }

  if (input["v"] !== 1) throw badRequest("v must be 1.");
  const corridor = knownCorridor(input["corridor"]);
  const drive = input["drive"];
  if (drive !== "first" && drive !== "second") throw badRequest('drive must be "first" or "second".');

  const beamIn = plainObject(input["beam"], "beam");
  noExtraKeys(beamIn, ["lowS", "highS", "fogS"], "beam");
  const { min: bMin, max: bMax } = LIMITS.beamS;
  const beam = {
    lowS: numberIn(beamIn["lowS"], "beam.lowS", bMin, bMax),
    highS: numberIn(beamIn["highS"], "beam.highS", bMin, bMax),
    fogS: numberIn(beamIn["fogS"], "beam.fogS", bMin, bMax),
  };

  const samples = input["speedSamplesKmh"];
  if (!Array.isArray(samples)) throw badRequest("speedSamplesKmh must be a list of numbers.");
  if (samples.length > LIMITS.speedSamples) {
    throw badRequest(`speedSamplesKmh can have at most ${LIMITS.speedSamples} values.`);
  }
  const { min: sMin, max: sMax } = LIMITS.speedKmh;
  const speedSamplesKmh = samples.map((s, i) => numberIn(s, `speedSamplesKmh[${i}]`, sMin, sMax));

  return {
    v: 1,
    corridor,
    drive,
    guessStopM: numberIn(input["guessStopM"], "guessStopM", LIMITS.stopM.min, LIMITS.stopM.max),
    actualStopM: numberIn(input["actualStopM"], "actualStopM", LIMITS.stopM.min, LIMITS.stopM.max),
    brakeSpeedKmh: numberIn(input["brakeSpeedKmh"], "brakeSpeedKmh", sMin, sMax),
    visibilityM: numberIn(input["visibilityM"], "visibilityM", LIMITS.visibilityM.min, LIMITS.visibilityM.max),
    beam,
    phoneGlances: numberIn(input["phoneGlances"], "phoneGlances", LIMITS.phoneGlances.min, LIMITS.phoneGlances.max, true),
    speedSamplesKmh,
  };
}
