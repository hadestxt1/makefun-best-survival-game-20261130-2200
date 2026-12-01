// Emberfall Hollow — sounds, synthesised in the browser.
//
// No audio files: every sound is a small WebAudio recipe written for
// this game — the thunk of an axe, a soft pickup chime, fire crackle
// that swells as you near the campfire, and a low duskfang growl when
// one closes in. Sound starts on the first key press or click, as
// browsers require, and M mutes it.

let ctx = null;
let master = null;
let fireGain = null;
let muted = false;
let growlCooldownUntil = 0;

// Sound texture uses its own seeded stream, like everything else here:
// the game ships no unseeded randomness anywhere.
let noiseState = 0x2545f491;
function noiseSample() {
  noiseState = (Math.imul(noiseState, 1103515245) + 12345) >>> 0;
  return (noiseState / 4294967296) * 2 - 1;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startFireLoop();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freqFrom, freqTo, seconds, type, volume) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

function noiseBurst(seconds, volume, lowpassHz) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = noiseSample() * (1 - i / length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpassHz;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
}

export function playChop() {
  noiseBurst(0.09, 0.5, 900);
  tone(140, 70, 0.1, 'triangle', 0.35);
}

export function playRockHit() {
  noiseBurst(0.06, 0.35, 2600);
  tone(420, 240, 0.07, 'square', 0.12);
}

export function playPickup() {
  tone(660, 990, 0.12, 'sine', 0.22);
}

export function playCraft() {
  tone(392, 392, 0.09, 'triangle', 0.25);
  setTimeout(() => tone(587, 587, 0.12, 'triangle', 0.25), 70);
}

export function playEat() {
  tone(300, 180, 0.14, 'sine', 0.3);
  noiseBurst(0.08, 0.15, 1200);
}

export function playBite() {
  tone(180, 60, 0.18, 'sawtooth', 0.3);
  noiseBurst(0.12, 0.3, 700);
}

export function playWolfDown() {
  tone(320, 50, 0.4, 'sawtooth', 0.22);
}

export function playGrowl() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  if (now < growlCooldownUntil) return;
  growlCooldownUntil = now + 2.6;
  tone(82, 58, 0.7, 'sawtooth', 0.16);
  tone(86, 61, 0.7, 'square', 0.07);
}

export function playDawnChime() {
  tone(523, 523, 0.18, 'sine', 0.18);
  setTimeout(() => tone(784, 784, 0.3, 'sine', 0.16), 140);
}

function startFireLoop() {
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = noiseSample();
    last = last * 0.94 + white * 0.06;
    data[i] = last * 2.4;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 480;
  fireGain = ctx.createGain();
  fireGain.gain.value = 0;
  src.connect(filter).connect(fireGain).connect(master);
  src.start();
}

/** Fire crackle follows the wanderer's distance to the nearest fire. */
export function setFireProximity(closeness) {
  if (!ctx || !fireGain) return;
  const target = muted ? 0 : Math.max(0, Math.min(1, closeness)) * 0.4;
  fireGain.gain.setTargetAtTime(target, ctx.currentTime, 0.2);
}
