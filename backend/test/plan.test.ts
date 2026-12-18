import assert from "node:assert/strict";
import { test } from "node:test";
import { DELHI_KARNAL } from "../corridors.ts";
import { buildPlan, gapM, safeSpeedKmh, stoppingDistanceM, toIstISO } from "../plan.ts";

// These match the numbers hard-coded in src/drive/mockPlan.ts.
test("safe speed and gap match the sim's mock plan", () => {
  const mock: [number, number, number][] = [
    [120, 114, -51],
    [60, 73, 9],
    [35, 50, 34],
    [20, 33, 49],
    [45, 60, 24],
    [80, 88, -11],
  ];
  for (const [vis, safe, gap] of mock) {
    assert.equal(safeSpeedKmh(vis), safe, `safe speed at ${vis} m`);
    assert.equal(gapM(vis), gap, `gap at ${vis} m`);
  }
});

test("stopping distance is reaction plus braking", () => {
  // 80 km/h = 22.22 m/s: 33.3 m reacting + 35.3 m braking
  assert.equal(Math.round(stoppingDistanceM(80)), 69);
  assert.equal(stoppingDistanceM(0), 0);
});

test("the safe speed really does stop inside the visibility", () => {
  for (const vis of [10, 35, 90, 250]) {
    assert.ok(stoppingDistanceM(safeSpeedKmh(vis)) <= vis, `at ${vis} m`);
  }
});

test("safe speed is capped on clear days", () => {
  assert.equal(safeSpeedKmh(20000), 120);
});

test("times are written in Indian time", () => {
  assert.equal(toIstISO(Date.parse("2026-12-19T17:40:00Z")), "2026-12-19T23:10:00+05:30");
});

test("buildPlan walks the corridor, and later stretches arrive later", () => {
  const plan = buildPlan(DELHI_KARNAL, Date.parse("2026-12-19T23:10:00+05:30"), (i) => [120, 60, 35, 20, 45, 80][i] ?? null);
  assert.ok(plan);
  assert.equal(plan.corridor, "delhi-karnal");
  assert.equal(plan.segments.length, DELHI_KARNAL.points.length);
  assert.equal(plan.segments[0]?.etaISO, "2026-12-19T23:10:00+05:30");
  const etas = plan.segments.map((s) => Date.parse(s.etaISO));
  assert.deepEqual([...etas].sort((a, b) => a - b), etas);
  const kms = plan.segments.map((s) => s.km);
  assert.deepEqual([...kms].sort((a, b) => a - b), kms);
});

test("buildPlan gives up if any stretch has no visibility number", () => {
  assert.equal(buildPlan(DELHI_KARNAL, 0, (i) => (i === 3 ? null : 100)), null);
});
