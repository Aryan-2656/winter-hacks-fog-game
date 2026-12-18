// Small sounds from inside the car, made in code so we don't need files yet.
let ctx: AudioContext | null = null;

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
