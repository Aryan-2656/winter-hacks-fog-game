import "./menu.css";
import { MENU } from "../story/menu";
import { REACTION } from "../story/reaction";
import { CONFIG } from "../drive/config";
import { setReactionTime } from "../drive/runLog";

// The start of the game, and the pause screen you get when you press Esc.
//   title screen -> "start driving" -> black, a short briefing -> the reaction test -> "press S to drive"
//   -> the screen fades up from black into the car.
// None of it needs the game running, so the reaction test works before the mouse is locked.
// The game itself only runs while `playing` is true.
type Step = "title" | "briefing" | "reaction" | "ready" | "game";
type Trial = "intro" | "waiting" | "lit" | "between";

export class Menu {
  playing = false;

  private root = document.getElementById("start")!;
  private fade = document.createElement("div"); // black over everything, faded out when the drive starts
  private step: Step = "title";
  private started = false; // the drive has begun at least once: Esc now shows the pause screen
  private timers: number[] = [];

  // The reaction test
  private trial: Trial = "intro";
  private litAt = 0;
  private times: number[] = [];
  private light = document.createElement("div");
  private text = document.createElement("div");

  constructor(private canvas: HTMLCanvasElement) {
    this.fade.style.cssText =
      "position: fixed; inset: 0; background: #000; pointer-events: none; opacity: 0; z-index: 30;";
    document.body.append(this.fade);

    document.addEventListener("pointerlockchange", () => {
      this.playing = document.pointerLockElement === this.canvas;
      if (this.playing && !this.started) this.beginDrive();
      this.render();
    });
    window.addEventListener("keydown", (e) => this.onKey(e));
    this.render();
  }

  private beginDrive() {
    this.started = true;
    this.step = "game";
    // Fade up from black into the car
    this.fade.style.transition = "none";
    this.fade.style.opacity = "1";
    void this.fade.offsetWidth;
    this.fade.style.transition = `opacity ${MENU.fadeInSeconds}s ease-out`;
    this.fade.style.opacity = "0";
  }

  private lock() {
    // Chrome refuses this for a second or so right after Esc. Clicking again works.
    this.canvas.requestPointerLock()?.catch(() => {});
  }

  private make(tag: string, className: string, text = "") {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  private later(seconds: number, fn: () => void) {
    this.timers.push(window.setTimeout(fn, seconds * 1000));
  }

  private render() {
    document.body.classList.toggle("in-menu", !this.playing);
    this.root.style.display = this.playing ? "none" : "flex";
    this.root.classList.toggle("dark", this.step === "briefing" || this.step === "reaction" || this.step === "ready");
    if (this.playing) return;

    if (this.started) return this.renderPause();
    if (this.step === "title") return this.renderTitle();
    // The briefing, the test and "ready" draw themselves as they go
  }

  private renderTitle() {
    const parts: HTMLElement[] = [
      this.make("div", "place", MENU.place),
      this.make("h1", "headline", MENU.headline),
      this.make("p", "description", MENU.description),
    ];
    const button = this.make("button", "", MENU.start);
    button.addEventListener("click", () => this.startBriefing());
    parts.push(button, this.controls(), this.make("div", "footer", MENU.footer));
    this.root.replaceChildren(...parts);
  }

  private renderPause() {
    const button = this.make("button", "", MENU.resume);
    button.addEventListener("click", () => this.lock());
    this.root.replaceChildren(this.make("h1", "headline", MENU.paused), button, this.controls());
  }

  private controls() {
    const controls = this.make("div", "controls");
    for (const [key, action] of MENU.controls) {
      controls.append(this.make("span", "key", key), this.make("span", "action", action));
    }
    return controls;
  }

  // Black, then the briefing lines one at a time, then the reaction test
  private startBriefing() {
    this.step = "briefing";
    this.render();
    const box = this.make("div", "briefing");
    this.root.replaceChildren(box);
    MENU.briefing.forEach((line, i) => {
      const p = this.make("p", "line", line);
      box.append(p);
      this.later(MENU.briefingFirst + i * MENU.briefingEach, () => p.classList.add("shown"));
    });
    const skip = this.make("div", "hint", MENU.skipHint);
    this.root.append(skip);
    this.later(MENU.briefingFirst + MENU.briefing.length * MENU.briefingEach + MENU.briefingHold, () => this.startReaction());
  }

  private startReaction() {
    if (this.step !== "briefing") return;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.step = "reaction";
    this.trial = "intro";
    this.times = [];
    this.light.className = "reaction-light";
    this.text.className = "reaction-text";
    this.text.textContent = REACTION.intro;
    this.setLight(false);
    this.root.replaceChildren(this.light, this.text);
    this.render();
  }

  private setLight(on: boolean) {
    this.light.classList.toggle("on", on);
  }

  private nextTrial() {
    const R = CONFIG.reaction;
    if (this.times.length >= R.trials) return this.showResult();
    this.trial = "waiting";
    this.setLight(false);
    this.text.textContent = REACTION.wait;
    this.later(R.waitMin + Math.random() * (R.waitMax - R.waitMin), () => {
      if (this.step !== "reaction" || this.trial !== "waiting") return;
      this.trial = "lit";
      this.setLight(true);
      this.litAt = performance.now();
      const shownAt = this.litAt;
      this.later(R.tooSlow, () => {
        if (this.trial === "lit" && this.litAt === shownAt) this.afterTrial(REACTION.tooSlow);
      });
    });
  }

  private afterTrial(message: string) {
    this.trial = "between";
    this.setLight(false);
    this.text.textContent = message;
    this.later(1.1, () => {
      if (this.step === "reaction") this.nextTrial();
    });
  }

  private showResult() {
    const raw = this.times.reduce((a, b) => a + b, 0) / this.times.length;
    setReactionTime(raw);
    this.text.textContent = REACTION.result
      .replace("{raw}", raw.toFixed(2))
      .replace("{n}", String(this.times.length))
      .replace("{margin}", CONFIG.reaction.marginS.toFixed(1))
      .replace("{total}", (raw + CONFIG.reaction.marginS).toFixed(2));
    this.ready();
  }

  // The last screen before the drive: S, Enter or the button locks the mouse and starts it
  private ready(skipped = false) {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    this.step = "ready";
    if (skipped) {
      setReactionTime(null);
      this.root.replaceChildren(this.make("p", "reaction-text", REACTION.skipped));
    }
    const button = this.make("button", "", MENU.drive);
    button.addEventListener("click", () => this.lock());
    this.root.append(button);
    this.render();
  }

  private onKey(e: KeyboardEvent) {
    if (this.playing || e.repeat) return;
    if (this.step === "briefing" && (e.code === "Enter" || e.code === "Space" || e.code === "KeyS")) {
      this.startReaction();
      return;
    }
    if (this.step === "ready" && (e.code === "KeyS" || e.code === "Enter")) {
      this.lock(); // a key press counts as a user gesture, so the browser allows the lock
      return;
    }
    if (this.step !== "reaction") return;
    if (e.code === "Enter") return this.ready(true);
    if (e.code !== "KeyS") return;
    if (this.trial === "intro") this.nextTrial();
    else if (this.trial === "waiting") this.afterTrial(REACTION.tooEarly);
    else if (this.trial === "lit") {
      const s = (performance.now() - this.litAt) / 1000;
      this.times.push(s);
      this.afterTrial(REACTION.trial.replace("{s}", s.toFixed(2)));
    }
  }
}
