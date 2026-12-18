# Who's doing what

This is the only place that says who works on what. It will change.

When the team decides or changes the split, update this file and push it. Everyone's Claude checks it at the start of a session and tells them if their work has changed.

## Right now

**The direction is a pre-trip decision tool for winter fog driving, with the 3D sim as its explanation layer.** The player picks a route and a departure time, we turn the visibility forecast into a stopping-distance check per stretch of road, and the sim replays it. The full idea, the three seams between our parts and the cut order are in `DUTIES.md`.

| Person | Part | What they build | Folders they can edit |
|---|---|---|---|
| Aryan | The sim | Driving, fog, hazards, rewind and retry (already built), reaction test, ghost replay, run summary at the end of a drive, sound design | `src/drive/`, `src/scenes/`, `src/ui/`, `src/audio/`, `src/story/`, `public/`, and `src/main.ts` (he is its only editor) |
| Ishaan | Planning and AI | Shared types, stopping-distance maths, baked corridors, the planner, planner UI and trip card, the AI coach | `shared/`, `src/plan/`, `data/corridors/`, `coach/` |
| Ananya | Backend and deployment | AWS, the five API endpoints, DynamoDB, forecast fetch, the API client, the stats display | `backend/`, `src/api/`, `src/stats/`, `amplify.yml`, `docs/` (architecture, not `docs/look/`) |

Shared files (`package.json`, `tsconfig.json`, `index.html`, `CLAUDE.md`): touch only if you must, and tell the others first.

The car, road, fog, traffic and crash in `src/drive/` are Aryan's. If you need a change there, send him a short message.

## Story

**Shelved.** The story below was the earlier direction, before we chose the pre-trip tool. It's kept for context only. Don't build from it unless the team brings it back.

The player is Kabir, 21, driving from Delhi to Karnal at night to surprise his mom on her 50th.

| Scene | First drive | Second drive |
|---|---|---|
| **Cake** | Parked car, misted windshield. Belt in the cake, clear the glass. Dad texts "take the morning train" | |
| **Dhaba** | Get chai. Overhear a truck driver say his left tail light is dead. The owner says "Go slow. In fog, everything is closer than it looks." | `E` to tell the driver. He ties a red reflective cloth to the back of his truck |
| **Fog** | It gets thick. High beam is a white wall. A cyclist appears inches from the window. Ma texts "sleeping early today. love you." | Player picks low beam and slows down. The cyclist passes safely. `P` turns the phone face down |
| **Red light** | One small red dot, looks far away. Player looks down to text Ma. Looks up, it's the truck. Crash | Same dot. Nothing tells you to brake. If you do, the fog thins and the truck is right there, red cloth moving |
| **Field** | Standing in mustard crops, hazards blinking. A bus hits the empty car. The cake is still belted in | |
| **Door** | 6:40 AM. Ma opens the door: "Where's your car?" Then the rewind | |
| **Home** | | 1:52 AM. Ma opens the door, sees him and the cake. They eat it at 2 am. Credits show each safety rule next to the moment that taught it |
