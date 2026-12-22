import type { Cue } from "@/games/cues";

/**
 * The cabinets' sound, and the shop's own (the cabinets heard from afar, the
 * air of the door), made on the spot with the Web Audio API the way a
 * 16-bit sound chip would: pulse and triangle voices plus noise. No files to
 * download, no licences.
 *
 * Browsers only let a page make sound after a tap or a key: `unlock` is
 * called from those (components/games/useArcadeSound.ts, components/shop-sound.tsx).
 */

let ctx: AudioContext | null = null;
let master: GainNode;
let sfxBus: GainNode;
let musicBus: GainNode;
let noise: AudioBuffer;
let pulse: PeriodicWave;
let muted = false;
/** Effects of the cabinet being played: on their own, and under the playlist (about 7 dB less). */
const FX = 0.85;
const FX_UNDER = 0.38;
let fxLevel = FX;

function build() {
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  const c = new Ctor();
  master = c.createGain();
  master.gain.value = muted ? 0 : 0.8;
  // Keeps a pile-up of hits from distorting.
  const squash = c.createDynamicsCompressor();
  squash.threshold.value = -16;
  squash.ratio.value = 5;
  master.connect(squash).connect(c.destination);
  sfxBus = c.createGain();
  sfxBus.gain.value = fxLevel;
  sfxBus.connect(master);
  musicBus = c.createGain();
  musicBus.gain.value = 0.34;
  musicBus.connect(master);
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  // A 25% pulse: brighter and thinner than a square, the sound of the era.
  const n = 24;
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
  pulse = c.createPeriodicWave(new Float32Array(n), imag);
  return c;
}

export function unlock() {
  ctx ??= build();
  if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
}
export function setMuted(value: boolean) {
  muted = value;
  if (ctx) master.gain.setTargetAtTime(value ? 0 : 0.8, ctx.currentTime, 0.02);
}
/** With the shop's playlist on, the effects stay, further back. */
export function duckEffects(under: boolean) {
  const level = under ? FX_UNDER : FX;
  if (level === fxLevel) return;
  fxLevel = level;
  if (ctx) sfxBus.gain.setTargetAtTime(level, ctx.currentTime, 0.15);
}
/** Nobody at the cabinets: silence, and no battery spent on it. */
export function sleep() {
  playMusic(null);
  setEngine(null);
  setRoom(0, 0);
  setAir(0, 0);
  if (ctx?.state === "running") void ctx.suspend().catch(() => {});
}
/** For the tests. */
export const audioState = () => ({ state: ctx?.state ?? "none", muted, song: song?.id ?? null, engine: engine !== null, far: song?.far ?? false, room: roomLevel, air: airLevel, fx: fxLevel });

// ----------------------------------------------------------------
// Voices
// ----------------------------------------------------------------
type Wave = "pulse" | "square" | "triangle" | "sawtooth" | "sine";

function tone(out: AudioNode, at: number, wave: Wave, from: number, to: number, seconds: number, volume: number, attack = 0.004) {
  const c = ctx!;
  const osc = c.createOscillator();
  if (wave === "pulse") osc.setPeriodicWave(pulse);
  else osc.type = wave;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(volume, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

function hiss(out: AudioNode, at: number, type: BiquadFilterType, from: number, to: number, seconds: number, volume: number, q = 0.8) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(volume, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + seconds + 0.02);
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const run = (at: number, notes: number[], gap: number, seconds: number, volume = 0.3) => notes.forEach((n, i) => tone(sfxBus, at + i * gap, "pulse", hz(n), hz(n), seconds, volume));

const SOUNDS: Record<Cue, (t: number) => void> = {
  move: (t) => tone(sfxBus, t, "pulse", 520, 520, 0.05, 0.22),
  confirm: (t) => run(t, [72, 79, 84], 0.055, 0.14),
  pause: (t) => run(t, [76, 69], 0.08, 0.12),
  round: (t) => run(t, [57, 64, 69], 0.09, 0.26, 0.26),
  go: (t) => {
    tone(sfxBus, t, "pulse", 880, 880, 0.5, 0.36);
    tone(sfxBus, t, "square", 440, 440, 0.5, 0.14);
  },
  win: (t) => run(t, [69, 72, 76, 81, 76, 81, 84], 0.11, 0.3, 0.32),
  lose: (t) => run(t, [69, 67, 64, 60, 57], 0.16, 0.36, 0.28),

  swing: (t) => hiss(sfxBus, t, "bandpass", 900, 2600, 0.09, 0.22, 1.4),
  jump: (t) => tone(sfxBus, t, "pulse", 210, 520, 0.13, 0.16),
  land: (t) => hiss(sfxBus, t, "lowpass", 900, 160, 0.1, 0.9),
  hit: (t) => {
    hiss(sfxBus, t, "bandpass", 1900, 500, 0.09, 0.95);
    tone(sfxBus, t, "square", 210, 70, 0.11, 0.42);
  },
  heavy: (t) => {
    hiss(sfxBus, t, "lowpass", 3800, 260, 0.2, 1);
    tone(sfxBus, t, "square", 170, 42, 0.24, 0.6);
  },
  block: (t) => {
    tone(sfxBus, t, "triangle", 900, 640, 0.07, 0.5);
    hiss(sfxBus, t, "highpass", 3200, 2600, 0.05, 0.25);
  },
  wave: (t) => {
    tone(sfxBus, t, "sawtooth", 180, 900, 0.3, 0.26);
    hiss(sfxBus, t, "bandpass", 500, 3400, 0.34, 0.42, 2);
  },
  rise: (t) => {
    tone(sfxBus, t, "pulse", 260, 1300, 0.26, 0.28);
    hiss(sfxBus, t, "bandpass", 900, 4200, 0.22, 0.3, 1.5);
  },
  rush: (t) => {
    hiss(sfxBus, t, "lowpass", 260, 1500, 0.36, 0.8);
    tone(sfxBus, t, "sawtooth", 70, 150, 0.34, 0.3);
  },
  board: (t) => {
    // Kicked down, then the wheels on the roof.
    tone(sfxBus, t, "square", 320, 150, 0.06, 0.34);
    for (let i = 0; i < 9; i++) hiss(sfxBus, t + 0.05 + i * 0.05, "bandpass", 1300, 1000, 0.035, 0.3, 3);
  },
  ko: (t) => {
    hiss(sfxBus, t, "lowpass", 5200, 90, 0.9, 1);
    tone(sfxBus, t, "square", 240, 28, 0.9, 0.62);
    tone(sfxBus, t + 0.05, "sawtooth", 480, 50, 0.7, 0.22);
  },
  spin: (t) => {
    hiss(sfxBus, t, "bandpass", 700, 1500, 0.12, 0.3, 1.4);
    hiss(sfxBus, t + 0.12, "bandpass", 1300, 3400, 0.14, 0.5, 1.3);
  },
  tired: (t) => run(t, [50, 47], 0.07, 0.09, 0.2),
  uppercut: (t) => {
    hiss(sfxBus, t, "bandpass", 500, 3600, 0.17, 0.5, 1.2);
    tone(sfxBus, t, "triangle", 150, 620, 0.16, 0.3);
  },
  falling: (t) => tone(sfxBus, t, "triangle", 1500, 190, 1.75, 0.4),
  clang: (t) => {
    for (const f of [331, 517, 842, 1290]) tone(sfxBus, t, "square", f, f * 0.985, 0.75, 0.15);
    hiss(sfxBus, t, "bandpass", 2400, 300, 0.35, 1);
  },
  splash: (t) => {
    hiss(sfxBus, t, "lowpass", 5200, 240, 0.95, 1);
    tone(sfxBus, t, "sine", 190, 45, 0.3, 0.6);
    // Bubbles coming up
    for (let i = 0; i < 6; i++) tone(sfxBus, t + 0.55 + i * 0.09, "sine", 240 + i * 45, 520 + i * 60, 0.07, 0.2);
  },

  count: (t) => tone(sfxBus, t, "pulse", 440, 440, 0.2, 0.34),
  nitro: (t) => {
    hiss(sfxBus, t, "bandpass", 500, 4600, 1.1, 0.6, 1.2);
    tone(sfxBus, t, "sawtooth", 110, 440, 0.9, 0.2);
  },
  crash: (t) => {
    hiss(sfxBus, t, "lowpass", 4200, 180, 0.28, 1);
    tone(sfxBus, t, "square", 140, 48, 0.2, 0.44);
  },
  lap: (t) => run(t, [76, 81], 0.1, 0.26),
  finish: (t) => run(t, [72, 76, 79, 84, 79, 84, 88], 0.1, 0.32, 0.32),
};

export function play(cue: Cue) {
  if (!ctx || muted || ctx.state !== "running") return;
  SOUNDS[cue](ctx.currentTime + 0.002);
}

// ----------------------------------------------------------------
// The engine: one running note that follows the speed
// ----------------------------------------------------------------
let engine: { a: OscillatorNode; b: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
/** Five gears: the note climbs and drops back with each change. */
const GEARS = 5;

/** `speed` 0–1, null for silence. */
export function setEngine(speed: number | null, boost = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (speed === null) {
    if (!engine) return;
    const { a, b, gain } = engine;
    gain.gain.setTargetAtTime(0, t, 0.05);
    a.stop(t + 0.3);
    b.stop(t + 0.3);
    engine = null;
    return;
  }
  if (!engine) {
    const [a, b] = [ctx.createOscillator(), ctx.createOscillator()];
    a.type = "sawtooth";
    b.type = "square";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    const gain = ctx.createGain();
    gain.gain.value = 0;
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain).connect(sfxBus);
    a.start();
    b.start();
    engine = { a, b, filter, gain };
  }
  const gear = Math.min(GEARS - 1, Math.floor(speed * GEARS));
  const revs = speed * GEARS - gear;
  const f = 42 + gear * 9 + revs * 40 + (boost ? 22 : 0);
  engine.a.frequency.setTargetAtTime(f, t, 0.05);
  engine.b.frequency.setTargetAtTime(f * 0.502, t, 0.05);
  engine.filter.frequency.setTargetAtTime(260 + speed * 900 + (boost ? 700 : 0), t, 0.08);
  engine.gain.gain.setTargetAtTime(0.045 + speed * 0.03, t, 0.08);
}

// ----------------------------------------------------------------
// Music: a 16-step sequencer. One token per eighth note in the lead:
// a note, "-" to hold it, "." for silence.
// ----------------------------------------------------------------
type SongId = "rumble" | "drive";
type Song = { bpm: number; chords: [root: number, minor: boolean][]; lead: string; drive: boolean };
const SONGS: Record<SongId, Song> = {
  rumble: {
    bpm: 138,
    drive: false,
    chords: [[45, true], [45, true], [41, false], [43, false], [45, true], [45, true], [38, true], [40, false]],
    lead: `a4 - c5 d5 e5 - d5 c5  a4 - g4 a4 - - . .  f4 - a4 c5 d5 - c5 a4  b4 - g4 b4 d5 - - .
           e5 - e5 d5 c5 - d5 e5  g5 - e5 - d5 c5 a4 .  d5 - f5 e5 d5 - c5 d5  e5 - g#4 b4 e5 - - .`,
  },
  drive: {
    bpm: 112,
    drive: true,
    chords: [[40, true], [36, false], [43, false], [38, false], [40, true], [36, false], [43, false], [38, false]],
    lead: `b4 - - - e5 - d5 -  c5 - - - g4 - - -  b4 - - - d5 - b4 -  a4 - - - - - f#4 a4
           b4 - - - g5 - f#5 -  e5 - - - c5 - - -  d5 - - - b4 - d5 -  f#5 - - - - - . .`,
  },
};
const NOTE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** "g#4" → [midi note, eighths held], or null for a hold or a rest. */
function score(lead: string) {
  const tokens = lead.trim().split(/\s+/);
  return tokens.map((tok, i) => {
    if (tok === "-" || tok === ".") return null;
    let held = 1;
    while (tokens[i + held] === "-") held++;
    return [12 * (Number(tok.at(-1)) + 1) + NOTE[tok[0]] + (tok[1] === "#" ? 1 : 0), held] as const;
  });
}

let song: { id: SongId; far: boolean; out: AudioNode; timer: number; step: number; next: number; lead: ReturnType<typeof score> } | null = null;

/** `far`: as it is heard from the shop floor (setRoom). */
export function playMusic(id: SongId | null, far = false) {
  if ((song?.id === id && song?.far === far) || (!song && !id)) return;
  if (song) window.clearInterval(song.timer);
  song = null;
  if (!id || !ctx) return;
  song = { id, far, out: far ? farAway().input : musicBus, step: 0, next: ctx.currentTime + 0.08, lead: score(SONGS[id].lead), timer: window.setInterval(schedule, 40) };
}

function schedule() {
  if (!song || !ctx || ctx.state !== "running") return;
  const s = SONGS[song.id];
  const sixteenth = 60 / s.bpm / 4;
  // After a pause, carry on from now instead of catching up.
  if (song.next < ctx.currentTime - 0.1) song.next = ctx.currentTime + 0.05;
  while (song.next < ctx.currentTime + 0.16) {
    beat(s, song.step, song.next, sixteenth);
    song.step = (song.step + 1) % (song.lead.length * 2 * 2);
    song.next += sixteenth;
  }
}

function beat(s: Song, step: number, t: number, len: number) {
  const { lead, out } = song!;
  const total = lead.length * 2;
  const at = step % total;
  const [root, minor] = s.chords[Math.floor(at / 16) % s.chords.length];
  const pos = at % 16;
  const chord = [0, minor ? 3 : 4, 7, 12];
  // The first time round leaves the lead out: a longer loop, and room to breathe.
  if (step >= total && at % 2 === 0) {
    const note = lead[at / 2];
    if (note) {
      const seconds = note[1] * len * 2 * 0.95;
      tone(out, t, "pulse", hz(note[0]), hz(note[0]), seconds, 0.5, 0.01);
      tone(out, t + len * 1.5, "pulse", hz(note[0]), hz(note[0]), seconds, 0.13, 0.01);
    }
  }
  tone(out, t, "triangle", hz(root + 24 + chord[[0, 1, 2, 3, 2, 1, 0, 2][at % 8]] + (s.drive ? 0 : 12)), hz(root + 24 + chord[[0, 1, 2, 3, 2, 1, 0, 2][at % 8]] + (s.drive ? 0 : 12)), len * 1.4, 0.3);
  // Bass: straight and pumping on the road, syncopated on the roof.
  if (s.drive ? pos % 2 === 0 : [0, 3, 6, 8, 11, 14].includes(pos)) {
    const f = hz(root + (!s.drive && pos === 14 ? 7 : 0));
    tone(out, t, "sawtooth", f, f, len * 1.7, s.drive && pos % 4 === 0 ? 0.3 : 0.5);
  }
  if (s.drive ? pos % 4 === 0 : pos === 0 || pos === 6 || pos === 8) tone(out, t, "sine", 150, 42, 0.16, 1.2);
  if (pos === 4 || pos === 12) {
    hiss(out, t, "bandpass", 1900, 1300, 0.15, 0.7);
    tone(out, t, "triangle", 230, 150, 0.08, 0.5);
  }
  if (pos % 2 === 0) hiss(out, t, "highpass", 8000, 7000, pos % 4 === 2 ? 0.07 : 0.03, 0.22);
}

// ----------------------------------------------------------------
// The shop: the cabinets from across the room, and the air of the door
// ----------------------------------------------------------------
let room: { input: GainNode; level: GainNode; pan: StereoPannerNode } | null = null;
let roomLevel = 0;
/** Walls and distance: the top end goes first. */
function farAway() {
  if (room) return room;
  const c = ctx!;
  const input = c.createGain();
  input.gain.value = 0.34;
  const walls = c.createBiquadFilter();
  walls.type = "lowpass";
  walls.frequency.value = 1300;
  walls.Q.value = 0.4;
  const level = c.createGain();
  level.gain.value = 0;
  const pan = c.createStereoPanner();
  input.connect(walls).connect(level).connect(pan).connect(master);
  return (room = { input, level, pan });
}
/** How loud the cabinets are from here (0–1), and on which side (-1 left … 1 right). */
export function setRoom(level: number, pan: number) {
  roomLevel = level;
  if (!ctx || (!room && level === 0)) return;
  const r = farAway();
  r.level.gain.setTargetAtTime(level, ctx.currentTime, 0.35);
  r.pan.pan.setTargetAtTime(pan, ctx.currentTime, 0.35);
}
/** Something happening on a cabinet nobody is playing. */
export function playFar(cue: Cue) {
  if (!ctx || muted || ctx.state !== "running" || roomLevel === 0) return;
  // The same sound, sent the long way round.
  const near = sfxBus;
  sfxBus = farAway().input;
  SOUNDS[cue](ctx.currentTime + 0.002);
  sfxBus = near;
}

let air: { filter: BiquadFilterNode; gain: GainNode } | null = null;
let airLevel = 0;
/** Air moving through the doorway: `level` 0–1, `rush` 0–1 opens its colour. */
export function setAir(level: number, rush: number) {
  airLevel = level;
  if (!ctx || (!air && level === 0)) return;
  if (!air) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.7;
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(master);
    src.start();
    air = { filter, gain };
  }
  air.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.22);
  air.filter.frequency.setTargetAtTime(260 + rush * 520, ctx.currentTime, 0.18);
}
/** The leaves meeting their frame: felt more than heard. */
export function doorShut(level = 1) {
  if (!ctx || muted || ctx.state !== "running") return;
  const t = ctx.currentTime + 0.002;
  hiss(master, t, "lowpass", 320, 90, 0.18, 0.07 * level);
  tone(master, t, "sine", 80, 46, 0.2, 0.05 * level, 0.015);
}
