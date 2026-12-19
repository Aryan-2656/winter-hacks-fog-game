// Small sounds from inside the car, made in code so we don't need files yet.
let ctx: AudioContext | null = null;

export function audioContext() {
  return context();
}

function context() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null; // no audio available: the game works without it
  }
}

// A short dry click: a switch, or one beat of the indicator relay.
export function click(volume = 0.12, pitch = 1800) {
  const c = context();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "square";
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.5, now + 0.02);
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
  osc.connect(gain).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

// A car horn, two tones together, from outside. For a driver who has seen you too late.
export function horn(volume = 0.12, seconds = 0.55) {
  const c = context();
  if (!c) return;
  const now = c.currentTime;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
  gain.gain.setValueAtTime(volume, now + seconds - 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1600;
  gain.connect(filter).connect(c.destination);
  for (const hz of [415, 523]) {
    const osc = c.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = hz;
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + seconds + 0.05);
  }
}

// A suspension thump: a wheel dropping into a pothole. A low knock with a short rattle of noise.
export function thump(volume = 0.25) {
  const c = context();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(95, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
  const gain = c.createGain();
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  osc.connect(gain).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.2);
  // The rattle: a burst of low noise
  const len = Math.floor(c.sampleRate * 0.09);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const noise = c.createBufferSource();
  noise.buffer = buf;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 500;
  const ng = c.createGain();
  ng.gain.value = volume * 0.5;
  noise.connect(lp).connect(ng).connect(c.destination);
  noise.start(now);
}
