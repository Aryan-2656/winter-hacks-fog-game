# CLAUDE.md

Read this before doing anything in this repo.

## The game

A short first-person narrative game in the browser that teaches road safety in north Indian winter fog. The style is Fears to Fathom, but it's not horror.

- On the first drive, the player looks at their phone, sees a single red light, and crashes into a truck with one dead tail light. The tape rewinds: *"Let's try that again."* On the second drive, on the same road, the player has to make the right choices themselves.
- Low-poly PS1 look, sound effects, **no voice acting**. All narration and dialogue is text on screen.
- Laptop, keyboard and headphones only. No mobile.
- The game has no name yet. Don't make one up.

This is for the WeMakeDevs x AWS Winter Hacks. Submissions close at midnight IST at the end of 20 Dec 2026. Hosted on AWS Amplify, with Lambda + DynamoDB for the end-of-game stat.

## Run it

```
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build, must pass before you push
```

## Who owns what

Three people, each with their own Claude Code. **Only edit files in your own folder.** That way we never get merge conflicts.

| Folder | Owner | What's in it |
|---|---|---|
| `src/drive/` | Aryan | Road, fog, car, headlights, truck, red light, controls |
| `src/ui/` | Ishaan | Phone texts, subtitles, objectives, the rewind, the AWS stat |
| `src/audio/` | Ananya | Sound effects |
| `src/story/` | Ananya | Written lines and timings, as plain data |

**Shared files** (`src/main.ts`, `index.html`, `package.json`, this file): change them only when you have to, keep the change small, and tell the team in the group chat before you push.

If your task needs a change in someone else's folder, don't make it. Tell your person what's needed so they can ask the owner.

## Rules for writing code

- All tuning numbers go in a config file, not inside the code. For the drive, that's `src/drive/config.ts`.
- Story text and timings in `src/story/` must be plain data (TypeScript objects or JSON) that a non-programmer can edit without touching code.
- Keep it simple. It's a 3-day hackathon. Don't add libraries, frameworks or abstractions without a real need.
- Don't model vehicles or people from scratch. Use downloaded low-poly models. No people animated in 3D: use silhouettes or illustrated stills.
- Fake the crashes: headlights, horn, flash to black. No physics, no gore.
- Units are metres, seconds and km/h. Stopping distances should be realistic (reaction distance + braking distance).
- Run `npm run build` before saying something works.

## Rules for the content

- It's an awareness game. Never claim it reduces accidents.
- Never reward speeding.
- It's fiction. Never "based on a true story". "Every danger in this story is real" is fine.
- India drives on the left, and the driver sits on the right side of the car.

## Assets and credits

- Every model, sound, font or image we didn't make goes into `CREDITS.md` **in the same commit** that adds it: asset, author, link, license. The hackathon rules require this.
- Check the license before using anything. Prefer CC0.
- Models go in `public/models/`, sounds in `public/sounds/`, images in `public/images/`.

## Secrets

This repo is public. **Never commit AWS keys, tokens, `.env` files or any secret.** AWS config goes in Amplify environment variables, not in the code.

## Git

- Commit small and often, with clear messages. Pull before you start, and pull often.
- Commit history must stay within the hackathon dates (17 to 20 Dec 2026).
- Don't force-push, don't rewrite history, don't touch someone else's folder.

## Testing in the browser

The dev build exposes `window.__car` (speed, `highBeam`, position) so you can check things in the console or with Playwright. Mouse look needs a real click (pointer lock), so automated tests can only use the keyboard.
