import { describe, expect, it } from "vitest";
import {
  IRC_REACTION_TIME_S,
  MAX_SPEED_KMH,
  WET_FRICTION_CUT,
  assumptions,
  frictionCoefficient,
  gapM,
  maxSafeSpeedKmh,
  stoppingBreakdown,
  stoppingDistanceM,
} from "./stopping";

// What these tests take for granted:
//  - The method and the friction table are IRC 66-1976 (Indian Roads Congress), level road.
//  - Reaction time defaults to IRC's 2.5 s.
//  - Wet roads cut friction by WET_FRICTION_CUT. That share is our own, not from IRC.
//  - A truck and a two-wheeler brake like a car, because we have no sourced figures for them.

describe("stopping distance against IRC 66 Table 1", () => {
  // [speed km/h, "calculated" safe stopping sight distance in metres, as printed in the table]
  const printed = [
    [20, 18],
    [25, 24],
    [30, 30],
    [40, 45],
    [50, 62],
    [60, 81],
    [65, 91],
    [100, 182],
  ];

  it.each(printed)("at %i km/h it is about %i m", (speed, expected) => {
    // The table rounds each of its two parts to whole metres, so allow a metre.
    expect(Math.abs(stoppingDistanceM(speed) - expected)).toBeLessThan(1);
  });

  it("at 80 km/h the formula gives about 128 m, not the 118 m printed in the table", () => {
    // The 80 km/h row of Table 1 prints parts of 56 m and 72 m, which add up to 128, but it lists the
    // total as 118 (rounded to 120). Every other row adds up, so we treat 118 as a misprint in the
    // standard and follow its formula.
    const { reactionM, brakingM, totalM } = stoppingBreakdown(80);
    expect(reactionM).toBeCloseTo(55.6, 1);
    expect(brakingM).toBeCloseTo(72, 0);
    expect(totalM).toBeCloseTo(127.6, 1);
  });
});

describe("stopping distance", () => {
  it("is 0 when you are not moving", () => {
    expect(stoppingDistanceM(0)).toBe(0);
  });

  it("only ever grows as you go faster", () => {
    let last = -1;
    for (let v = 0; v <= 150; v += 1) {
      const d = stoppingDistanceM(v);
      expect(d).toBeGreaterThan(last);
      last = d;
    }
  });

  it("is longer with a slower reaction", () => {
    const quick = stoppingDistanceM(60, { reactionTimeS: 1.5 });
    const slow = stoppingDistanceM(60, { reactionTimeS: 3 });
    // Only the reaction part changes: 1.5 s more at 60 km/h is 0.278 * 60 * 1.5 m
    expect(slow - quick).toBeCloseTo(0.278 * 60 * 1.5, 6);
  });

  it("is longer on a wet road, and only the braking part changes", () => {
    const dry = stoppingBreakdown(60);
    const wet = stoppingBreakdown(60, { condition: "wet" });
    expect(wet.reactionM).toBe(dry.reactionM);
    expect(wet.brakingM).toBeCloseTo(dry.brakingM / (1 - WET_FRICTION_CUT), 6);
  });

  it("is the same for every vehicle for now", () => {
    const car = stoppingDistanceM(60, { vehicle: "car" });
    expect(stoppingDistanceM(60, { vehicle: "truck" })).toBe(car);
    expect(stoppingDistanceM(60, { vehicle: "twoWheeler" })).toBe(car);
  });

  it("refuses a speed or reaction time that makes no sense", () => {
    expect(() => stoppingDistanceM(-1)).toThrow(RangeError);
    expect(() => stoppingDistanceM(Number.NaN)).toThrow(RangeError);
    expect(() => stoppingDistanceM(60, { reactionTimeS: -1 })).toThrow(RangeError);
  });
});

describe("friction", () => {
  it("matches the table at its own speeds", () => {
    expect(frictionCoefficient(20)).toBe(0.4);
    expect(frictionCoefficient(40)).toBe(0.38);
    expect(frictionCoefficient(60)).toBe(0.36);
    expect(frictionCoefficient(100)).toBe(0.35);
  });

  it("draws a straight line between two table speeds", () => {
    // 70 km/h is a third of the way from 65 (0.36) to 80 (0.35)
    expect(frictionCoefficient(70)).toBeCloseTo(0.36 - 0.01 / 3, 6);
  });

  it("uses the nearest value outside the table", () => {
    expect(frictionCoefficient(5)).toBe(0.4);
    expect(frictionCoefficient(130)).toBe(0.35);
  });
});

describe("fastest safe speed", () => {
  it("is 0 when you can see nothing", () => {
    expect(maxSafeSpeedKmh(0)).toBe(0);
    expect(maxSafeSpeedKmh(-5)).toBe(0);
    expect(maxSafeSpeedKmh(Number.NaN)).toBe(0);
  });

  it("is the opposite of stopping distance", () => {
    for (const v of [10, 25, 40, 60, 80, 100, 120]) {
      expect(maxSafeSpeedKmh(stoppingDistanceM(v))).toBeCloseTo(v, 3);
    }
  });

  it("stops inside the distance you can see, for every case", () => {
    for (const visibility of [20, 35, 60, 120, 300]) {
      for (const condition of ["dry", "wet"] as const) {
        const opts = { condition, reactionTimeS: 2 };
        const v = maxSafeSpeedKmh(visibility, opts);
        expect(stoppingDistanceM(v, opts)).toBeLessThanOrEqual(visibility + 1e-6);
        // and a hair faster would not
        expect(stoppingDistanceM(v + 0.5, opts)).toBeGreaterThan(visibility);
      }
    }
  });

  it("is slower on a wet road and with a slower reaction", () => {
    expect(maxSafeSpeedKmh(60, { condition: "wet" })).toBeLessThan(maxSafeSpeedKmh(60));
    expect(maxSafeSpeedKmh(60, { reactionTimeS: 3 })).toBeLessThan(maxSafeSpeedKmh(60));
  });

  it("stops at a ceiling on a very clear day", () => {
    expect(maxSafeSpeedKmh(100000)).toBe(MAX_SPEED_KMH);
  });
});

describe("gap", () => {
  it("is above 0 when you cannot stop in time", () => {
    // 80 km/h needs about 128 m. In 60 m of fog that is about 68 m short.
    expect(gapM(80, 60)).toBeCloseTo(stoppingDistanceM(80) - 60, 6);
    expect(gapM(80, 60)).toBeGreaterThan(0);
  });

  it("is below 0 when you can stop in time", () => {
    expect(gapM(30, 120)).toBeLessThan(0);
  });

  it("is 0 at exactly the fastest safe speed", () => {
    const v = maxSafeSpeedKmh(60);
    expect(gapM(v, 60)).toBeCloseTo(0, 6);
  });
});

describe("assumptions for the fidelity ledger", () => {
  const byId = (list: ReturnType<typeof assumptions>) => Object.fromEntries(list.map((a) => [a.id, a.provenance]));

  it("is all from the standard for a car on a dry road with IRC's reaction time", () => {
    const list = assumptions();
    expect(list.every((a) => a.provenance === "standard")).toBe(true);
    expect(byId(list).reaction).toBe("standard");
  });

  it("marks a player's own reaction time as theirs", () => {
    expect(byId(assumptions({ reactionTimeS: 1.8 })).reaction).toBe("player");
  });

  it("flags a wet road as illustrative", () => {
    expect(byId(assumptions({ condition: "wet" })).wet).toBe("illustrative");
  });

  it("flags a truck or a two-wheeler as illustrative", () => {
    expect(byId(assumptions({ vehicle: "truck" })).vehicle).toBe("illustrative");
    expect(byId(assumptions({ vehicle: "twoWheeler" })).vehicle).toBe("illustrative");
    expect(byId(assumptions({ vehicle: "car" })).vehicle).toBeUndefined();
  });

  it("uses IRC's reaction time by default", () => {
    expect(IRC_REACTION_TIME_S).toBe(2.5);
  });
});
