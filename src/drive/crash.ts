import { CONFIG } from "./config";
import { REWIND } from "../story/rewind";
import { HAZARDS } from "../story/hazards";

// What the player sees and hears when a drive ends. Kept simple on purpose:
// the proper rewind effect and sound design can replace this later.
export class CrashScreen {
  private black = document.createElement("div");
  private title = document.createElement("div");
  private detail = document.createElement("div");
  private message = document.createElement("div");
  private button = document.createElement("button");
  onRetry: () => void = () => {};

  constructor() {
    const text = "font-family: monospace; color: #cfd3d6; text-shadow: 0 0 4px #000; text-align: center;";
    const overlay = "position: fixed; opacity: 0; pointer-events: none;";

    this.black.style.cssText = `${overlay} ${text} inset: 0; background: #000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;`;
    this.title.style.cssText = "font-size: 22px; opacity: 0; transition: opacity 0.8s;";
this.detail.style.cssText = "font-size: 14px; line-height: 1.8; color: #9ba0a4; opacity: 0; transition: opacity 0.8s; white-space: pre-line; max-width: 52ch;";
    this.button.textContent = REWIND.tryAgain;
    this.button.style.cssText =
      "margin-top: 22px; padding: 10px 26px; background: transparent; color: #cfd3d6; border: 1px solid #cfd3d6;" +
      "font: inherit; font-size: 14px; letter-spacing: 0.15em; cursor: pointer; opacity: 0; pointer-events: none; transition: opacity 0.8s;";
    this.button.addEventListener("mouseenter", () => (this.button.style.background = "#1f2224"));
    this.button.addEventListener("mouseleave", () => (this.button.style.background = "transparent"));
    this.button.addEventListener("click", () => {
      this.setButton(false);
      document.querySelector("canvas")?.requestPointerLock()?.catch(() => {}); // back into the game
      this.onRetry();
    });
    this.black.append(this.title, this.detail, this.button);

    this.message.style.cssText = `${overlay} ${text} left: 0; right: 0; top: 12%; font-size: 16px; line-height: 1.8; white-space: pre-line; transition: opacity 0.5s;`;

    // Under the start screen, so "click to start" still shows if you press Esc.
    const start = document.getElementById("start");
    document.body.insertBefore(this.black, start);
    document.body.insertBefore(this.message, start);
  }

  private setButton(on: boolean) {
    this.button.style.opacity = on ? "1" : "0";
    this.button.style.pointerEvents = on ? "auto" : "none";
  }

  crash(detail: string, tip = "") {
    this.say("");
    this.title.textContent = "";
    const what = document.createElement("div");
    what.textContent = detail;
    const next = document.createElement("div");
    next.style.cssText = "margin-top: 16px; color: #cfd3d6;";
    next.textContent = tip ? `${HAZARDS.tipLabel}: ${tip}` : "";
    this.detail.replaceChildren(what, next);
    this.black.style.transition = "none"; // to black instantly
    this.black.style.opacity = "1";
    // The text and button fade in by themselves after a moment. They can't wait on the game loop:
    // letting go of the mouse pauses it.
    const delay = `${REWIND.detailAfter}s`;
    this.detail.style.transition = `opacity 0.8s ${delay}`;
    this.button.style.transition = `opacity 0.8s ${delay}`;
    this.detail.style.opacity = "1";
    this.button.style.opacity = "1";
    this.button.style.pointerEvents = "auto";
    this.black.style.zIndex = "20"; // over the pause screen, so the button can be clicked
    this.black.style.pointerEvents = "auto";
    // The mouse is locked to the game while you drive. Let go of it so you can click
    document.exitPointerLock();
    playBang();
  }

  // Call every frame while crashed, with the seconds since the crash.
  tick(seconds: number) {
    void seconds; // the fade-in is timed in CSS now
  }

  // Black with a line of text, fading in. Used between the rewind and the new drive.
  caption(line: string) {
    this.detail.style.transition = "opacity 0.3s";
    this.detail.style.opacity = "0";
    this.title.textContent = line;
    this.title.style.transition = `opacity ${REWIND.captionFadeIn}s`;
    this.black.style.transition = "none";
    this.black.style.opacity = "1";
    this.title.style.opacity = "1";
  }

  // The black lifting, over `seconds`, so the new drive fades in.
  lift(seconds: number) {
    this.black.style.transition = `opacity ${seconds}s`;
    this.black.style.opacity = "0";
    this.title.style.transition = `opacity ${Math.min(seconds, 0.6)}s`;
    this.title.style.opacity = "0";
    this.detail.style.opacity = "0";
  }

  // Take the black away for the rewind, quickly, so the picture is there for it.
  reveal() {
    this.black.style.pointerEvents = "none";
    this.black.style.transition = "opacity 0.35s";
    this.black.style.opacity = "0";
    this.title.style.opacity = "0";
    this.detail.style.opacity = "0";
  }

  clear() {
    this.black.style.transition = "opacity 0.8s";
    this.black.style.opacity = "0";
    this.title.style.opacity = "0";
    this.detail.style.opacity = "0";
  }

  // A line of text at the top of the screen. Empty string hides it.
  say(line: string) {
    if (line) this.message.textContent = line;
    this.message.style.opacity = line ? "1" : "0";
  }
}

// A low thump plus a burst of noise, generated in code so we don't need a sound file yet.
function playBang() {
  const ctx = new AudioContext();
  const now = ctx.currentTime;
  const volume = CONFIG.crash.volume;

  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.16));
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1800;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = volume;
  noise.connect(filter).connect(noiseGain).connect(ctx.destination);

  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(90, now);
  thump.frequency.exponentialRampToValueAtTime(35, now + 0.4);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(volume, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
  thump.connect(thumpGain).connect(ctx.destination);

  noise.start();
  thump.start();
  thump.stop(now + 0.7);
  setTimeout(() => void ctx.close(), 1500);
}
