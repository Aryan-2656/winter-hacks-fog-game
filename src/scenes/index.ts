import type { SceneEntry } from "./types";
import { createFogScene } from "./fog";
import { createReactionScene } from "./reaction";

// Every scene, in the order they play. To add one: make a folder in src/scenes/
// with an index.ts that exports a create function, then add a line here.
// ?scene=<id> in the URL jumps straight to that scene.
export const SCENES: SceneEntry[] = [
  { id: "reaction", create: createReactionScene },
  { id: "fog", create: createFogScene },
];
