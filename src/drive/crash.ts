import { CONFIG } from "./config";

// What the player sees and hears when a drive ends. Kept simple on purpose:
// the proper rewind effect and sound design can replace this later.
export class CrashScreen {
  private black = document.createElement("div");
  private title = document.createElement("div");
  private detail = document.createElement("div");
  private message = document.createElement("div");

  constructor() {
    const text = "font-family: monospace; color: #cfd3d6; text-shadow: 0 0 4px #000; text-align: center;";
    const overlay = "position: fixed; opacity: 0; pointer-events: none;";

    this.black.style.cssText = `${overlay} ${text} inset: 0; background: #000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px;`;
    this.title.style.cssText = "font-size: 22px; opacity: 0; transition: opacity 0.8s;";
    this.title.textContent = "Let's try that again.";
    this.detail.style.cssText = "font-size: 14px; color: #7d8286; opacity: 0; transition: opacity 0.8s;";
    this.black.append(this.title, this.detail);

    this.message.style.cssText = `${overlay} ${text} left: 0; right: 0; top: 12%; font-size: 16px; transition: opacity 0.5s;`;

    // Under the start screen, so "click to start" still shows if you press Esc.
    const start = document.getElementById("start");
    document.body.insertBefore(this.black, start);
    document.body.insertBefore(this.message, start);
  }

  crash(detail: string) {
    this.say("");
    this.detail.textContent = detail;
    this.black.style.transition = "none"; // to black instantly
    this.black.style.opacity = "1";
    playBang();
  }

  // Call every frame while crashed, with the seconds since the crash.
  tick(seconds: number) {
    const { textAfter } = CONFIG.crash;
    this.title.style.opacity = seconds >= textAfter ? "1" : "0";
    this.detail.style.opacity = seconds >= textAfter + 1 ? "1" : "0";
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
