// Spill's sound. Every note and effect is made here at run time with the Web Audio API:
// no audio files, no samples, no network. If audio is missing or blocked, every call does nothing.

export type SfxName =
  | 'tap' // soft UI click for buttons
  | 'napkin' // a napkin dropped on a tile
  | 'lift' // a napkin picked up
  | 'nope' // a fifth napkin refused
  | 'paw' // the cat's paw swipes in
  | 'cupTip' // the cup knocked over
  | 'meow' // a short, cheeky "mrrow"
  | 'pour' // coffee starts to run
  | 'glug' // one spread step; `n` is the step number
  | 'itemLost' // a small item gets wet
  | 'laptopLost' // the laptop gets wet
  | 'tick' // one saved item; `n` is 0 to 3
  | 'spotless' // everything saved
  | 'hiss' // the furious cat
  | 'fine' // partly saved
  | 'totalLoss' // nothing saved
  | 'purr' // the pleased cat
  | 'unlock'; // the next desk opens

export type Mood = 'desk' | 'spill' | 'calm';

type Ctx = BaseAudioContext;

// ---------------------------------------------------------------------------------------------
// Building blocks. Each voice has an attack of at least 3 ms, a smooth release, and frees its
// nodes when its source ends.

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

function release(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  source.onended = () => {
    for (const node of nodes) node.disconnect();
  };
}

/** Silence, up to `peak` in `a` seconds, held for `hold`, then an exponential fall over `r`. Returns the end time. */
function shape(gain: AudioParam, t: number, peak: number, a: number, hold: number, r: number): number {
  const top = t + Math.max(0.003, a);
  gain.setValueAtTime(0, t);
  gain.linearRampToValueAtTime(peak, top);
  if (hold > 0) gain.setValueAtTime(peak, top + hold);
  gain.exponentialRampToValueAtTime(0.0001, top + hold + r);
  return top + hold + r;
}

/** A slow oscillator that pushes `target` up and down by `depth`. */
function wobble(ctx: Ctx, target: AudioParam, t: number, end: number, rate: number, depth: number, type: OscillatorType = 'sine'): [OscillatorNode, GainNode] {
  const osc = ctx.createOscillator();
  const amount = ctx.createGain();
  osc.type = type;
  osc.frequency.value = rate;
  amount.gain.value = depth;
  osc.connect(amount);
  amount.connect(target);
  osc.start(t);
  osc.stop(end + 0.02);
  return [osc, amount];
}

let noiseBuffer: AudioBuffer | null = null;
/** Looping white noise. The caller starts and stops it. */
function noiseSource(ctx: Ctx): AudioBufferSourceNode {
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    const length = Math.floor(ctx.sampleRate * 1.5);
    noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let seed = 20261208;
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  return source;
}

interface Tone {
  type?: OscillatorType;
  /** Hz at the start. */
  f: number;
  /** Hz reached after `glide` seconds (the whole note when `glide` is left out). */
  to?: number;
  glide?: number;
  peak: number;
  a?: number;
  hold?: number;
  r: number;
  /** Low-pass cutoff in Hz. Every square and sawtooth gets one. */
  lp?: number;
  /** Vibrato: rate in Hz, depth in Hz. */
  vib?: readonly [number, number];
}

function tone(ctx: Ctx, out: AudioNode, t: number, s: Tone): void {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const nodes: AudioNode[] = [osc, amp];
  osc.type = s.type ?? 'sine';
  osc.frequency.setValueAtTime(s.f, t);
  const end = shape(amp.gain, t, s.peak, s.a ?? 0.004, s.hold ?? 0, s.r);
  if (s.to !== undefined) osc.frequency.exponentialRampToValueAtTime(s.to, t + (s.glide ?? end - t));
  if (s.vib) nodes.push(...wobble(ctx, osc.frequency, t, end, s.vib[0], s.vib[1]));
  if (s.lp !== undefined) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = s.lp;
    lp.Q.value = 0.7;
    osc.connect(lp);
    lp.connect(amp);
    nodes.push(lp);
  } else {
    osc.connect(amp);
  }
  amp.connect(out);
  osc.start(t);
  osc.stop(end + 0.02);
  release(osc, nodes);
}

interface Noise {
  /** Filter type, band-pass when left out. */
  kind?: BiquadFilterType;
  /** Filter frequency at the start, and at the end when `to` is given. */
  f: number;
  to?: number;
  q?: number;
  peak: number;
  a?: number;
  hold?: number;
  r: number;
  /** Wobble of the filter frequency: rate in Hz, depth in Hz. */
  wob?: readonly [number, number];
}

function noise(ctx: Ctx, out: AudioNode, t: number, s: Noise): void {
  const source = noiseSource(ctx);
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  const nodes: AudioNode[] = [source, filter, amp];
  filter.type = s.kind ?? 'bandpass';
  filter.frequency.setValueAtTime(s.f, t);
  filter.Q.value = s.q ?? 1;
  const end = shape(amp.gain, t, s.peak, s.a ?? 0.005, s.hold ?? 0, s.r);
  if (s.to !== undefined) filter.frequency.exponentialRampToValueAtTime(s.to, end);
  if (s.wob) nodes.push(...wobble(ctx, filter.frequency, t, end, s.wob[0], s.wob[1]));
  source.connect(filter);
  filter.connect(amp);
  amp.connect(out);
  // A different stretch of the noise for each start time, so no two brushes sound the same.
  source.start(t, (t * 0.618) % 1);
  source.stop(end + 0.02);
  release(source, nodes);
}

// ---------------------------------------------------------------------------------------------
// The effects. Short, soft and comic rather than real.

/** One ceramic knock: three partials that do not line up, so it rings like a cup and not a bell. */
function clink(ctx: Ctx, out: AudioNode, t: number, f: number, peak: number): void {
  tone(ctx, out, t, { f, peak, r: 0.14 });
  tone(ctx, out, t, { f: f * 1.59, peak: peak * 0.55, r: 0.09 });
  tone(ctx, out, t, { f: f * 2.71, peak: peak * 0.3, r: 0.05 });
}

/** A soft brass note for the fanfare. */
function horn(ctx: Ctx, out: AudioNode, t: number, midi: number, hold: number, r: number, peak: number): void {
  tone(ctx, out, t, { type: 'sawtooth', f: hz(midi), peak, a: 0.02, hold, r, lp: 1900 });
}

/** The saved-item dings climb these notes (E flat, F, G, B flat, C). */
const DING = [87, 89, 91, 94, 96];

export const SFX: Record<SfxName, (ctx: BaseAudioContext, out: AudioNode, t: number, n?: number) => void> = {
  tap(ctx, out, t) {
    tone(ctx, out, t, { f: 640, to: 430, peak: 0.4, r: 0.06 });
    noise(ctx, out, t, { f: 2400, q: 0.8, peak: 0.2, r: 0.02 });
  },

  napkin(ctx, out, t) {
    // The "fwip" of paper, then a pat as it lands.
    noise(ctx, out, t, { f: 2600, to: 900, q: 0.9, peak: 0.7, a: 0.012, r: 0.1 });
    tone(ctx, out, t + 0.075, { f: 250, to: 125, peak: 0.45, r: 0.07 });
    noise(ctx, out, t + 0.075, { kind: 'lowpass', f: 700, peak: 0.3, r: 0.05 });
  },

  lift(ctx, out, t) {
    noise(ctx, out, t, { f: 1000, to: 3200, q: 0.9, peak: 0.8, a: 0.01, r: 0.07 });
    tone(ctx, out, t, { f: 480, to: 880, peak: 0.16, r: 0.07 });
  },

  nope(ctx, out, t) {
    tone(ctx, out, t, { type: 'square', f: 196, to: 185, peak: 0.42, a: 0.006, hold: 0.04, r: 0.05, lp: 700 });
    tone(ctx, out, t + 0.13, { type: 'square', f: 156, to: 147, peak: 0.42, a: 0.006, hold: 0.05, r: 0.08, lp: 700 });
  },

  paw(ctx, out, t) {
    noise(ctx, out, t, { f: 500, to: 2600, q: 1.3, peak: 1.4, a: 0.09, r: 0.13 });
  },

  cupTip(ctx, out, t) {
    // The knock, then the cup rocking to a stop.
    noise(ctx, out, t, { kind: 'highpass', f: 3000, peak: 0.2, r: 0.02 });
    clink(ctx, out, t, 2050, 0.3);
    clink(ctx, out, t + 0.11, 1820, 0.17);
    clink(ctx, out, t + 0.19, 2200, 0.11);
    clink(ctx, out, t + 0.25, 1930, 0.07);
  },

  meow(ctx, out, t) {
    // A sawtooth voice through two moving formants: a rolled "mrr", an open "ow", and a smug droop.
    const end = t + 0.62;
    const voice = ctx.createOscillator();
    const roll = ctx.createGain();
    const amp = ctx.createGain();
    const nodes: AudioNode[] = [voice, roll, amp];
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(400, t);
    voice.frequency.exponentialRampToValueAtTime(680, t + 0.1);
    voice.frequency.exponentialRampToValueAtTime(740, t + 0.22);
    voice.frequency.exponentialRampToValueAtTime(420, end);
    // Each formant: sharpness, level, then its frequency at the start, after the roll, wide open, and at the end.
    const formants: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
      [4, 1, 520, 760, 1150, 560],
      [6, 0.7, 1900, 2400, 1600, 900],
    ];
    for (const [q, level, f0, f1, f2, f3] of formants) {
      const band = ctx.createBiquadFilter();
      const mix = ctx.createGain();
      band.type = 'bandpass';
      band.Q.value = q;
      mix.gain.value = level;
      band.frequency.setValueAtTime(f0, t);
      band.frequency.exponentialRampToValueAtTime(f1, t + 0.1);
      band.frequency.exponentialRampToValueAtTime(f2, t + 0.26);
      band.frequency.exponentialRampToValueAtTime(f3, end);
      voice.connect(band);
      band.connect(mix);
      mix.connect(roll);
      nodes.push(band, mix);
    }
    // The roll: a fast flutter that dies away as the mouth opens.
    const flutter = wobble(ctx, roll.gain, t, end, 30, 1);
    flutter[1].gain.setValueAtTime(0.7, t);
    flutter[1].gain.linearRampToValueAtTime(0, t + 0.16);
    // A little vibrato on the way down.
    const vibrato = wobble(ctx, voice.frequency, t, end, 7, 1);
    vibrato[1].gain.setValueAtTime(0, t + 0.22);
    vibrato[1].gain.linearRampToValueAtTime(16, t + 0.42);
    nodes.push(...flutter, ...vibrato);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.55, t + 0.05);
    amp.gain.linearRampToValueAtTime(0.95, t + 0.24);
    amp.gain.setValueAtTime(0.95, t + 0.34);
    amp.gain.linearRampToValueAtTime(0.45, t + 0.5);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);
    roll.connect(amp);
    amp.connect(out);
    voice.start(t);
    voice.stop(end + 0.02);
    release(voice, nodes);
  },

  pour(ctx, out, t) {
    noise(ctx, out, t, { f: 650, to: 1000, q: 1.6, peak: 1.1, a: 0.07, hold: 0.26, r: 0.22, wob: [13, 300] });
    tone(ctx, out, t + 0.07, { f: 520, to: 900, glide: 0.04, peak: 0.14, r: 0.05 });
    tone(ctx, out, t + 0.2, { f: 640, to: 1080, glide: 0.04, peak: 0.14, r: 0.05 });
    tone(ctx, out, t + 0.32, { f: 560, to: 960, glide: 0.04, peak: 0.12, r: 0.05 });
  },

  glug(ctx, out, t, n = 1) {
    // A bubble: a round note that slides up. Each step sits a little higher than the last.
    const f = 330 * 2 ** ((0.75 * Math.min(Math.max(n, 0), 12)) / 12);
    tone(ctx, out, t, { f: f * 0.8, to: f * 1.7, glide: 0.1, peak: 0.5, a: 0.006, hold: 0.02, r: 0.13 });
  },

  itemLost(ctx, out, t) {
    tone(ctx, out, t, { type: 'triangle', f: 560, to: 170, peak: 0.5, a: 0.01, hold: 0.05, r: 0.24, vib: [17, 22] });
    noise(ctx, out, t, { kind: 'lowpass', f: 900, to: 300, peak: 0.3, a: 0.01, r: 0.12 });
  },

  laptopLost(ctx, out, t) {
    // Fizz and a zap, then the fan winds down.
    noise(ctx, out, t, { kind: 'highpass', f: 3500, peak: 0.3, hold: 0.08, r: 0.2, wob: [47, 2200] });
    tone(ctx, out, t, { type: 'square', f: 1500, to: 180, glide: 0.1, peak: 0.2, hold: 0.03, r: 0.08, lp: 2200 });
    tone(ctx, out, t + 0.12, { type: 'sawtooth', f: 440, to: 62, peak: 0.32, a: 0.03, hold: 0.12, r: 0.5, lp: 1000 });
  },

  tick(ctx, out, t, n = 0) {
    const f = hz(DING[Math.min(Math.max(Math.round(n), 0), DING.length - 1)] ?? 87);
    tone(ctx, out, t, { f, peak: 0.3, r: 0.3 });
    tone(ctx, out, t, { f: f * 2, peak: 0.07, r: 0.12 });
  },

  spotless(ctx, out, t) {
    // Three quick steps up to a held chord.
    horn(ctx, out, t, 70, 0.07, 0.06, 0.3);
    horn(ctx, out, t + 0.12, 72, 0.07, 0.06, 0.3);
    horn(ctx, out, t + 0.24, 74, 0.07, 0.06, 0.3);
    for (const midi of [75, 79, 82]) horn(ctx, out, t + 0.38, midi, 0.5, 0.3, 0.22);
  },

  hiss(ctx, out, t) {
    noise(ctx, out, t, { f: 3200, to: 5200, q: 0.7, peak: 0.42, a: 0.01, hold: 0.2, r: 0.3 });
    tone(ctx, out, t, { type: 'sawtooth', f: 120, to: 85, peak: 0.3, a: 0.03, hold: 0.2, r: 0.25, lp: 600, vib: [33, 30] });
  },

  fine(ctx, out, t) {
    tone(ctx, out, t, { type: 'triangle', f: hz(67), peak: 0.4, a: 0.008, hold: 0.06, r: 0.08 });
    tone(ctx, out, t + 0.16, { type: 'triangle', f: hz(72), peak: 0.4, a: 0.008, hold: 0.12, r: 0.3 });
    tone(ctx, out, t + 0.16, { f: hz(79), peak: 0.12, a: 0.008, hold: 0.12, r: 0.3 });
  },

  totalLoss(ctx, out, t) {
    // The sad trombone: four notes sliding down, each one opening and closing like a mute, the last one sagging.
    const slide = ctx.createOscillator();
    const mute = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    slide.type = 'sawtooth';
    mute.type = 'lowpass';
    mute.Q.value = 2.5;
    amp.gain.setValueAtTime(0, t);
    let at = t;
    [63, 62, 61, 60].forEach((midi, i) => {
      const last = i === 3;
      const length = last ? 0.72 : 0.29;
      const f = hz(midi);
      slide.frequency.setValueAtTime(f * 0.95, at);
      slide.frequency.exponentialRampToValueAtTime(f, at + 0.06);
      if (last) {
        slide.frequency.setValueAtTime(f, at + 0.2);
        slide.frequency.exponentialRampToValueAtTime(f * 0.82, at + length);
      }
      mute.frequency.setValueAtTime(380, at);
      mute.frequency.exponentialRampToValueAtTime(1500, at + 0.09);
      mute.frequency.exponentialRampToValueAtTime(480, at + length);
      amp.gain.linearRampToValueAtTime(0.38, at + 0.035);
      amp.gain.setValueAtTime(0.38, at + length * 0.6);
      amp.gain.linearRampToValueAtTime(0, at + length);
      at += length;
    });
    const wow = wobble(ctx, slide.frequency, at - 0.6, at, 5.5, 7);
    slide.connect(mute);
    mute.connect(amp);
    amp.connect(out);
    slide.start(t);
    slide.stop(at + 0.02);
    release(slide, [slide, mute, amp, ...wow]);
  },

  purr(ctx, out, t) {
    // Low noise switched on and off about 25 times a second, over a soft rattle at the same rate. Two breaths.
    const end = t + 1.2;
    const breath = ctx.createGain();
    const air = noiseSource(ctx);
    const chest = ctx.createBiquadFilter();
    const pulse = ctx.createGain();
    const rattle = ctx.createOscillator();
    const throat = ctx.createBiquadFilter();
    const rattleLevel = ctx.createGain();
    chest.type = 'bandpass';
    chest.frequency.value = 420;
    chest.Q.value = 0.8;
    pulse.gain.value = 0.5;
    const beat = wobble(ctx, pulse.gain, t, end, 26, 0.5, 'sawtooth');
    rattle.type = 'sawtooth';
    throat.type = 'lowpass';
    throat.frequency.value = 480;
    rattleLevel.gain.value = 0.5;
    for (const rate of [beat[0].frequency, rattle.frequency]) {
      rate.setValueAtTime(26, t);
      rate.linearRampToValueAtTime(22, end);
    }
    breath.gain.setValueAtTime(0, t);
    breath.gain.linearRampToValueAtTime(0.9, t + 0.22);
    breath.gain.linearRampToValueAtTime(0.4, t + 0.56);
    breath.gain.linearRampToValueAtTime(0.9, t + 0.8);
    breath.gain.exponentialRampToValueAtTime(0.0001, end);
    air.connect(chest);
    chest.connect(pulse);
    pulse.connect(breath);
    rattle.connect(throat);
    throat.connect(rattleLevel);
    rattleLevel.connect(breath);
    breath.connect(out);
    air.start(t);
    air.stop(end + 0.02);
    rattle.start(t);
    rattle.stop(end + 0.02);
    release(air, [air, chest, pulse, rattle, throat, rattleLevel, breath, ...beat]);
  },

  unlock(ctx, out, t) {
    // Three notes a fourth apart, each left to ring.
    [77, 82, 87].forEach((midi, i) => {
      tone(ctx, out, t + i * 0.11, { f: hz(midi), peak: 0.26, r: 0.45 });
      tone(ctx, out, t + i * 0.11, { f: hz(midi) * 3, peak: 0.04, r: 0.12 });
    });
  },
};

// ---------------------------------------------------------------------------------------------
// The music: one original 16-bar loop in C minor, a cat tiptoeing across a desk it should not be on.
// A plucked bass walks under a short marimba call and answer, with brushed ticks and a woodblock.

/** A note: the beat it starts on (0 to 63), how hard it is played, and its pitch. */
type Hit = readonly [beat: number, vel: number, midi: number];
type Voice = (ctx: Ctx, out: AudioNode, t: number, vel: number, midi: number) => void;

const BEATS = 64;
const BPM = 104;
/** Where the off-beat falls inside a beat: 0.5 is straight, 0.67 is a full swing. */
const SWING = 0.6;

const bass: Voice = (ctx, out, t, vel, midi) => {
  const osc = ctx.createOscillator();
  const pluck = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = hz(midi);
  pluck.type = 'lowpass';
  pluck.Q.value = 1.5;
  pluck.frequency.setValueAtTime(1700, t);
  pluck.frequency.setTargetAtTime(480, t, 0.05);
  const end = shape(amp.gain, t, 0.4 * vel, 0.004, 0, 0.3);
  osc.connect(pluck);
  pluck.connect(amp);
  amp.connect(out);
  osc.start(t);
  osc.stop(end + 0.02);
  release(osc, [osc, pluck, amp]);
};

const lead: Voice = (ctx, out, t, vel, midi) => {
  // A marimba bar: the note, and a quick fourth partial for the knock of the mallet.
  tone(ctx, out, t, { f: hz(midi), peak: 0.34 * vel, a: 0.003, r: 0.32 });
  tone(ctx, out, t, { f: hz(midi) * 4, peak: 0.07 * vel, a: 0.003, r: 0.06 });
};

const brush: Voice = (ctx, out, t, vel) => {
  noise(ctx, out, t, { f: 6000, q: 0.7, peak: 0.3 * vel, a: 0.003, r: 0.06 });
};

const block: Voice = (ctx, out, t, vel) => {
  tone(ctx, out, t, { f: 1046.5, peak: 0.24 * vel, a: 0.003, r: 0.06 });
  tone(ctx, out, t, { f: 1580, peak: 0.1 * vel, a: 0.003, r: 0.03 });
};

/** Turns bars of [beat in the bar, pitch] into hits. The first beat is played hardest and off-beats lightest. */
function track(bars: ReadonlyArray<ReadonlyArray<readonly [number, number]>>): Hit[] {
  return bars.flatMap((bar, i) => bar.map(([pos, midi]): Hit => [i * 4 + pos, pos === 0 ? 1 : pos % 1 === 0 ? 0.8 : 0.65, midi]));
}

const [G2, Ab2, A2, Bb2, B2, C3, Db3, D3, Eb3, E3, F3, Ab3] = [43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 56];
const [G4, Ab4, Bb4, B4, C5, D5, Eb5, F5, Gb5, G5, Ab5] = [67, 68, 70, 71, 72, 74, 75, 77, 78, 79, 80];

const BASS = track([
  [[0, C3], [2, G2]],
  [[0, C3], [2, G2], [3, Eb3], [3.5, E3]],
  [[0, F3], [2, Ab2]],
  [[0, C3], [2, G2], [3.5, A2]],
  [[0, Ab2], [2, Eb3], [3, Ab2]],
  [[0, G2], [2, D3], [3, A2], [3.5, B2]],
  [[0, C3], [2, G2]],
  [[0, G2], [2, D3], [3, Bb2], [3.5, B2]],
  // The second half walks a little more.
  [[0, C3], [1, Eb3], [2, G2]],
  [[0, C3], [2, G2], [3, Eb3], [3.5, E3]],
  [[0, F3], [1, Ab3], [2, C3], [3, D3], [3.5, Db3]],
  [[0, C3], [2, G2], [3.5, A2]],
  [[0, Ab2], [1, C3], [2, Eb3], [3, Ab2]],
  [[0, G2], [1, B2], [2, D3], [3.5, B2]],
  [[0, C3], [2, G2], [3, C3]],
  [[2, G2], [3, Bb2], [3.5, B2]],
]);

const LEAD = track([
  // The call, and a two-note answer.
  [[0, G5], [1.5, Eb5], [2, F5], [3, C5]],
  [[1, Bb4], [1.5, C5]],
  [[0, Ab5], [1.5, F5], [2, G5], [3, C5]],
  [[1, D5], [1.5, Eb5]],
  // Up one chord, down the next.
  [[0, Ab4], [0.5, C5], [1, Eb5], [2, Gb5], [3.5, F5]],
  [[0, D5], [1, B4], [2, G4]],
  [[0, G5], [1, Eb5], [1.5, C5]],
  [[1.5, G4], [2, B4], [2.5, D5]],
  // The same idea again, a little busier.
  [[0, G5], [1.5, Eb5], [2, F5], [2.5, Gb5], [3, G5]],
  [[1, Eb5], [1.5, C5]],
  [[0, Ab5], [1.5, F5], [2, Ab5], [2.5, G5], [3, F5]],
  [[1, Eb5], [1.5, D5], [2, C5]],
  [[0, C5], [0.5, Eb5], [1, Gb5], [2, Ab5], [3, Gb5]],
  [[0, F5], [1, D5], [2, B4], [3, G4]],
  [[0, C5], [1.5, Eb5], [2, C5]],
  // The last bar is left to the bass, which walks back to the start.
  [],
]);

const BRUSH: Hit[] = [];
for (let bar = 0; bar < 16; bar++) {
  const b = bar * 4;
  BRUSH.push([b + 1, 0.8, 0], [b + 3, 0.8, 0]);
  if (bar < 15) BRUSH.push([b + 1.5, 0.4, 0], [b + 3.5, 0.4, 0]);
  if (bar >= 8 && bar < 15) BRUSH.push([b, 0.3, 0], [b + 2, 0.3, 0]);
}

/** Woodblock taps in the gaps: [bar, beat in the bar]. */
const BLOCK: Hit[] = (
  [
    [2, 2.5],
    [4, 3],
    [7, 3],
    [10, 2.5],
    [12, 3],
    [15, 3.5],
    [16, 1],
  ] as const
).map(([bar, pos]): Hit => [(bar - 1) * 4 + pos, 1, 0]);

const TRACKS: ReadonlyArray<readonly [Voice, readonly Hit[]]> = [
  [bass, BASS],
  [lead, LEAD],
  [brush, BRUSH],
  [block, BLOCK],
];

/** Moves the off-beats late, which is the swing. */
function swung(beat: number): number {
  const whole = Math.floor(beat);
  const part = beat - whole;
  return whole + (part < 0.5 ? part * 2 * SWING : SWING + (part - 0.5) * 2 * (1 - SWING));
}

/** Exported for the offline check only. Schedules the music's notes for beats [fromBeat, toBeat) with beat 0 at time t0. */
export function scheduleMusic(ctx: BaseAudioContext, out: AudioNode, fromBeat: number, toBeat: number, t0: number, secondsPerBeat: number): void {
  for (let loop = Math.floor(fromBeat / BEATS); loop * BEATS < toBeat; loop++) {
    for (const [voice, hits] of TRACKS) {
      for (const [at, vel, midi] of hits) {
        const beat = loop * BEATS + at;
        if (beat >= fromBeat && beat < toBeat) voice(ctx, out, t0 + swung(beat) * secondsPerBeat, vel, midi);
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The live player: one context, a music bus and an effects bus into a gentle limiter.

const KEY = 'spill:sound';
/** Music bus level for each mood. The effects bus stays at 0.5. */
const LEVEL: Record<Mood, number> = { desk: 0.16, spill: 0.2, calm: 0.09 };
/** Makes up for the gain the limiter adds, so quiet sound passes through at about its own level. */
const MASTER = 0.78;
/** The scheduler wakes every 25 ms and schedules any beat that starts in the next 150 ms. A beat is scheduled whole. */
const TICK_MS = 25;
const AHEAD = 0.15;

let on = readChoice();
const listeners = new Set<() => void>();
let context: AudioContext | null = null;
let broken = false;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let feel: Mood = 'desk';
let timer: ReturnType<typeof setInterval> | null = null;
let nextBeat = 0;
let nextTime = 0;

function readChoice(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

/** Sound must never break the game: every way in runs through this. */
function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    // No sound is fine.
  }
}

const ignore = (): void => undefined;
const awake = (): boolean => on && !document.hidden;

function pump(): void {
  safely(() => {
    const ctx = context;
    if (!ctx || !musicBus || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (nextTime < now + 0.01) nextTime = now + 0.06;
    while (nextTime < now + AHEAD) {
      const spb = 60 / (BPM * (feel === 'spill' ? 1.2 : 1));
      scheduleMusic(ctx, musicBus, nextBeat, nextBeat + 1, nextTime - nextBeat * spb, spb);
      nextTime += spb;
      nextBeat = (nextBeat + 1) % BEATS;
    }
  });
}

function startMusic(): void {
  const ctx = context;
  if (!ctx || !master || timer !== null) return;
  master.gain.setTargetAtTime(MASTER, ctx.currentTime, 0.02);
  pump();
  timer = setInterval(pump, TICK_MS);
}

function stopMusic(): void {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
}

/** Makes the context and its buses, once. Null when the browser has no audio. */
function openContext(): AudioContext | null {
  if (context || broken) return context;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('no Web Audio');
    const ctx = new Ctor();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    master = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    master.gain.value = MASTER;
    musicBus.gain.value = LEVEL[feel];
    sfxBus.gain.value = 0.5;
    musicBus.connect(master);
    sfxBus.connect(master);
    master.connect(limiter);
    limiter.connect(ctx.destination);
    ctx.onstatechange = () =>
      safely(() => {
        if (ctx.state !== 'running') stopMusic();
        else if (awake()) startMusic();
        else rest();
      });
    context = ctx;
  } catch {
    broken = true;
  }
  return context;
}

/** Sound is wanted: make sure the context runs. The music starts when it does. */
function wake(): void {
  if (!awake()) return;
  const ctx = openContext();
  if (!ctx) return;
  if (ctx.state === 'running') startMusic();
  else void ctx.resume().catch(ignore);
}

/** Sound is off or the page is hidden: stop the music and put the context to sleep. */
function rest(): void {
  stopMusic();
  const ctx = context;
  if (!ctx || !master || ctx.state !== 'running') return;
  if (document.hidden) {
    void ctx.suspend().catch(ignore);
    return;
  }
  // Fade first, so switching sound off does not click.
  master.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
  setTimeout(
    () =>
      safely(() => {
        if (!awake() && ctx.state === 'running') void ctx.suspend().catch(ignore);
      }),
    80
  );
}

export const sound = {
  /** Call from any user gesture. Creates or resumes the context and starts the music when sound is on. Cheap to call often. */
  unlock(): void {
    safely(wake);
  },

  /** True once the context is running (and sound is on), so the caller can tell whether the opening sounds were heard. */
  ready(): boolean {
    return on && context?.state === 'running';
  },

  /** The player's choice, kept in localStorage under 'spill:sound' ('1' or '0'). On by default. */
  isOn(): boolean {
    return on;
  },

  setOn(next: boolean): void {
    if (next === on) return;
    on = next;
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // The choice then lasts for this visit only.
    }
    for (const fn of [...listeners]) safely(fn);
    safely(next ? wake : rest);
  },

  /** Calls `fn` whenever isOn() changes. Returns the unsubscribe function. For React's useSyncExternalStore. */
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },

  /** Plays one effect `delay` seconds from now (default 0), on the audio clock. `n` is the step or item number where the effect uses one. Does nothing when sound is off or not ready. */
  play(name: SfxName, delay = 0, n?: number): void {
    safely(() => {
      const ctx = context;
      if (!on || !ctx || !sfxBus || ctx.state !== 'running') return;
      SFX[name](ctx, sfxBus, ctx.currentTime + 0.01 + Math.max(0, delay), n);
    });
  },

  /** Sets the music's mood. 'desk': the normal loop. 'spill': about 20% faster and a touch louder. 'calm': quieter, for the result card. The tempo changes at the next beat and the level glides. */
  mood(m: Mood): void {
    safely(() => {
      feel = m;
      if (context && musicBus) musicBus.gain.setTargetAtTime(LEVEL[m], context.currentTime, 0.25);
    });
  },
};

// At load: try to start straight away (some web views allow it), sleep while the page is hidden,
// and treat any tap or key as a gesture, so sound starts even where unlock() is not wired in.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  safely(() => {
    document.addEventListener('visibilitychange', () => safely(document.hidden ? rest : wake));
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, sound.unlock, { capture: true, passive: true });
    }
    wake();
  });
}
