/**
 * `SoundPlayer` on the Web Audio API. Every sound is synthesized when it
 * plays, from oscillators, filtered noise and envelopes: no audio files.
 *
 * Signal path: voice → its gain and pan → layer (dry + small reverb) →
 * compressor → master volume → speakers. `silence()` fades the current layer
 * out and starts a fresh one, so whatever is ringing stops without clicks.
 *
 * Browsers only let audio start after a user gesture. When the page already
 * has one (opened from a link on the site) the AudioContext starts at once;
 * otherwise it is created on the first click or key press, and sounds before
 * that are skipped (rather than piling up and all firing at once).
 */
import type { SoundPlayer } from "../application/ports";
import { PENTATONIC, scaleStep, type SoundName, type SoundOptions } from "../domain/sound";

/** Voices ringing at once; further sounds are skipped until some end. */
const MAX_VOICES = 48;
/** Shortest time between two starts of the same sound, so very fast playback becomes a texture, not a roar. */
const MIN_GAP = 0.028;
/** Time constant (seconds) of the fade used by `silence()` and volume changes. */
const FADE = 0.025;
/** Scheduling lookahead, so envelopes never start in the past. */
const LOOKAHEAD = 0.005;
const REVERB_SEND = 0.22;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const semitones = (n: number) => 2 ** (n / 12);
/** F#5: every tonal sound is built on F#, so `pitch` values from `scaleStep` stay in F# major pentatonic. */
const F_SHARP = 739.99;
/** `F_SHARP` this many octaves up (negative: down). */
const fSharp = (octaves: number) => F_SHARP * 2 ** octaves;

/**
 * Second note of a coin whose first note is `pitch`: two scale degrees up
 * (F#->A#, G#->C#, A#->D#, C#->F#, D#->G#), a fourth for pitches off the scale.
 */
function coinInterval(pitch: number): number {
  const octave = Math.floor(pitch / 12);
  const index = (PENTATONIC as readonly number[]).indexOf(pitch - 12 * octave);
  if (index === -1) return 5;
  return scaleStep(index + octave * PENTATONIC.length + 2) - pitch;
}

interface Layer {
  input: GainNode;
  output: GainNode;
}

interface Engine {
  ctx: AudioContext;
  compressor: DynamicsCompressorNode;
  master: GainNode;
  noise: AudioBuffer;
  impulse: AudioBuffer;
  layer: Layer;
}

/** What a sound recipe gets: where to connect, when to start, and its options. */
interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  t: number;
  noise: AudioBuffer;
  pitch: number;
  duration: number | undefined;
}

// --- building blocks -----------------------------------------------------------

/** Attack to `peak`, then exponential decay to silence. */
function envelope(ctx: AudioContext, dest: AudioNode, t: number, attack: number, peak: number, decay: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  gain.connect(dest);
  return gain;
}

/** One oscillator through its own envelope. */
function tone(
  v: Voice,
  type: OscillatorType,
  freq: number,
  attack: number,
  peak: number,
  decay: number,
  start = v.t,
  dest = v.out,
): OscillatorNode {
  const osc = v.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  osc.connect(envelope(v.ctx, dest, start, attack, peak, decay));
  osc.start(start);
  osc.stop(start + attack + decay + 0.05);
  return osc;
}

/** White noise through a filter and an envelope. */
function noise(
  v: Voice,
  type: BiquadFilterType,
  freq: number,
  q: number,
  attack: number,
  peak: number,
  decay: number,
  start = v.t,
): BiquadFilterNode {
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  src.loop = true;
  const filter = v.ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(freq, start);
  filter.Q.value = q;
  src.connect(filter).connect(envelope(v.ctx, v.out, start, attack, peak, decay));
  src.start(start, Math.random() * 0.5);
  src.stop(start + attack + decay + 0.05);
  return filter;
}

/** A bell-ish note: triangle body plus shimmer one and two octaves up (both still in key). */
function chime(v: Voice, freq: number, start: number, peak: number, decay: number, dest = v.out) {
  tone(v, "triangle", freq, 0.002, peak, decay, start, dest);
  tone(v, "sine", freq * 2, 0.002, peak * 0.35, decay * 0.7, start, dest);
  tone(v, "sine", freq * 4, 0.001, peak * 0.08, decay * 0.3, start, dest);
}

/** The two-note coin chime, starting `pitch` semitones above F#5 and climbing two scale degrees. */
function coinAt(v: Voice, pitch: number, start: number, gain: number, dest = v.out) {
  const freq = F_SHARP * semitones(pitch);
  chime(v, freq, start, 0.22 * gain, 0.07, dest);
  chime(v, freq * semitones(coinInterval(pitch)), start + 0.065, 0.22 * gain, 0.42, dest);
}

// --- recipes (each returns how long it rings, in seconds) ---------------------------

const RECIPES: Record<SoundName, (v: Voice) => number> = {
  pop(v) {
    const r = semitones(v.pitch);
    // Glides two octaves, F#4 to F#6 (shifted by `pitch`), so it starts and lands in key.
    const osc = tone(v, "sine", fSharp(-1) * r, 0.002, 0.55, 0.09);
    osc.frequency.exponentialRampToValueAtTime(fSharp(1) * r, v.t + 0.05);
    noise(v, "highpass", 2500, 0.7, 0.001, 0.12, 0.015);
    return 0.15;
  },

  tick(v) {
    const r = semitones(v.pitch);
    noise(v, "bandpass", 3800 * r, 4, 0.001, 0.6, 0.03);
    tone(v, "square", fSharp(1) * r, 0.001, 0.05, 0.012);
    tone(v, "sine", fSharp(-2) * r, 0.001, 0.3, 0.04);
    return 0.08;
  },

  coin(v) {
    coinAt(v, v.pitch, v.t, 1);
    return 0.6;
  },

  ding(v) {
    // FM bell: a modulator 3.5× the carrier, its depth dying out like a struck bar.
    const f = F_SHARP * semitones(v.pitch);
    const carrier = v.ctx.createOscillator();
    carrier.frequency.setValueAtTime(f, v.t);
    const mod = v.ctx.createOscillator();
    mod.frequency.setValueAtTime(f * 3.5, v.t);
    const depth = v.ctx.createGain();
    depth.gain.setValueAtTime(f * 2.2, v.t);
    depth.gain.exponentialRampToValueAtTime(f * 0.05, v.t + 0.8);
    mod.connect(depth).connect(carrier.frequency);
    carrier.connect(envelope(v.ctx, v.out, v.t, 0.004, 0.28, 1.3));
    for (const osc of [carrier, mod]) {
      osc.start(v.t);
      osc.stop(v.t + 1.4);
    }
    tone(v, "sine", f * 2, 0.002, 0.08, 0.5);
    return 1.5;
  },

  lock(v) {
    const d = clamp(v.duration ?? 0.4, 0.1, 2);
    const r = semitones(v.pitch);
    const hit = v.t + d;

    // Reverse cymbal: brightening noise that swells exponentially and is cut
    // dead on the hit, plus a chirp gliding up into it.
    const src = v.ctx.createBufferSource();
    src.buffer = v.noise;
    src.loop = true;
    const hiss = v.ctx.createBiquadFilter();
    hiss.type = "highpass";
    hiss.frequency.setValueAtTime(1800, v.t);
    hiss.frequency.exponentialRampToValueAtTime(6500, hit);
    const swell = v.ctx.createGain();
    swell.gain.setValueAtTime(0.0001, v.t);
    swell.gain.exponentialRampToValueAtTime(0.55, hit);
    swell.gain.linearRampToValueAtTime(0, hit + 0.012);
    src.connect(hiss).connect(swell).connect(v.out);
    src.start(v.t, Math.random() * 0.5);
    src.stop(hit + 0.05);

    const chirp = v.ctx.createOscillator();
    // C#4 up to C#7: starts and lands on the scale's fifth.
    chirp.frequency.setValueAtTime(F_SHARP * semitones(-17) * r, v.t);
    chirp.frequency.exponentialRampToValueAtTime(F_SHARP * semitones(19) * r, hit);
    const chirpGain = v.ctx.createGain();
    chirpGain.gain.setValueAtTime(0.0001, v.t);
    chirpGain.gain.exponentialRampToValueAtTime(0.09, hit);
    chirpGain.gain.linearRampToValueAtTime(0, hit + 0.01);
    chirp.connect(chirpGain).connect(v.out);
    chirp.start(v.t);
    chirp.stop(hit + 0.05);

    // The snap: sub thump, a click and a low F# power-chord stab (F#3 C#4 F#4)...
    const thump = tone(v, "sine", fSharp(-2) * r, 0.002, 0.7, 0.35, hit);
    thump.frequency.exponentialRampToValueAtTime(fSharp(-4) * r, hit + 0.15);
    noise(v, "bandpass", 1800, 1, 0.001, 0.5, 0.04, hit);
    for (const step of [0, 7, 12]) tone(v, "triangle", fSharp(-2) * semitones(step) * r, 0.003, 0.09, 0.5, hit);

    // ...and a metallic "shing" on A#6: inharmonic FM, slightly detuned left and right.
    for (const [side, detune] of [[-0.6, 0.997], [0.6, 1.003]] as const) {
      const pan = v.ctx.createStereoPanner();
      pan.pan.value = side;
      pan.connect(v.out);
      const f = F_SHARP * semitones(16) * r * detune;
      const carrier = v.ctx.createOscillator();
      carrier.frequency.setValueAtTime(f, hit);
      const mod = v.ctx.createOscillator();
      mod.frequency.setValueAtTime(f * 1.41, hit);
      const depth = v.ctx.createGain();
      depth.gain.setValueAtTime(f * 1.2, hit);
      depth.gain.exponentialRampToValueAtTime(f * 0.02, hit + 0.6);
      mod.connect(depth).connect(carrier.frequency);
      carrier.connect(envelope(v.ctx, pan, hit, 0.002, 0.11, 0.9));
      for (const osc of [carrier, mod]) {
        osc.start(hit);
        osc.stop(hit + 1);
      }
    }
    return d + 1.05;
  },

  whoosh(v) {
    const d = clamp(v.duration ?? 0.5, 0.15, 3);
    const pan = v.ctx.createStereoPanner();
    pan.pan.setValueAtTime(-0.7, v.t);
    pan.pan.linearRampToValueAtTime(0.7, v.t + d);
    pan.connect(v.out);

    const src = v.ctx.createBufferSource();
    src.buffer = v.noise;
    src.loop = true;
    const filter = v.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(350, v.t);
    filter.frequency.exponentialRampToValueAtTime(3800, v.t + d * 0.55);
    filter.frequency.exponentialRampToValueAtTime(900, v.t + d);
    const gain = v.ctx.createGain();
    gain.gain.setValueAtTime(0, v.t);
    gain.gain.linearRampToValueAtTime(0.7, v.t + d * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, v.t + d);
    src.connect(filter).connect(gain).connect(pan);
    src.start(v.t, Math.random() * 0.5);
    src.stop(v.t + d + 0.05);
    return d + 0.05;
  },

  riser(v) {
    const d = clamp(v.duration ?? 1.5, 0.3, 6);
    const r = semitones(v.pitch);
    const end = v.t + d;

    // Two detuned saws sweeping up three octaves (F#2 to F#5) behind an opening filter.
    const filter = v.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(500, v.t);
    filter.frequency.exponentialRampToValueAtTime(7000, end);
    const gain = v.ctx.createGain();
    gain.gain.setValueAtTime(0, v.t);
    gain.gain.linearRampToValueAtTime(0.09, end);
    gain.gain.linearRampToValueAtTime(0, end + 0.06);
    filter.connect(gain).connect(v.out);
    // ±5 cents of chorus: wide, but still in tune.
    for (const detune of [0.997, 1.003]) {
      const saw = v.ctx.createOscillator();
      saw.type = "sawtooth";
      saw.frequency.setValueAtTime(fSharp(-3) * r * detune, v.t);
      saw.frequency.exponentialRampToValueAtTime(fSharp(0) * r * detune, end);
      saw.connect(filter);
      saw.start(v.t);
      saw.stop(end + 0.1);
    }

    // Air on top, brightening with the sweep.
    const src = v.ctx.createBufferSource();
    src.buffer = v.noise;
    src.loop = true;
    const hiss = v.ctx.createBiquadFilter();
    hiss.type = "highpass";
    hiss.frequency.setValueAtTime(900, v.t);
    hiss.frequency.exponentialRampToValueAtTime(7000, end);
    const air = v.ctx.createGain();
    air.gain.setValueAtTime(0, v.t);
    air.gain.linearRampToValueAtTime(0.18, end);
    air.gain.linearRampToValueAtTime(0, end + 0.05);
    src.connect(hiss).connect(air).connect(v.out);
    src.start(v.t, Math.random() * 0.5);
    src.stop(end + 0.1);
    return d + 0.15;
  },

  boom(v) {
    const r = semitones(v.pitch);
    // Both drop onto F#1, the root under everything else.
    const sub = tone(v, "sine", fSharp(-2) * r, 0.004, 0.95, 1.1);
    sub.frequency.exponentialRampToValueAtTime(fSharp(-4) * r, v.t + 0.45);
    const thump = tone(v, "triangle", fSharp(-3) * r, 0.002, 0.4, 0.35);
    thump.frequency.exponentialRampToValueAtTime(fSharp(-4) * r, v.t + 0.2);
    const impact = noise(v, "lowpass", 1200, 0.8, 0.002, 0.6, 0.3);
    impact.frequency.exponentialRampToValueAtTime(200, v.t + 0.3);
    return 1.3;
  },

  jackpot(v) {
    const base = F_SHARP * semitones(v.pitch);
    // F# major arpeggio from A#4 to A#6, then the chord held (F#5 A#5 C#6 F#6).
    const arp = [-8, -5, 0, 4, 7, 12, 16];
    arp.forEach((step, i) => chime(v, base * semitones(step), v.t + i * 0.055, 0.16, 0.35));
    const chordAt = v.t + arp.length * 0.055;
    for (const step of [0, 4, 7, 12]) {
      const osc = tone(v, "sine", base * semitones(step), 0.01, 0.07, 1.6, chordAt);
      osc.detune.setValueAtTime(0, chordAt);
      osc.detune.linearRampToValueAtTime(8, chordAt + 1.6);
    }
    // Shower of coins scattered across the stereo field.
    const coins = 16;
    for (let i = 0; i < coins; i++) {
      const pan = v.ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(v.out);
      const at = v.t + 0.25 + Math.random() * 1.5;
      // Any of the scale's first 8 degrees (F#5 to C#7): random, but always in key.
      const step = scaleStep(Math.floor(Math.random() * 8));
      coinAt(v, step + v.pitch, at, 0.55 * (1 - i / (coins * 1.4)), pan);
    }
    return 2.4;
  },
};

// --- engine ------------------------------------------------------------------------

function whiteNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Decaying stereo noise: a small, bright room for the reverb. */
function roomImpulse(ctx: AudioContext, seconds = 1.6, decay = 3.2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

function createLayer(ctx: AudioContext, impulse: AudioBuffer, dest: AudioNode): Layer {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const send = ctx.createGain();
  send.gain.value = REVERB_SEND;
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  input.connect(output);
  input.connect(send).connect(reverb).connect(output);
  output.connect(dest);
  return { input, output };
}

export function createWebAudioSound(): SoundPlayer {
  let engine: Engine | undefined;
  let volume = 0.6;
  let muted = false;
  let voices = 0;
  const lastStart = new Map<SoundName, number>();

  /** Perceived loudness grows roughly with the square of the gain. */
  const masterGain = () => (muted ? 0 : volume * volume);

  function createEngine(): Engine | undefined {
    const AudioContextClass = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return undefined;
    const ctx = new AudioContextClass();
    const master = ctx.createGain();
    master.gain.value = masterGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.15;
    compressor.connect(master).connect(ctx.destination);
    const impulse = roomImpulse(ctx);
    return {
      ctx,
      compressor,
      master,
      noise: whiteNoise(ctx),
      impulse,
      layer: createLayer(ctx, impulse, compressor),
    };
  }

  let unlocked = false;
  const unlockListeners: (() => void)[] = [];
  const gestures = ["pointerdown", "keydown", "touchend"] as const;

  function markUnlocked() {
    if (unlocked) return;
    unlocked = true;
    for (const type of gestures) window.removeEventListener(type, unlock, true);
    for (const listener of unlockListeners.splice(0)) listener();
  }

  function unlock() {
    engine ??= createEngine();
    // No Web Audio at all: nothing to wait for (every sound is just skipped).
    if (!engine || engine.ctx.state === "running") return markUnlocked();
    void engine.ctx.resume().then(() => {
      if (engine?.ctx.state === "running") markUnlocked();
    });
  }

  for (const type of gestures) window.addEventListener(type, unlock, { capture: true, passive: true });

  // When the page may already play audio (e.g. it was opened from a link on
  // this site, which carries the click over), start now instead of waiting
  // for a gesture that may only come when the animation is over. Otherwise
  // wait: creating the context early would only leave it suspended (and make
  // Chrome log a warning).
  const nav = navigator as Navigator & {
    getAutoplayPolicy?(type: "audiocontext"): "allowed" | "allowed-muted" | "disallowed";
    userActivation?: { hasBeenActive: boolean };
  };
  if (nav.getAutoplayPolicy?.("audiocontext") === "allowed" || nav.userActivation?.hasBeenActive) unlock();

  return {
    play(name, options: SoundOptions = {}) {
      if (!engine || engine.ctx.state !== "running" || masterGain() === 0) return;
      if (voices >= MAX_VOICES) return;
      const { ctx, layer, noise: noiseBuffer } = engine;
      const now = ctx.currentTime;
      if (now - (lastStart.get(name) ?? -Infinity) < MIN_GAP) return;
      lastStart.set(name, now);

      const level = ctx.createGain();
      level.gain.value = clamp(options.gain ?? 1, 0, 2);
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(options.pan ?? 0, -1, 1);
      level.connect(pan).connect(layer.input);

      const length = RECIPES[name]({
        ctx,
        out: level,
        t: now + LOOKAHEAD,
        noise: noiseBuffer,
        pitch: options.pitch ?? 0,
        duration: options.duration,
      });
      voices++;
      setTimeout(() => {
        voices--;
        pan.disconnect();
      }, (length + 0.25) * 1000);
    },

    silence() {
      if (!engine) return;
      const { ctx, layer } = engine;
      layer.output.gain.setTargetAtTime(0, ctx.currentTime, FADE);
      setTimeout(() => layer.output.disconnect(), 400);
      engine.layer = createLayer(ctx, engine.impulse, engine.compressor);
    },

    setVolume(next) {
      volume = clamp(next, 0, 1);
      engine?.master.gain.setTargetAtTime(masterGain(), engine.ctx.currentTime, FADE);
    },

    setMuted(next) {
      muted = next;
      engine?.master.gain.setTargetAtTime(masterGain(), engine.ctx.currentTime, FADE);
    },

    isUnlocked: () => unlocked,

    onUnlock(listener) {
      if (unlocked) listener();
      else unlockListeners.push(listener);
    },
  };
}
