// The instruments of the studio: voices made of oscillators and noise, and the
// stage they are played on, with its room and its echo. Times are in seconds
// and pitches, in semitones, as a keyboard counts them.

export const RATE = 44_100

/** Chance that is always the same: a sound never changes from one time to the next. */
export function chance(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

export const hz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12)

/** What is made once, however many voices use it. */
function once<K, T>(make: (key: K) => T): (key: K) => T {
  const made = new Map<K, T>()
  return (key) => {
    if (!made.has(key)) made.set(key, make(key))
    return made.get(key)!
  }
}

function bufferOf(seconds: number, channels: number, fill: (data: Float32Array) => void): AudioBuffer {
  const buffer = new AudioBuffer({ length: Math.round(seconds * RATE), numberOfChannels: channels, sampleRate: RATE })
  for (let channel = 0; channel < channels; channel++) fill(buffer.getChannelData(channel))
  return buffer
}

/** Seconds of noise. */
const noise = once((seconds: number) => {
  const next = chance(7)
  return bufferOf(seconds, 2, (data) => {
    for (let i = 0; i < data.length; i++) data[i] = next() * 2 - 1
  })
})

/** Noise that starts at a time. */
export function hiss(context: BaseAudioContext, at: number, length: number, from = 0): AudioBufferSourceNode {
  const source = new AudioBufferSourceNode(context, { buffer: noise(3), loop: true })
  source.start(at, from % 3, length)
  return source
}

/** Connects nodes one after the other, and gives back the first. */
export function chain<T extends AudioNode>(first: T, ...rest: AudioNode[]): T {
  rest.reduce((from, to) => from.connect(to), first as AudioNode)
  return first
}

const SOFTENED = Float32Array.from({ length: 1_025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.2) / Math.tanh(2.2))
/** Rounds off what is too loud, which makes it warmer. */
export const drive = (context: BaseAudioContext): WaveShaperNode => new WaveShaperNode(context, { curve: SOFTENED })

/** A filter that moves. It does so in small steps, which cannot be heard and cost much less. */
function moving(context: BaseAudioContext, frequency: number, Q: number): BiquadFilterNode {
  const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency, Q })
  filter.frequency.automationRate = 'k-rate'
  return filter
}

type Envelope = { at: number; peak: number; attack?: number; /** Time to fall to `keep` of its peak. */ decay?: number; keep?: number; /** When it is let go, and what it takes to die away. */ until: number; release?: number }

/** A gain that rises, falls to what it keeps and dies away once it is let go. */
export function envelope(context: BaseAudioContext, { at, peak, attack = 0.003, decay = 0, keep = 1, until, release = 0.05 }: Envelope): GainNode {
  const node = new GainNode(context, { gain: 0 })
  const { gain } = node
  gain.setValueAtTime(0, at)
  gain.linearRampToValueAtTime(peak, at + attack)
  if (decay > 0) gain.setTargetAtTime(peak * keep, at + attack, decay / 3)
  gain.setTargetAtTime(0, Math.max(until, at + attack), release / 3)
  return node
}

// ─── The stage ──────────────────────────────────────────────────────────────

/** How a room of so many seconds answers: noise that dies away, and loses its brightness first. */
const answer = once((seconds: number) => {
  const next = chance(31)
  return bufferOf(seconds, 2, (data) => {
    let dull = 0
    for (let i = 0; i < data.length; i++) {
      const left = 1 - i / data.length
      dull += (next() * 2 - 1 - dull) * (0.75 * left * left + 0.06)
      data[i] = dull * left ** 2.6 * Math.min(1, i / 600)
    }
  })
})

type BusOptions = { gain?: number; pan?: number; /** How much of it goes to the room, and to the echo. */ room?: number; echo?: number; low?: number; high?: number }

export type Stage = ReturnType<typeof createStage>

/** @param echo Time between its answers. */
export function createStage(context: BaseAudioContext, { room = 2.2, echo = 0.4, feedback = 0.35 }: { room?: number; echo?: number; feedback?: number } = {}) {
  const master = chain(new GainNode(context), context.destination)
  const hall = new ConvolverNode(context, { buffer: answer(room) })
  // What is low would only make it muddy.
  chain(hall, new BiquadFilterNode(context, { type: 'highpass', frequency: 220 }), master)
  const delay = new DelayNode(context, { delayTime: echo, maxDelayTime: 2 })
  const again = new GainNode(context, { gain: feedback })
  chain(delay, new BiquadFilterNode(context, { type: 'lowpass', frequency: 3_200 }), again, delay)
  again.connect(master)

  return {
    context,
    /** Somewhere to play an instrument, with its place in the mix. */
    bus({ gain = 1, pan = 0, room: wet = 0, echo: echoed = 0, low, high }: BusOptions = {}): GainNode {
      const filters = [...(low ? [new BiquadFilterNode(context, { type: 'lowpass', frequency: low, Q: 0.4 })] : []), ...(high ? [new BiquadFilterNode(context, { type: 'highpass', frequency: high, Q: 0.4 })] : [])]
      const place = new StereoPannerNode(context, { pan })
      const input = chain(new GainNode(context, { gain }), ...filters, place, master)
      if (wet > 0) chain(place, new GainNode(context, { gain: wet }), hall)
      if (echoed > 0) chain(place, new GainNode(context, { gain: echoed }), delay)
      return input
    },
    /** Has a bus make way for every kick. */
    duck({ gain }: GainNode, kicks: number[], depth = 0.3, back = 0.09) {
      const full = gain.value
      for (const at of kicks.filter((at) => at >= 0)) {
        gain.setTargetAtTime(full * depth, at, 0.004)
        gain.setTargetAtTime(full, at + 0.05, back)
      }
    },
  }
}

// ─── Voices ─────────────────────────────────────────────────────────────────

/** A note: when, how long, which one and how loud, from 0 to 1. */
export type Note = { at: number; length: number; pitch: number; loud?: number }
/** Several that start and end together. */
export type Chord = Omit<Note, 'pitch'> & { pitches: readonly number[] }

type Wave = Exclude<OscillatorType, 'custom'>

function tone(out: AudioNode, { at, until, pitch, wave, detune = 0, gain = 1 }: { at: number; until: number; pitch: number; wave: Wave; detune?: number; gain?: number }): OscillatorNode {
  const { context } = out
  const source = new OscillatorNode(context, { type: wave, frequency: hz(pitch), detune })
  chain(source, ...(gain === 1 ? [] : [new GainNode(context, { gain })]), out)
  source.start(at)
  source.stop(until)
  return source
}

/** Several detuned saws behind a filter that opens: a bed for everything else. */
export function pad(out: AudioNode, { at, length, pitches, loud = 1 }: Chord, { bright = 1_300, attack = 0.5, release = 1.1, wave = 'sawtooth' }: { bright?: number; attack?: number; release?: number; wave?: Wave } = {}) {
  const { context } = out
  const until = at + length
  const filter = moving(context, bright * 0.45, 0.3)
  filter.frequency.setTargetAtTime(bright, at, Math.max(0.1, length / 3))
  chain(filter, envelope(context, { at, peak: 0.16 * loud, attack, until, release }), out)
  for (const [detune, pan] of [[-9, -0.7], [0, 0], [8, 0.7]]) {
    const side = chain(new GainNode(context, { gain: 0.5 }), new StereoPannerNode(context, { pan }), filter)
    for (const pitch of pitches) tone(side, { at, until: until + release * 1.6, pitch, wave, detune })
  }
}

/** A short note whose brightness goes before it does. */
export function pluck(out: AudioNode, { at, length, pitch, loud = 1 }: Note, { bright = 3_600, dark = 500, decay = 0.22, wave = 'sawtooth', Q = 2 }: { bright?: number; dark?: number; decay?: number; wave?: Wave; Q?: number } = {}) {
  const { context } = out
  const filter = moving(context, bright * (0.5 + 0.5 * loud), Q)
  filter.frequency.setTargetAtTime(dark, at + 0.004, decay / 3)
  const until = at + Math.min(length, decay * 2.2)
  chain(filter, envelope(context, { at, peak: 0.3 * loud, attack: 0.003, decay: decay * 1.8, keep: 0.05, until, release: 0.12 }), out)
  tone(filter, { at, until: until + 0.2, pitch, wave, detune: -5, gain: 0.5 })
  tone(filter, { at, until: until + 0.2, pitch, wave, detune: 6, gain: 0.5 })
}

/** Seconds that a string is let ring. */
const RING = 1.1

/** A string that has been plucked: noise that goes round in a loop as long as its wave, and is smoothed on every turn. */
const plucked = once((key: `${number} ${number} ${number}`) => {
  const [pitch, ring, soft] = key.split(' ').map(Number)
  const size = Math.round(RATE / hz(pitch) - 0.5)
  const next = chance(pitch * 97 + 5)
  let dull = 0
  const loop = Float32Array.from({ length: size }, () => (dull += (next() * 2 - 1 - dull) * (1 - soft * 0.85)))
  const middle = loop.reduce((sum, v) => sum + v, 0) / size
  const peak = loop.reduce((most, v) => Math.max(most, Math.abs(v - middle)), 0)
  const buffer = bufferOf(RING, 1, (data) => {
    for (let i = 0; i < data.length; i++) {
      const j = i % size
      data[i] = (loop[j] - middle) / peak
      loop[j] = middle + ring * (0.5 * (loop[j] + loop[(j + 1) % size]) - middle)
    }
  })
  return { buffer, playbackRate: (hz(pitch) * (size + 0.5)) / RATE }
})

export function string(out: AudioNode, { at, length, pitch, loud = 1 }: Note, { ring = 0.996, soft = 0.5 }: { /** What is left of it after each turn. */ ring?: number; /** How dull the finger is, from 0 to 1. */ soft?: number } = {}) {
  const { context } = out
  const source = new AudioBufferSourceNode(context, plucked(`${pitch} ${ring} ${soft}`))
  chain(source, envelope(context, { at, peak: 0.42 * loud, attack: 0.001, until: at + length, release: 0.09 }), out)
  source.start(at)
  source.stop(at + length + 0.25)
}

/** One tone that makes another one shake: `index` is how much, which dies away. */
function shaken(out: AudioNode, { at, until, pitch, ratio, index, fade }: { at: number; until: number; pitch: number; ratio: number; index: number; fade: number }) {
  const { context } = out
  const carrier = new OscillatorNode(context, { frequency: hz(pitch) })
  const by = new OscillatorNode(context, { frequency: hz(pitch) * ratio })
  const depth = new GainNode(context, { gain: hz(pitch) * ratio * index })
  depth.gain.setTargetAtTime(hz(pitch) * ratio * index * 0.12, at, fade / 3)
  by.connect(depth).connect(carrier.frequency)
  carrier.connect(out)
  for (const source of [carrier, by]) {
    source.start(at)
    source.stop(until)
  }
}

/** An electric piano. */
export function keys(out: AudioNode, { at, length, pitch, loud = 1 }: Note, { ring = 1.6 }: { ring?: number } = {}) {
  const { context } = out
  const until = at + length
  const body = envelope(context, { at, peak: 0.24 * loud, attack: 0.004, decay: ring, keep: 0.12, until, release: 0.3 })
  body.connect(out)
  shaken(body, { at, until: until + 0.4, pitch, ratio: 1, index: 0.9 * loud, fade: 0.7 })
  const tine = envelope(context, { at, peak: 0.055 * loud, attack: 0.002, decay: 0.3, keep: 0, until: at + 0.4, release: 0.1 })
  tine.connect(out)
  shaken(tine, { at, until: at + 0.6, pitch, ratio: 14, index: 0.12, fade: 0.2 })
}

/** Tones that ring together and die one after the other, the highest first. */
function ringing(out: AudioNode, { at, pitch, loud = 1 }: Pick<Note, 'at' | 'pitch' | 'loud'>, parts: [ratio: number, gain: number, seconds: number][]) {
  const { context } = out
  // The highest of a high note cannot be heard.
  for (const [ratio, gain, seconds] of parts.filter(([ratio]) => hz(pitch) * ratio < 16_000)) {
    const source = new OscillatorNode(context, { frequency: hz(pitch) * ratio })
    const loudness = new GainNode(context, { gain: 0 })
    loudness.gain.setValueAtTime(0, at)
    loudness.gain.linearRampToValueAtTime(gain * loud, at + 0.002)
    loudness.gain.setTargetAtTime(0, at + 0.002, seconds / 4)
    chain(source, loudness, out)
    source.start(at)
    source.stop(at + seconds * 1.7)
  }
}

export const glass = (out: AudioNode, note: Pick<Note, 'at' | 'pitch' | 'loud'>, ring = 1) =>
  ringing(out, note, [[1, 0.24, 1.5 * ring], [2.002, 0.09, 0.9 * ring], [3.01, 0.045, 0.6 * ring], [5.4, 0.016, 0.25 * ring]])

export const marimba = (out: AudioNode, note: Pick<Note, 'at' | 'pitch' | 'loud'>) => ringing(out, note, [[1, 0.36, 0.5], [3.98, 0.09, 0.14], [9.6, 0.03, 0.05]])

export const churchBell = (out: AudioNode, note: Pick<Note, 'at' | 'pitch' | 'loud'>) =>
  ringing(out, note, [[0.5, 0.1, 2.6], [1, 0.16, 2.2], [1.19, 0.11, 1.7], [1.5, 0.08, 1.4], [2, 0.12, 1.1], [2.74, 0.06, 0.8], [3.76, 0.04, 0.5], [5.2, 0.02, 0.3]])

export function bass(out: AudioNode, { at, length, pitch, loud = 1 }: Note, { bright = 420, wave = 'sawtooth', edge = 0.35 }: { bright?: number; wave?: Wave; /** How much there is of the wave over the plain tone. */ edge?: number } = {}) {
  const { context } = out
  const until = at + length
  const body = envelope(context, { at, peak: 0.42 * loud, attack: 0.006, decay: 0.35, keep: 0.72, until, release: 0.07 })
  const filter = moving(context, bright * 2.4, 1.2)
  filter.frequency.setTargetAtTime(bright, at, 0.05)
  chain(filter, body, out)
  tone(body, { at, until: until + 0.15, pitch, wave: 'sine', gain: 0.8 })
  tone(filter, { at, until: until + 0.15, pitch, wave, gain: edge })
}

/** The long, low kick that plays the bass by itself. */
export function boom(out: AudioNode, { at, length, pitch, loud = 1 }: Note) {
  const { context } = out
  const until = at + length
  const source = new OscillatorNode(context, { frequency: hz(pitch) * 2.4 })
  source.frequency.setTargetAtTime(hz(pitch), at, 0.018)
  const body = envelope(context, { at, peak: 0.42 * loud, attack: 0.003, decay: length * 1.4, keep: 0.25, until, release: 0.12 })
  chain(source, drive(context), body, out)
  // Small speakers cannot play it: they get to hear the note above.
  tone(body, { at, until: until + 0.3, pitch: pitch + 12, wave: 'triangle', gain: 0.32 })
  source.start(at)
  source.stop(until + 0.3)
}

/** A voice that sings, with a little tremble once it has been there for a while. */
export function lead(out: AudioNode, { at, length, pitch, loud = 1 }: Note, { bright = 2_400, wave = 'sawtooth' }: { bright?: number; wave?: Wave } = {}) {
  const { context } = out
  const until = at + length
  const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: bright, Q: 1 })
  chain(filter, envelope(context, { at, peak: 0.15 * loud, attack: 0.025, decay: 0.5, keep: 0.75, until, release: 0.22 }), out)
  const tremble = new OscillatorNode(context, { frequency: 5.4 })
  const depth = new GainNode(context, { gain: 0 })
  depth.gain.setTargetAtTime(9, at + 0.25, 0.15)
  tremble.connect(depth)
  for (const cents of [-7, 7]) {
    const { detune } = tone(filter, { at, until: until + 0.35, pitch, wave, detune: cents, gain: 0.5 })
    detune.automationRate = 'k-rate'
    depth.connect(detune)
  }
  tremble.start(at)
  tremble.stop(until + 0.35)
}

// ─── Percussion ─────────────────────────────────────────────────────────────

/** Noise through a filter, that dies away. */
export function burst(out: AudioNode, { at, loud, seconds, type, frequency, Q = 0.7, attack = 0.001 }: { at: number; loud: number; seconds: number; type: BiquadFilterType; frequency: number; Q?: number; attack?: number }) {
  const { context } = out
  const loudness = new GainNode(context, { gain: 0 })
  loudness.gain.setValueAtTime(0, at)
  loudness.gain.linearRampToValueAtTime(loud, at + attack)
  loudness.gain.setTargetAtTime(0, at + attack, seconds / 4)
  chain(hiss(context, at, attack + seconds * 1.6, at * 1.37), new BiquadFilterNode(context, { type, frequency, Q }), loudness, out)
}

/** A tone that goes from a pitch to another while it dies away. */
export function sweep(out: AudioNode, { at, loud, seconds, from, to, glide, wave = 'sine', attack = 0.001 }: { at: number; loud: number; seconds: number; /** In Hz. */ from: number; to: number; glide: number; wave?: Wave; attack?: number }) {
  const { context } = out
  const source = new OscillatorNode(context, { type: wave, frequency: from })
  source.frequency.setValueAtTime(from, at)
  source.frequency.exponentialRampToValueAtTime(to, at + glide)
  const loudness = new GainNode(context, { gain: 0 })
  loudness.gain.setValueAtTime(0, at)
  loudness.gain.linearRampToValueAtTime(loud, at + attack)
  loudness.gain.setTargetAtTime(0, at + attack, seconds / 4)
  chain(source, loudness, out)
  source.start(at)
  source.stop(at + attack + seconds * 1.7)
}

export function kick(out: AudioNode, at: number, loud = 1) {
  sweep(out, { at, loud: 0.8 * loud, seconds: 0.36, from: 185, to: 51, glide: 0.085 })
  burst(out, { at, loud: 0.34 * loud, seconds: 0.014, type: 'bandpass', frequency: 2_600, Q: 0.6 })
}

export function snare(out: AudioNode, at: number, loud = 1, { body = 190, seconds = 0.19 }: { body?: number; seconds?: number } = {}) {
  sweep(out, { at, loud: 0.34 * loud, seconds: 0.13, from: body * 1.5, to: body, glide: 0.03, wave: 'triangle' })
  burst(out, { at, loud: 0.42 * loud, seconds, type: 'bandpass', frequency: 3_600, Q: 0.5 })
}

export function clap(out: AudioNode, at: number, loud = 1) {
  for (const [late, share, seconds] of [[0, 0.5, 0.012], [0.011, 0.6, 0.012], [0.023, 1, 0.17]]) burst(out, { at: at + late, loud: 0.62 * loud * share, seconds, type: 'bandpass', frequency: 1_650, Q: 0.9 })
}

/** Two fingers. */
export function snap(out: AudioNode, at: number, loud = 1) {
  burst(out, { at, loud: 0.8 * loud, seconds: 0.055, type: 'bandpass', frequency: 2_350, Q: 2.4 })
  burst(out, { at: at + 0.004, loud: 0.22 * loud, seconds: 0.03, type: 'highpass', frequency: 5_500 })
}

export const hat = (out: AudioNode, at: number, loud = 1, open = false) => burst(out, { at, loud: 0.3 * loud, seconds: open ? 0.3 : 0.055, type: 'highpass', frequency: 8_200 })

export const shaker = (out: AudioNode, at: number, loud = 1) => burst(out, { at, loud: 0.26 * loud, seconds: 0.07, type: 'bandpass', frequency: 6_800, Q: 0.8, attack: 0.018 })

export function rim(out: AudioNode, at: number, loud = 1) {
  sweep(out, { at, loud: 0.3 * loud, seconds: 0.035, from: 1_750, to: 1_650, glide: 0.02, wave: 'triangle' })
  burst(out, { at, loud: 0.12 * loud, seconds: 0.012, type: 'bandpass', frequency: 3_200 })
}

export function drum(out: AudioNode, at: number, loud = 1, low = 72) {
  sweep(out, { at, loud: 0.75 * loud, seconds: 0.75, from: low * 1.9, to: low, glide: 0.11 })
  burst(out, { at, loud: 0.2 * loud, seconds: 0.09, type: 'lowpass', frequency: 900 })
}
