// Template text only. No AI model, no Bedrock. Every number comes from the run itself
// or from the stopping formula in backend/plan.ts. It describes what happened and never lectures,
// and it makes no claim about accidents.
import type { RunSummary } from "../types.ts";
import { BRAKE_MS2, REACTION_S, stoppingDistanceM } from "../plan.ts";

const round = (n: number) => Math.round(n);

export function buildDebrief(run: RunSummary): string[] {
  const lines: string[] = [];

  const diff = round(Math.abs(run.guessStopM - run.actualStopM));
  const verdict =
    diff <= Math.max(5, run.actualStopM * 0.1)
      ? "That was close."
      : run.guessStopM < run.actualStopM
        ? `That was ${diff} m short.`
        : `That was ${diff} m long.`;
  lines.push(`You guessed ${round(run.guessStopM)} m. It took ${round(run.actualStopM)} m. ${verdict}`);

  // The formula, laid out for the speed they braked at.
  const v = run.brakeSpeedKmh / 3.6;
  const reaction = round(v * REACTION_S);
  const braking = round((v * v) / (2 * BRAKE_MS2));
  if (run.brakeSpeedKmh > 0) {
    lines.push(
      `At ${round(run.brakeSpeedKmh)} km/h, stopping needs about ${round(stoppingDistanceM(run.brakeSpeedKmh))} m: ` +
        `${reaction} m before the brakes bite (${REACTION_S} s to react) and ${braking} m of braking.`,
    );
  }

  const stopNeeded = Math.max(run.actualStopM, stoppingDistanceM(run.brakeSpeedKmh));
  lines.push(
    stopNeeded > run.visibilityM
      ? `You could see about ${round(run.visibilityM)} m. That is less than the distance needed to stop.`
      : `You could see about ${round(run.visibilityM)} m. That was enough room to stop.`,
  );

  if (run.beam.highS > 0) {
    lines.push(`High beam was on for ${round(run.beam.highS)} s. In fog it lights the fog in front of you more than the road.`);
  }
  if (run.beam.fogS > 0) {
    lines.push(`Fog lamps were on for ${round(run.beam.fogS)} s.`);
  }

  if (run.phoneGlances > 0) {
    const metres = round(run.brakeSpeedKmh / 3.6); // one second of looking away
    lines.push(
      `You looked at the phone ${run.phoneGlances} time${run.phoneGlances === 1 ? "" : "s"}. ` +
        `One second of looking away at ${round(run.brakeSpeedKmh)} km/h is about ${metres} m driven without watching the road.`,
    );
  }

  return lines;
}
