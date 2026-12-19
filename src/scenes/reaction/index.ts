import { CONFIG } from "../../drive/config";
import { setReactionTime } from "../../drive/runLog";
import { REACTION } from "../../story/reaction";
import type { GameScene, SceneContext } from "../types";

// The reaction test before the drive: wait for a red light, press S as fast as you can, a few times.
// The average goes into the run summary, and (plus a margin) into the stopping distances and the
// ghost replay. The car waits, parked, until it's done. ?scene=fog skips it.
type State = "intro" | "waiting" | "lit" | "between" | "result" | "done";

export function createReactionScene({ car }: SceneContext): GameScene {
  const R = CONFIG.reaction;
  const root = document.createElement("div");
  const light = document.createElement("div");
  const text = document.createElement("div");
  root.style.cssText =
    "position: fixed; inset: 0; z-index: 5; background: rgba(0, 0, 0, 0.82); display: flex; flex-direction: column;" +
    "align-items: center; justify-content: center; gap: 28px; pointer-events: none;" +
    "font-family: monospace; color: #cfd3d6; text-shadow: 0 0 4px #000; text-align: center;";
  light.style.cssText = "width: 54px; height: 54px; border-radius: 50%; background: #2a1414; transition: none;";
  text.style.cssText = "font-size: 15px; line-height: 1.8; white-space: pre-line; max-width: 60ch;";
  root.append(light, text);
  document.body.insertBefore(root, document.getElementById("start"));

  let state: State = "intro";
  let timer = 0; // seconds left in the current wait
  let litAt = 0; // performance.now() when the light came on
  let running = false; // the game isn't paused
  const times: number[] = [];

  const setLight = (on: boolean) => {
    light.style.background = on ? "#ff2a1a" : "#2a1414";
    light.style.boxShadow = on ? "0 0 26px 6px rgba(255, 50, 30, 0.6)" : "none";
  };
  const startTrial = () => {
    state = "waiting";
    timer = R.waitMin + Math.random() * (R.waitMax - R.waitMin);
    setLight(false);
    text.textContent = REACTION.wait;
  };
  const finish = (seconds: number | null) => {
    setReactionTime(seconds);
    state = "done";
    root.remove();
    window.removeEventListener("keydown", onKey);
    car.speed = CONFIG.car.startSpeedKmh / 3.6; // the drive starts moving, as before
  };

  const onKey = (e: KeyboardEvent) => {
    if (!running || e.repeat) return;
    if (e.code === "Enter" && state !== "done") return finish(null);
    if (e.code !== "KeyS") return;
    if (state === "intro") startTrial();
    else if (state === "waiting") {
      text.textContent = REACTION.tooEarly;
      state = "between";
      timer = 1.2;
    } else if (state === "lit") {
      const s = (e.timeStamp - litAt) / 1000;
      setLight(false);
      if (s > R.tooSlow) {
        text.textContent = REACTION.tooSlow;
      } else {
        times.push(s);
        text.textContent = REACTION.trial.replace("{s}", s.toFixed(2));
      }
      state = "between";
      timer = 1.0;
    } else if (state === "result") {
      finish(times.reduce((a, b) => a + b, 0) / times.length);
    }
  };
  window.addEventListener("keydown", onKey);
  text.textContent = REACTION.intro;

  return {
    get done() {
      return state === "done";
    },

    update(dt) {
      running = dt > 0;
      if (state === "done") return;
      car.speed = 0; // parked until the test is over
      if (!running) return;
      if (state === "waiting") {
        timer -= dt;
        if (timer <= 0) {
          state = "lit";
          setLight(true);
          litAt = performance.now();
        }
      } else if (state === "lit") {
        if ((performance.now() - litAt) / 1000 > R.tooSlow) {
          setLight(false);
          text.textContent = REACTION.tooSlow;
          state = "between";
          timer = 1.0;
        }
      } else if (state === "between") {
        timer -= dt;
        if (timer <= 0) {
          if (times.length >= R.trials) {
            const raw = times.reduce((a, b) => a + b, 0) / times.length;
            state = "result";
            text.textContent = REACTION.result
              .replace("{raw}", raw.toFixed(2))
              .replace("{n}", String(times.length))
              .replace("{margin}", R.marginS.toFixed(1))
              .replace("{total}", (raw + R.marginS).toFixed(2));
          } else startTrial();
        }
      }
    },

    dispose() {
      root.remove();
      window.removeEventListener("keydown", onKey);
    },

    status() {
      return `reaction test · ${times.length}/${R.trials}`;
    },
  };
}
