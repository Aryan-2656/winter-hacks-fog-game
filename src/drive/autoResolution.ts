import type * as THREE from "three";
import { CONFIG } from "./config";

// Whole hundredths only, so levels compare cleanly (0.1 + 0.2 isn't exactly 0.3 in a computer).
const round = (v: number) => Math.round(v * 100) / 100;

// Keeps the game playable on slow computers. Watches the frame rate and lowers the resolution
// when it's too low, then raises it again (up to CONFIG.render.pixelRatio) if there's room.
// If a resolution was too heavy, it won't be tried again, so it doesn't flip back and forth.
export class AutoResolution {
  ratio: number = CONFIG.render.pixelRatio;

  private ceiling: number = CONFIG.render.pixelRatio; // the highest we're willing to try for now
  private warmup: number = CONFIG.render.auto.warmupSeconds;
  private time = 0;
  private frames = 0;
  private fastChecks = 0;
  private settledFor = 0; // seconds running smoothly at the ceiling

  constructor(private renderer: THREE.WebGLRenderer) {}

  // Call once per frame with the real time since the last frame, in seconds.
  update(seconds: number) {
    const c = CONFIG.render.auto;
    if (!c.enabled) return;

    // A very long frame means the tab was hidden or the machine stalled, not that it's slow.
    if (seconds > 0.25) {
      this.time = 0;
      this.frames = 0;
      return;
    }
    if (this.warmup > 0) {
      this.warmup -= seconds;
      return;
    }

    this.time += seconds;
    this.frames++;
    if (this.time < c.checkSeconds) return;

    const fps = this.frames / this.time;
    const checked = this.time;
    this.time = 0;
    this.frames = 0;

    if (fps < c.slowFps) {
      this.fastChecks = 0;
      this.settledFor = 0;
      if (this.ratio > c.min) {
        const lower = Math.max(c.min, this.ratio - c.step);
        this.ceiling = round(lower); // for now, the level above this was too heavy
        this.set(lower, fps);
      }
      return;
    }

    if (fps <= c.fastFps) {
      this.fastChecks = 0;
      return;
    }

    // Running smoothly. Climb back up towards the ceiling.
    if (this.ratio < this.ceiling) {
      if (++this.fastChecks >= c.checksBeforeRaise) {
        this.fastChecks = 0;
        this.set(Math.min(this.ceiling, this.ratio + c.step), fps);
      }
      return;
    }
    this.fastChecks = 0;

    // At the ceiling and smooth: after a while, allow one step higher, if the player's setting does.
    if (this.ceiling < CONFIG.render.pixelRatio) {
      this.settledFor += checked;
      if (this.settledFor >= c.retrySeconds) {
        this.settledFor = 0;
        this.ceiling = round(Math.min(CONFIG.render.pixelRatio, this.ceiling + c.step));
      }
    }
  }

  private set(ratio: number, fps: number) {
    this.ratio = round(ratio);
    this.renderer.setPixelRatio(this.ratio);
    if (import.meta.env.DEV) console.info(`[resolution] ${Math.round(fps)} fps, now ${this.ratio}`);
  }
}
