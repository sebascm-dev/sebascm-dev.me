// How each effect is made: what is played, and when. Times are in seconds.

import type { EffectId } from '@/lib/mockup'
import { burst, chain, chance, churchBell, drive, envelope, glass, hiss, hz, sweep, type Stage } from './synth'

/** Loudness that rises up to a point of its time, from 0 to 1, and falls from there on. */
const swell = (peak: number) =>
  Float32Array.from({ length: 129 }, (_, i) => {
    const p = i / 128
    return p < peak ? Math.sin((p / peak) * (Math.PI / 2)) ** 2.4 : ((1 - p) / (1 - peak)) ** 1.9
  })

type Rush = { at?: number; seconds: number; /** Hz it goes through: when it starts, at its loudest and when it ends. */ path: [number, number, number]; peak?: number; Q?: number; loud?: number; /** The side it comes from, from -1 to 1. */ from?: number }

/** Air that moves past. */
function rush(out: AudioNode, { at = 0, seconds, path, peak = 0.45, Q = 0.9, loud = 1, from = 0 }: Rush) {
  const { context } = out
  const filter = new BiquadFilterNode(context, { type: 'bandpass', Q })
  filter.frequency.setValueAtTime(path[0], at)
  filter.frequency.exponentialRampToValueAtTime(path[1], at + seconds * peak)
  filter.frequency.exponentialRampToValueAtTime(path[2], at + seconds)
  const loudness = new GainNode(context, { gain: 0 })
  loudness.gain.setValueCurveAtTime(swell(peak).map((v) => v * loud), at, seconds)
  const place = new StereoPannerNode(context, { pan: from })
  place.pan.setValueAtTime(from, at)
  place.pan.linearRampToValueAtTime(-from, at + seconds)
  chain(hiss(context, at, seconds, path[0] / 700), filter, loudness, place, out)
}

/** Something small and hard. */
function tick(out: AudioNode, at: number, loud = 1, bright = 1) {
  burst(out, { at, loud: 0.9 * loud, seconds: 0.012, type: 'bandpass', frequency: 3_400 * bright, Q: 0.8 })
  sweep(out, { at, loud: 0.42 * loud, seconds: 0.022, from: 2_300 * bright, to: 1_500 * bright, glide: 0.015 })
}

/** A key of a keyboard that goes down, and comes back up. */
function press(out: AudioNode, at: number, loud = 1, pitch = 1) {
  burst(out, { at, loud: 0.7 * loud, seconds: 0.022, type: 'bandpass', frequency: 2_100 * pitch, Q: 0.7 })
  burst(out, { at: at + 0.004, loud: 0.55 * loud, seconds: 0.04, type: 'lowpass', frequency: 700 * pitch })
  sweep(out, { at: at + 0.003, loud: 0.5 * loud, seconds: 0.05, from: 330 * pitch, to: 170 * pitch, glide: 0.03, wave: 'triangle' })
  burst(out, { at: at + 0.072, loud: 0.26 * loud, seconds: 0.014, type: 'bandpass', frequency: 3_300 * pitch, Q: 1 })
}

/** Air that comes out of something round. */
const bubble = (out: AudioNode, at: number, from: number, to: number, loud = 1, seconds = 0.1) => sweep(out, { at, loud: 0.8 * loud, seconds, from, to, glide: seconds * 0.75, attack: 0.004 })

/** Soft tones of an interface, one after the other. */
function tones(out: AudioNode, notes: [at: number, pitch: number][], seconds: number, loud = 1) {
  const { context } = out
  for (const [at, pitch] of notes) {
    for (const [ratio, gain] of [[1, 0.4], [2, 0.08], [3, 0.03]]) {
      const source = new OscillatorNode(context, { frequency: hz(pitch) * ratio })
      chain(source, envelope(context, { at, peak: gain * loud, attack: 0.008, decay: seconds, keep: 0, until: at + seconds, release: 0.05 }), out)
      source.start(at)
      source.stop(at + seconds + 0.2)
    }
  }
}

/** Notes that sound well together in any order. */
const PENTATONIC = [0, 2, 4, 7, 9]

export const RECIPES: Record<EffectId, (stage: Stage, seconds: number) => void> = {
  whoosh(stage, seconds) {
    const out = stage.bus({ room: 0.12 })
    rush(out, { seconds, path: [320, 2_300, 520], from: -0.55 })
    rush(out, { seconds, path: [150, 620, 190], loud: 0.9, from: -0.35 })
    rush(out, { seconds: seconds * 0.8, at: seconds * 0.1, path: [2_400, 6_500, 2_600], loud: 0.3, from: -0.7 })
  },
  'whoosh-soft'(stage, seconds) {
    const out = stage.bus({ room: 0.18 })
    rush(out, { seconds, path: [220, 1_050, 300], peak: 0.5, Q: 0.7, from: -0.35 })
    rush(out, { seconds, path: [110, 330, 130], peak: 0.5, loud: 0.9 })
  },
  'whoosh-fast'(stage, seconds) {
    const out = stage.bus({ room: 0.08 })
    rush(out, { seconds, path: [620, 4_300, 1_100], peak: 0.4, Q: 1.1, from: -0.7 })
    rush(out, { seconds, path: [260, 1_100, 320], peak: 0.4, loud: 0.8, from: -0.4 })
  },
  'whoosh-deep'(stage, seconds) {
    const out = stage.bus({ room: 0.2 })
    rush(out, { seconds, path: [80, 420, 95], peak: 0.5, Q: 0.8, loud: 1.2 })
    rush(out, { seconds, path: [180, 1_300, 230], peak: 0.5, loud: 0.42, from: -0.5 })
    const low = new OscillatorNode(stage.context, { frequency: 42 })
    low.frequency.setValueAtTime(42, 0)
    low.frequency.exponentialRampToValueAtTime(88, seconds * 0.5)
    low.frequency.exponentialRampToValueAtTime(40, seconds)
    const loudness = new GainNode(stage.context, { gain: 0 })
    loudness.gain.setValueCurveAtTime(swell(0.5).map((v) => v * 0.3), 0, seconds)
    chain(low, loudness, out)
    low.start(0)
    low.stop(seconds)
  },
  'whoosh-up'(stage, seconds) {
    const out = stage.bus({ room: 0.14 })
    rush(out, { seconds, path: [260, 5_200, 7_600], peak: 0.8, Q: 1.3 })
    rush(out, { seconds, path: [130, 1_500, 2_200], peak: 0.78, loud: 0.7 })
  },
  air(stage, seconds) {
    const out = stage.bus({ room: 0.25, high: 700 })
    rush(out, { seconds, path: [1_500, 3_600, 1_700], peak: 0.4, Q: 0.5, loud: 0.8, from: -0.25 })
    rush(out, { seconds, path: [5_200, 8_200, 5_600], peak: 0.45, Q: 0.6, loud: 0.45, from: 0.25 })
  },

  click: (stage) => tick(stage.bus(), 0.001),
  'double-click'(stage) {
    const out = stage.bus()
    tick(out, 0.001)
    tick(out, 0.125, 0.85, 1.06)
  },
  mouse(stage) {
    const out = stage.bus()
    tick(out, 0.001, 0.8, 0.78)
    sweep(out, { at: 0.001, loud: 0.45, seconds: 0.03, from: 260, to: 150, glide: 0.02, wave: 'triangle' })
    tick(out, 0.085, 0.42, 1.15)
  },
  key: (stage) => press(stage.bus({ room: 0.03 }), 0.001),
  typing(stage, seconds) {
    const out = stage.bus({ room: 0.04 })
    const next = chance(12)
    // Whoever types does it in runs, with a breath now and then.
    for (let at = 0.001, i = 0; at < seconds - 0.14; at += (i % 5 === 4 ? 0.17 : 0.085) + next() * 0.05, i++) press(out, at, 0.6 + next() * 0.4, 0.86 + next() * 0.3)
  },
  switch(stage) {
    const out = stage.bus({ room: 0.03 })
    tick(out, 0.001, 0.55, 1.25)
    tick(out, 0.034, 1, 0.72)
    sweep(out, { at: 0.034, loud: 0.5, seconds: 0.05, from: 420, to: 210, glide: 0.03, wave: 'triangle' })
  },
  shutter(stage) {
    const out = stage.bus({ room: 0.05 })
    burst(out, { at: 0.001, loud: 0.9, seconds: 0.05, type: 'bandpass', frequency: 2_600, Q: 0.6 })
    sweep(out, { at: 0.001, loud: 0.4, seconds: 0.05, from: 300, to: 120, glide: 0.04, wave: 'triangle' })
    burst(out, { at: 0.055, loud: 0.28, seconds: 0.09, type: 'bandpass', frequency: 4_800, Q: 0.7, attack: 0.02 })
    burst(out, { at: 0.142, loud: 1, seconds: 0.06, type: 'bandpass', frequency: 1_900, Q: 0.6 })
    tick(out, 0.15, 0.5, 0.9)
  },

  pop(stage) {
    const out = stage.bus({ room: 0.03 })
    sweep(out, { at: 0.001, loud: 0.95, seconds: 0.075, from: 310, to: 900, glide: 0.05, attack: 0.002 })
    burst(out, { at: 0.001, loud: 0.3, seconds: 0.01, type: 'bandpass', frequency: 1_800 })
  },
  bubble: (stage) => bubble(stage.bus({ room: 0.08 }), 0.001, 330, 1_300, 1, 0.13),
  drop(stage) {
    const out = stage.bus({ room: 0.22 })
    bubble(out, 0.001, 640, 1_650, 1, 0.075)
    bubble(out, 0.105, 980, 2_300, 0.42, 0.06)
    bubble(out, 0.175, 860, 1_900, 0.16, 0.05)
  },
  cork(stage) {
    const out = stage.bus({ room: 0.12 })
    burst(out, { at: 0.001, loud: 1, seconds: 0.016, type: 'bandpass', frequency: 1_100, Q: 0.8 })
    sweep(out, { at: 0.001, loud: 1, seconds: 0.085, from: 170, to: 520, glide: 0.035, attack: 0.002 })
    burst(out, { at: 0.02, loud: 0.14, seconds: 0.12, type: 'highpass', frequency: 3_000, attack: 0.015 })
  },
  bubbles(stage) {
    const out = stage.bus({ room: 0.12 })
    const next = chance(21)
    for (let i = 0; i < 8; i++) {
      const from = 300 + next() * 420 + i * 45
      bubble(out, 0.001 + i * 0.078 + next() * 0.02, from, from * (2.1 + next()), 0.45 + next() * 0.5, 0.07 + next() * 0.05)
    }
  },

  notification(stage) {
    const out = stage.bus({ room: 0.16 })
    glass(out, { at: 0.001, pitch: 76 }, 0.55)
    glass(out, { at: 0.13, pitch: 83, loud: 1.1 }, 0.6)
  },
  message(stage) {
    const out = stage.bus({ room: 0.08 })
    sweep(out, { at: 0.001, loud: 0.5, seconds: 0.12, from: 520, to: 780, glide: 0.06, attack: 0.004 })
    sweep(out, { at: 0.095, loud: 0.7, seconds: 0.22, from: 780, to: 1_175, glide: 0.05, attack: 0.004 })
    sweep(out, { at: 0.095, loud: 0.1, seconds: 0.1, from: 1_560, to: 2_350, glide: 0.05, attack: 0.004 })
  },
  success(stage) {
    const out = stage.bus({ room: 0.18 })
    for (const [at, pitch, loud] of [[0.001, 72, 0.75], [0.09, 76, 0.85], [0.18, 79, 0.95], [0.29, 84, 1.15]]) glass(out, { at, pitch, loud }, 0.5)
    tones(out, [[0.29, 60], [0.29, 67]], 0.6, 0.35)
  },
  error(stage) {
    const out = stage.bus({ room: 0.06, low: 2_600 })
    for (const [at, pitch] of [[0.001, 58], [0.16, 53]]) {
      sweep(out, { at, loud: 0.55, seconds: 0.26, from: hz(pitch), to: hz(pitch - 0.4), glide: 0.2, wave: 'triangle', attack: 0.004 })
      sweep(out, { at, loud: 0.14, seconds: 0.2, from: hz(pitch + 0.25), to: hz(pitch - 0.2), glide: 0.2, wave: 'square', attack: 0.004 })
    }
  },
  open(stage, seconds) {
    const out = stage.bus({ room: 0.1 })
    tones(out, [[0.001, 67], [0.075, 74]], 0.18, 0.9)
    rush(out, { seconds: seconds * 0.8, path: [500, 2_600, 3_800], peak: 0.6, loud: 0.2 })
  },
  close(stage, seconds) {
    const out = stage.bus({ room: 0.1 })
    tones(out, [[0.001, 74], [0.075, 67]], 0.18, 0.9)
    rush(out, { seconds: seconds * 0.8, path: [3_600, 1_900, 450], peak: 0.3, loud: 0.2 })
  },

  impact(stage) {
    const out = stage.bus({ room: 0.4 })
    const loudness = envelope(stage.context, { at: 0.001, peak: 0.9, attack: 0.003, decay: 1.3, keep: 0, until: 1.4, release: 0.3 })
    const low = new OscillatorNode(stage.context, { frequency: 110 })
    low.frequency.setValueAtTime(110, 0.001)
    low.frequency.exponentialRampToValueAtTime(44, 0.16)
    low.frequency.exponentialRampToValueAtTime(34, 1.6)
    chain(low, drive(stage.context), loudness, out)
    low.start(0)
    low.stop(1.8)
    burst(out, { at: 0.001, loud: 1, seconds: 0.07, type: 'lowpass', frequency: 2_600 })
    burst(out, { at: 0.001, loud: 0.55, seconds: 0.7, type: 'lowpass', frequency: 420 })
    burst(out, { at: 0.004, loud: 0.12, seconds: 0.5, type: 'bandpass', frequency: 3_000, Q: 0.6 })
  },
  riser(stage, seconds) {
    const { context } = stage
    const out = stage.bus({ room: 0.2 })
    const climb = Float32Array.from({ length: 129 }, (_, i) => (i < 127 ? 0.03 + 0.97 * (i / 126) ** 2.6 : 0))
    rush(out, { seconds, path: [280, 7_000, 8_200], peak: 0.97, Q: 1.6, loud: 0.8 })
    const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 260, Q: 3 })
    filter.frequency.setValueAtTime(260, 0)
    filter.frequency.exponentialRampToValueAtTime(5_200, seconds)
    const loudness = new GainNode(context, { gain: 0 })
    loudness.gain.setValueCurveAtTime(climb.map((v) => v * 0.3), 0, seconds)
    chain(filter, loudness, out)
    for (const detune of [-14, 0, 13]) {
      const source = new OscillatorNode(context, { type: 'sawtooth', frequency: hz(48), detune })
      source.frequency.setValueAtTime(hz(48), 0)
      source.frequency.exponentialRampToValueAtTime(hz(72), seconds)
      source.connect(filter)
      source.start(0)
      source.stop(seconds)
    }
  },
  shimmer(stage) {
    const next = chance(5)
    for (let i = 0; i < 14; i++) {
      const out = stage.bus({ room: 0.45, pan: next() * 1.4 - 0.7 })
      const step = Math.min(14, i + Math.floor(next() * 3))
      glass(out, { at: 0.001 + i * 0.052 + next() * 0.02, pitch: 81 + PENTATONIC[step % 5] + 12 * Math.floor(step / 5) - 5, loud: 0.35 + 0.65 * next() }, 0.45)
    }
    rush(stage.bus({ room: 0.3, high: 4_000 }), { seconds: 1.1, path: [6_000, 9_500, 7_500], peak: 0.35, Q: 0.7, loud: 0.12 })
  },
  bell: (stage) => churchBell(stage.bus({ room: 0.2 }), { at: 0.001, pitch: 74, loud: 1.4 }),
  glitch(stage, seconds) {
    const { context } = stage
    // Rounded to a few steps, as if it had lost most of its data.
    const crushed = new WaveShaperNode(context, { curve: Float32Array.from({ length: 1_024 }, (_, i) => Math.round((i / 511.5 - 1) * 5) / 5) })
    chain(crushed, stage.bus({ gain: 0.8, high: 160 }))
    const next = chance(77)
    for (let at = 0.001; at < seconds - 0.09; ) {
      const length = [0.022, 0.034, 0.045, 0.068][Math.floor(next() * 4)]
      const kind = next()
      if (kind < 0.5) sweep(crushed, { at, loud: 0.6, seconds: length * 1.6, from: 160 + next() ** 2 * 3_200, to: 90 + next() * 1_800, glide: length, wave: 'square' })
      else if (kind < 0.85) burst(crushed, { at, loud: 1, seconds: length, type: 'bandpass', frequency: 900 + next() * 5_200, Q: 2 })
      at += length * (next() < 0.35 ? 2 : 1.05)
    }
  },
}
