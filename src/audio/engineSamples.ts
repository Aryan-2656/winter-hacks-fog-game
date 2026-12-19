// Dev only: renders the engine sound over a scripted drive into a WAV file, faster than real time, with
// the browser's own audio engine (so it's exactly what the game plays). Not loaded by the game.
// From the browser console on the dev server:
//   const m = await import("/src/audio/engineSamples.ts"); await m.renderEngine("name")
import { CONFIG } from "../drive/config";
import { Gearbox } from "../drive/gearbox";
import { EngineSound } from "./engine";

// [seconds, throttle 0-1 (or "brake"), what it is]
const RUN: [number, number | "brake"][] = [
  [2.5, 0], // idling at a stop
  [12, 1], // floored, up through the gears
  [3, 0], // off the throttle, coasting
  [4, "brake"], // braking to a stop
  [2.5, 0], // idle
  [8, 0.45], // pulling away gently: early gear changes
  [4, -1], // holding a steady speed (cruise)
];

export async function renderEngine(name: string, character: "petrol" | "diesel" = CONFIG.engine.character, rough = 0, send = "http://127.0.0.1:5199/") {
  const was = CONFIG.engine.character;
  (CONFIG.engine as { character: string }).character = character;
  const rate = 44100;
  const seconds = RUN.reduce((s, [t]) => s + t, 0);
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate);
  const sound = new EngineSound(ctx);
  const gearbox = new Gearbox();
  gearbox.reset(0);
  let time = 0;
  gearbox.onShift = () => sound.shift(time);
  const c = CONFIG.car;
  let speed = 0;
  const dt = 1 / 120;
  for (const [length, what] of RUN) {
    for (let t = 0; t < length; t += dt) {
      let throttle = 0;
      if (what === "brake") speed -= c.brakeDecel * dt;
      else if (what === -1) throttle = CONFIG.engine.cruiseLoad;
      else if (what > 0) {
        throttle = what;
        speed += c.accel * what * dt;
      } else speed -= c.coastDecel * dt;
      speed = Math.min(Math.max(speed, 0), c.maxSpeedKmh / 3.6);
      gearbox.update(dt, speed, throttle, what === "brake");
      sound.update(dt, gearbox.rpm, gearbox.load, speed, true, rough, time);
      time += dt;
    }
  }
  const buffer = await ctx.startRendering();
  (CONFIG.engine as { character: string }).character = was;
  const wav = toWav(buffer.getChannelData(0), rate);
  if (send) await fetch(send + name + ".wav", { method: "POST", body: wav });
  let peak = 0;
  for (const v of buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
  return { name, seconds, peak };
}

function toWav(data: Float32Array, rate: number) {
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const text = (at: number, s: string) => [...s].forEach((ch, i) => out.setUint8(at + i, ch.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + data.length * 2, true);
  text(8, "WAVEfmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, data.length * 2, true);
  // Loudness for listening: the game plays it quieter under everything else
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.89 / peak : 1;
  data.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v * gain)) * 32767, true));
  return new Blob([out.buffer], { type: "audio/wav" });
}
