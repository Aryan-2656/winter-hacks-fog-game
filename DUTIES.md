# Duties

Proposed split of work for Winter Hacks 2026 (17 to 20 Dec). `TEAM.md` stays the source of truth for who edits which folders. If the team agrees with this, copy the folder lists below into `TEAM.md`.

## The idea in one paragraph

A pre-trip decision tool for winter fog driving, with the 3D sim as its explanation layer. The player picks a route and a departure time. We turn the real visibility forecast into one number per stretch of road: can you stop within the distance you can see? Then the sim replays that road with the real fog, and ghost cars at different speeds show where each would stop. The output is a trip card with a departure window, a speed range and the stretches that are a problem. A grounded AI coach explains the run in plain language.

We do not claim it teaches driving skill, predicts weather or reduces accidents. We make a calculation visible and measure whether people's stopping-distance guesses get better.

## The three seams

These three things are how our parts connect. Agree on them first and build against mocks until the real parts land.

1. **Plan** (Ishaan produces, Aryan consumes). Per segment: `km`, `etaISO`, `visibilityM`, `safeSpeedKmh`, `gapM`, `roadType`. Aryan's stand-in is `src/drive/plan.ts`. Ishaan's `shared/types.ts` keeps those names and adds to them, and Aryan then swaps his stand-in for the shared import.
2. **HTTP API** (Ananya produces, everyone calls). `GET /corridors`, `POST /plan`, `POST /run`, `POST /debrief`, `GET /stats`.
3. **Run summary** (Aryan produces, Ananya stores, Ishaan's coach reads). The player's guess, the actual stopping distance, speed samples, beam use, phone glances and the brake event.

Open point: define exactly which speed `gapM` is measured at (the planned cruising speed is the proposal). Aryan's mock uses 80 km/h.

## Aryan: the sim

**Owns:** `src/drive/`, `src/scenes/`, `src/ui/`, `src/audio/`, `src/story/`, `public/`

- Keep the driving, fog, hazards, rewind and retry that already exist working.
- Replace the stand-in types in `src/drive/plan.ts` with the shared ones once `shared/types.ts` lands.
- In-game reaction test, so the player's own reaction time feeds the plan.
- Ghost replay: the same stretch and fog with ghost cars at 60, 80 and 100 km/h, showing where each would stop.
- Emit the run summary at the end of a drive.
- Sound design.
- Sole editor of `src/main.ts` to avoid merge conflicts.

## Ishaan: planning and AI

**Owns:** `shared/`, `src/plan/`, `data/corridors/`, `coach/`

In dependency order:

1. `shared/types.ts`: Corridor, Segment, Plan, RunSummary and the API request and response shapes. Do this first.
2. `shared/stopping.ts` with unit tests: stopping distance is reaction distance plus braking distance, plus its inverse (the highest speed that still stops within a given visibility). Tests state their assumptions.
3. `data/corridors/`: 2 or 3 baked routes as JSON, with segment coordinates, distance and road type. OpenStreetMap credit goes in `CREDITS.md`.
4. `shared/plan.ts`: pure function that takes a corridor, a departure, a vehicle, a reaction time, a road condition and a forecast source, and returns a Plan. Includes the departure-window search.
5. `src/plan/`: planner UI, the trip card, the fidelity ledger (what is real and what is illustrative), and the before-drive stopping-distance guess.
6. `coach/`: the grounded debrief (tools, prompt, a validator that checks every number against tool output, a template fallback), then natural-language trip intake, the family message, and the adaptive-replay rationale. Then a small eval set.
7. Integration with Aryan's sim and Ananya's API, end to end.

## Ananya: backend and deployment

**Owns:** `backend/`, `src/api/`, `src/stats/`, `amplify.yml`, `docs/` (architecture, not `docs/look/`)

- AWS account, IAM access for the team, a Budgets alert, and Bedrock access and region check.
- SAM template, and the Amplify deploy from `main`.
- Lambda handlers for the five endpoints, with input validation.
- DynamoDB table: forecast cache with TTL, run summaries, aggregate counters.
- Open-Meteo fetch plus cache, and an EventBridge schedule to refresh the corridors.
- `src/api/`: typed client with a baked-snapshot fallback, so the game works if the API is down.
- `src/stats/`: the guess-versus-actual aggregate display.
- Throttling on the AI endpoint, CORS, and no keys in the repo.
- Architecture diagram, submission writeup, and keeping `CREDITS.md` complete.

## What gets cut first

If we are behind, drop in this order: Monte Carlo, Step Functions, voice, photo-based visibility estimates. Never drop the fidelity ledger or the guess-versus-actual measurement. Freeze features the night of the 19th. The 20th is for fixes, the 3-minute video and submitting well before the midnight deadline.

## Rules from `CLAUDE.md` that matter here

- Only edit your own folders. If you need a change in someone else's, send them a short message.
- `git pull` before you start and before you push. Stage files by name, never `git add -A`.
- Anything we didn't make goes in `CREDITS.md` in the same commit.
- Never commit keys, tokens or `.env` files. This repo will be public.
- No accident-reduction claims, no gore, no rewarding speed.
