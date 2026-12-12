// Synthesised sound effects with Web Audio — no audio files, no network.
let context = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    context = new AudioCtor();
  }
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, seconds, type = "sine", gain = 0.08, delay = 0, slideTo = null) {
  const ctx = ensureContext();
  if (!ctx || muted) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + seconds);
  amp.gain.setValueAtTime(gain, at);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(amp).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

export function playEvent(type) {
  if (muted) return;
  if (type === "gem") tone(1180, 0.12, "triangle", 0.06);
  else if (type === "key") { tone(880, 0.14, "triangle", 0.08); tone(1320, 0.2, "triangle", 0.08, 0.1); }
  else if (type === "door") { tone(220, 0.3, "square", 0.045, 0, 330); tone(660, 0.22, "triangle", 0.07, 0.16); }
  else if (type === "locked") tone(180, 0.16, "square", 0.05);
  else if (type === "bump") tone(140, 0.07, "sine", 0.035);
  else if (type === "powerup") { tone(740, 0.12, "triangle", 0.07); tone(1108, 0.18, "triangle", 0.07, 0.09); }
  else if (type === "hint") tone(990, 0.16, "sine", 0.06);
  else if (type === "hurt") tone(320, 0.3, "sawtooth", 0.06, 0, 120);
  else if (type === "shield") tone(520, 0.2, "triangle", 0.08, 0, 780);
  else if (type === "win") [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, "triangle", 0.09, i * 0.13));
  else if (type === "lose") [392, 330, 262].forEach((f, i) => tone(f, 0.36, "triangle", 0.08, i * 0.16));
  else if (type === "click") tone(660, 0.07, "triangle", 0.05);
}
