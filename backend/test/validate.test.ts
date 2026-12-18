import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../src/http.ts";
import { validatePlanRequest, validateRunSummary } from "../src/validate.ts";
import { validRun } from "./helpers.ts";

function rejects(input: Record<string, unknown>, match?: RegExp) {
  assert.throws(
    () => validateRunSummary(input),
    (err) => err instanceof HttpError && err.status === 400 && err.code === "bad_request" && (!match || match.test(err.message)),
  );
}

test("a good run passes and comes back unchanged", () => {
  const run = validRun();
  assert.deepEqual(validateRunSummary(run), run);
});

test("unknown corridor", () => rejects(validRun({ corridor: "mumbai-pune" }), /corridor/i));
test("corridor must be a string", () => rejects(validRun({ corridor: 5 })));
test("a corridor named like an object property", () => rejects(validRun({ corridor: "constructor" })));
test("drive must be first or second", () => rejects(validRun({ drive: "third" })));
test("v must be 1", () => rejects(validRun({ v: 2 })));

test("extra top-level field", () => rejects(validRun({ name: "Kabir" }), /unknown field/));
test("extra field inside beam", () => rejects(validRun({ beam: { lowS: 1, highS: 1, fogS: 1, extra: 1 } }), /unknown field/));
test("an own __proto__ key is an extra field", () => {
  rejects(JSON.parse('{"__proto__": {"x": 1}}'));
  rejects({ ...validRun(), ...JSON.parse('{"__proto__": 1}') });
});
test("a missing field", () => {
  const run = validRun();
  delete run["phoneGlances"];
  rejects(run, /missing/);
});

for (const key of ["guessStopM", "actualStopM"]) {
  test(`${key} below 1`, () => rejects(validRun({ [key]: 0.5 })));
  test(`${key} above 500`, () => rejects(validRun({ [key]: 501 })));
  test(`${key} at the limits is fine`, () => {
    validateRunSummary(validRun({ [key]: 1 }));
    validateRunSummary(validRun({ [key]: 500 }));
  });
  test(`${key} must be a number`, () => rejects(validRun({ [key]: "40" })));
}

test("brake speed outside 0-200", () => {
  rejects(validRun({ brakeSpeedKmh: -1 }));
  rejects(validRun({ brakeSpeedKmh: 201 }));
  validateRunSummary(validRun({ brakeSpeedKmh: 0 }));
  validateRunSummary(validRun({ brakeSpeedKmh: 200 }));
});

test("speed samples outside 0-200", () => {
  rejects(validRun({ speedSamplesKmh: [10, 250] }), /speedSamplesKmh\[1\]/);
  rejects(validRun({ speedSamplesKmh: [-5] }));
});

test("visibility outside 1-50000", () => {
  rejects(validRun({ visibilityM: 0 }));
  rejects(validRun({ visibilityM: 50001 }));
  validateRunSummary(validRun({ visibilityM: 50000 }));
});

test("phoneGlances must be a whole number 0-100", () => {
  rejects(validRun({ phoneGlances: 1.5 }));
  rejects(validRun({ phoneGlances: -1 }));
  rejects(validRun({ phoneGlances: 101 }));
  validateRunSummary(validRun({ phoneGlances: 0 }));
  validateRunSummary(validRun({ phoneGlances: 100 }));
});

test("more than 600 speed samples", () => {
  rejects(validRun({ speedSamplesKmh: new Array(601).fill(10) }), /600/);
  validateRunSummary(validRun({ speedSamplesKmh: new Array(600).fill(10) }));
});

test("NaN and Infinity are not numbers we accept", () => {
  rejects(validRun({ guessStopM: Number.NaN }));
  rejects(validRun({ visibilityM: Number.POSITIVE_INFINITY }));
});

test("beam must be an object of numbers", () => {
  rejects(validRun({ beam: [] }));
  rejects(validRun({ beam: null }));
  rejects(validRun({ beam: { lowS: "1", highS: 1, fogS: 1 } }));
  rejects(validRun({ beam: { lowS: -1, highS: 1, fogS: 1 } }));
});

test("plan request: known corridor, optional departure", () => {
  assert.deepEqual(validatePlanRequest({ corridor: "delhi-karnal" }), { corridor: "delhi-karnal" });
  assert.deepEqual(validatePlanRequest({ corridor: "delhi-karnal", departISO: "2026-12-19T23:10:00+05:30" }), {
    corridor: "delhi-karnal",
    departISO: "2026-12-19T23:10:00+05:30",
  });
  assert.throws(() => validatePlanRequest({ corridor: "nope" }), HttpError);
  assert.throws(() => validatePlanRequest({ corridor: "delhi-karnal", extra: 1 }), HttpError);
  assert.throws(() => validatePlanRequest({ corridor: "delhi-karnal", departISO: "tomorrow" }), HttpError);
  assert.throws(() => validatePlanRequest({ corridor: "delhi-karnal", departISO: "2026-12-19T23:10:00" }), HttpError); // no zone
  assert.throws(() => validatePlanRequest({ corridor: "delhi-karnal", departISO: 12 }), HttpError);
});
