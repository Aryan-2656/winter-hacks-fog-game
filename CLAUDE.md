# CLAUDE.md

Read all of this before doing anything in this repo.

## First: who are you working for?

Three people are building this game, each with their own Claude Code: **Aryan, Ishaan and Ananya**. You're working for one of them, and you work on that person's part only.

Who they are is saved in `CLAUDE.local.md`, in the root of this project. It's gitignored, so every laptop has its own.

**If `CLAUDE.local.md` doesn't exist, this is your first time with this person.** As soon as they ask you to read this file, or ask you for anything at all:

1. **Ask them their name.** That's your whole first reply. Don't summarise this file or start any work before they answer.
2. Look up their assigned work in `TEAM.md`.
3. Create `CLAUDE.local.md` with both, like this:
   ```
   Name: Ishaan
   Assigned work: not decided yet
   ```
4. Tell them what their work is, or that it hasn't been decided yet.

**If `CLAUDE.local.md` exists, don't ask again.** At the start of every session:

1. Run `git pull`, then read `TEAM.md`.
2. Compare their work there with what `CLAUDE.local.md` says.
3. If it's different, tell them what changed before doing anything else, and update `CLAUDE.local.md`.

`TEAM.md` is the source of truth for who does what. Assigned work will change, so never go by what you remember from an earlier session. If `TEAM.md` and `CLAUDE.local.md` disagree, `TEAM.md` wins.

If your person tells you the team has decided or changed who does what, update `TEAM.md` and remind them to push it, or the others won't see it.

If they say they're new to game dev, explain things simply and handle the technical parts yourself.

## The game

A short first-person game in the browser about driving in north Indian winter fog. It teaches road safety. The style is Fears to Fathom, but it's not horror.

The first drive goes wrong. The tape rewinds: *"Let's try that again."* The second drive is the same road, and this time the player has to make the right choices themselves. It ends warm.

Controls: `W` speed up, `S` brake, `L` low/high beam, `P` phone, `E` interact, mouse to look. The car stays in its lane by itself.

## What exists right now

- **Built:** start menu and pause screen (code in `src/ui/`, words in `src/story/menu.ts`), endless road, fog, low and high beam, driving and braking, full car interior (front and back), working speedometer and beam lights, a truck that brakes in front of you, and the crash and reset (placeholder truck, bang and crash screen, all in `src/drive/`)
- **Not built:** the scene system, phone, proper rewind effect, proper sound, any story text

**About the scene system:** each scene will get its own folder in `src/scenes/`, they'll play in order, and `?scene=dhaba` will jump straight to one. Aryan is setting this up. If `src/scenes/` doesn't exist after you pull, **don't build your own version of it.** Work on your mechanics, assets or text in your own folders until it's there.

## Stay in your part

- Only edit the folders `TEAM.md` gives your person. Reading anything is fine.
- If you need a change in someone else's folder, or you spot a bug there, **don't fix it.** Tell your person, with a short message they can send to the owner.
- Shared files (`src/main.ts`, `index.html`, `package.json`, `CLAUDE.md`): only touch them if the task can't be done otherwise. Tell your person first so they can warn the team.
- Don't refactor, rename or reformat anything outside your task.
- Everyone can add assets to `public/` and add rows to `CREDITS.md`.

## How it should look

**Look at these before you make anything visual:**
- `docs/look/low-beam.jpg`
- `docs/look/high-beam.jpg`
- `docs/look/back-seat.jpg`

A PS1 game, at night, in thick fog. Quiet, lonely, a bit tense. Not horror, not cartoony.

- **Low-res and chunky.** Rendered at half resolution, no antialiasing, nearest-neighbour filtering, small textures.
- **Low-poly.** Simple shapes, few segments, flat colours, `MeshLambertMaterial`. No shiny materials, no photo textures.
- **Dark and muted.** Charcoal, blue-grey, dusty brown. The only bright things are light sources.
- **Be careful with red.** Tail lights in the fog are how the player spots danger. Don't put other bright red things in your scene.
- **On-screen text** is small monospace, light grey (`#cfd3d6`), with a soft black shadow. No cards, gradients or emoji.
- **Illustrated stills** use the same palette and should look low-res too. Save the warm colours for the happy ending.
- **It's India.** Traffic on the left, driver on the right side of the car.

Colours already in the game. Start from these:

| What | Colour |
|---|---|
| Fog, low beam | `#22262b` |
| Fog, high beam | `#5d6267` |
| Headlights | `#fff2d8` |
| Asphalt | `#2b2b2d` |
| Road markings | `#d8d8d0` |
| Ground | `#1d1a16` |
| Trees | `#1c241c` |
| Car dashboard / seats / roof | `#1c1c1e` / `#262320` / `#302d29` |
| Speedometer numbers | `#ffb070` (amber) |

## Technical notes

- Vite + TypeScript + Three.js. Units are metres. `y` is up, `-z` is forward.
- The fog is custom, in `src/drive/fog.ts`. **Don't add your own fog.** Anything you put in the scene gets fogged automatically.
- Things inside the car need to be on `INTERIOR_LAYER` (exported from `fog.ts`), or they'll get fogged over.
- For something that should shine through the fog (a bulb, a tail light), use `MeshBasicMaterial` with colour values above 1, e.g. `material.color.setRGB(4, 0.12, 0.06)`.
- Tuning numbers go in a config file in your folder, not inside the code. See `src/drive/config.ts`.
- Story text and timings are plain data in `src/story/`, so they can be edited without touching code.
- Don't model vehicles or people from scratch. Use downloaded low-poly models. No people animated in 3D: use silhouettes or stills.
- Fake the crashes: horn, headlights, flash to black. No physics.
- Don't add libraries or abstractions without a real need. This is a 3-day hackathon.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + build. Must pass before you push
```

In dev, `window.__car` and `window.__input` are exposed for testing. Mouse look needs a real click.

## Git

- Commit or push only when your person asks.
- `git pull` before you start and again before you push.
- Commit small, push every few hours. `main` should always run.
- **Stage your files by name. Never `git add -A` or `git add .`**, so you don't commit someone else's work.
- If there's a merge conflict in a file your person doesn't own, stop and tell them.
- No force-pushing, no rewriting history. All commits must be within the hackathon dates, 17 to 20 Dec 2026.

## Always

- **Never commit keys, tokens or `.env` files.** This repo will be public.
- Anything we didn't make (model, sound, font, image) goes in `CREDITS.md` in the same commit, with author, link and license. Check the license first, prefer CC0.
- It's an awareness game. Never claim it reduces accidents, never reward speeding, no gore, no "based on a true story". Show the safety lessons through what happens, never lecture.
- Stopping distances should be realistic: reaction distance + braking distance.
- The game has no name yet. Don't make one up.
- Submissions close at midnight IST at the end of 20 Dec 2026. Hosted on AWS Amplify, with Lambda + DynamoDB for the end-of-game counter.
