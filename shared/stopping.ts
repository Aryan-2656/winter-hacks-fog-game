import type { Assumption, RoadCondition, VehicleClass } from "./types";

// Stopping distance = the distance you travel before you react + the distance you travel while braking.
// The method and numbers are from IRC 66-1976, "Recommended Practice for Sight Distance on Rural
// Highways" (Indian Roads Congress). Level road, no slope.
//
//   reaction distance  = 0.278 * V * t           (V in km/h, t in seconds, result in metres)
//   braking distance   = V^2 / (254 * f)         (f = friction between tyre and road)
//
// 0.278 and 254 are IRC's own rounded constants, kept so our numbers match its table.

// IRC 66 section 2.2.2: "a value of 2.5 seconds is considered reasonable for most situations".
export const IRC_REACTION_TIME_S = 2.5;

// IRC 66 Table 1: the design friction at each speed. Between two speeds we draw a straight line.
// Below the first or above the last, we use the nearest value (the table stops at 100 km/h).
const FRICTION_TABLE = [
  [20, 0.4],
  [25, 0.4],
  [30, 0.4],
  [40, 0.38],
  [50, 0.37],
  [60, 0.36],
  [65, 0.36],
  [80, 0.35],
  [100, 0.35],
] as const;

// Wet roads: the friction is cut by this share. Illustrative, NOT from IRC.
// IRC's own value is already a cautious design value for wet and dry, so this makes wet look harsher
// than the standard does. It is on the fidelity ledger as illustrative.
export const WET_FRICTION_CUT = 0.2;

// The fastest speed we will ever return, so a very clear day doesn't give an absurd answer.
export const MAX_SPEED_KMH = 200;

export interface StoppingOptions {
  reactionTimeS?: number; // default: IRC's 2.5 s
  condition?: RoadCondition; // default: "dry"
  // Not used in the sums yet: a truck or a two-wheeler brakes like a car here, because we have no
  // sourced numbers for them. It is here so the ledger says so, and so real numbers can drop in later.
  vehicle?: VehicleClass;
}

export interface StoppingBreakdown {
  reactionM: number; // travelled before the brakes go on
  brakingM: number; // travelled while braking
  totalM: number;
}

function checkSpeed(speedKmh: number) {
  if (!Number.isFinite(speedKmh) || speedKmh < 0) {
    throw new RangeError(`Speed must be 0 or more, got ${speedKmh}`);
  }
}

function checkReaction(reactionTimeS: number) {
  if (!Number.isFinite(reactionTimeS) || reactionTimeS < 0) {
    throw new RangeError(`Reaction time must be 0 or more, got ${reactionTimeS}`);
  }
}

// The friction between tyre and road at this speed.
export function frictionCoefficient(speedKmh: number, condition: RoadCondition = "dry"): number {
  checkSpeed(speedKmh);
  const first = FRICTION_TABLE[0];
  const last = FRICTION_TABLE[FRICTION_TABLE.length - 1];
  let f: number = last[1];
  if (speedKmh <= first[0]) {
    f = first[1];
  } else if (speedKmh < last[0]) {
    for (let i = 1; i < FRICTION_TABLE.length; i++) {
      const [v1, f1] = FRICTION_TABLE[i];
      if (speedKmh <= v1) {
        const [v0, f0] = FRICTION_TABLE[i - 1];
        f = f0 + ((f1 - f0) * (speedKmh - v0)) / (v1 - v0);
        break;
      }
    }
  }
  return condition === "wet" ? f * (1 - WET_FRICTION_CUT) : f;
}

// How far it takes to stop from this speed, split into its two parts.
export function stoppingBreakdown(speedKmh: number, opts: StoppingOptions = {}): StoppingBreakdown {
  const { reactionTimeS = IRC_REACTION_TIME_S, condition = "dry" } = opts;
  checkSpeed(speedKmh);
  checkReaction(reactionTimeS);
  const reactionM = 0.278 * speedKmh * reactionTimeS;
  const brakingM = speedKmh === 0 ? 0 : (speedKmh * speedKmh) / (254 * frictionCoefficient(speedKmh, condition));
  return { reactionM, brakingM, totalM: reactionM + brakingM };
}

// How far it takes to stop from this speed, in metres.
export function stoppingDistanceM(speedKmh: number, opts: StoppingOptions = {}): number {
  return stoppingBreakdown(speedKmh, opts).totalM;
}

// The opposite question: the fastest you can go and still stop inside the distance you can see.
// Stopping distance only ever grows with speed, so we narrow in on the answer by halving.
export function maxSafeSpeedKmh(visibilityM: number, opts: StoppingOptions = {}): number {
  if (!(visibilityM > 0)) return 0; // also catches NaN
  if (stoppingDistanceM(MAX_SPEED_KMH, opts) <= visibilityM) return MAX_SPEED_KMH;
  let lo = 0;
  let hi = MAX_SPEED_KMH;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (stoppingDistanceM(mid, opts) <= visibilityM) lo = mid;
    else hi = mid;
  }
  return lo;
}

// How much further than you can see it takes to stop. Above 0 means you can't stop in time.
export function gapM(speedKmh: number, visibilityM: number, opts: StoppingOptions = {}): number {
  return stoppingDistanceM(speedKmh, opts) - visibilityM;
}

// What these sums assume, and how far to trust each part. For the fidelity ledger.
export function assumptions(opts: StoppingOptions = {}): Assumption[] {
  const { reactionTimeS = IRC_REACTION_TIME_S, condition = "dry", vehicle = "car" } = opts;
  const list: Assumption[] = [
    {
      id: "method",
      text: "Stopping distance is reaction distance plus braking distance, on a level road (IRC 66-1976).",
      provenance: "standard",
    },
    {
      id: "friction",
      text: "Tyre grip comes from the IRC 66 design table. It is a cautious value meant to cover wet and dry roads, and the table stops at 100 km/h.",
      provenance: "standard",
    },
    reactionTimeS === IRC_REACTION_TIME_S
      ? {
          id: "reaction",
          text: `Reaction time is ${IRC_REACTION_TIME_S} s, the figure IRC 66 uses for most situations.`,
          provenance: "standard",
        }
      : {
          id: "reaction",
          text: `Reaction time is ${reactionTimeS} s, supplied by the player instead of IRC's ${IRC_REACTION_TIME_S} s.`,
          provenance: "player",
        },
  ];
  if (condition === "wet") {
    list.push({
      id: "wet",
      text: `A wet road cuts tyre grip by ${WET_FRICTION_CUT * 100}%. This is our own simplification, not from IRC.`,
      provenance: "illustrative",
    });
  }
  if (vehicle !== "car") {
    list.push({
      id: "vehicle",
      text: `A ${vehicle === "truck" ? "truck" : "two-wheeler"} is assumed to brake like a car. We have no sourced braking figures for it, so real stopping distances will differ.`,
      provenance: "illustrative",
    });
  }
  return list;
}
