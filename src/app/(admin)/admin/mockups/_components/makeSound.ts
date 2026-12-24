// Plays the sounds of the studio into memory, faster than they last, and
// leaves them all as loud as each other.

import { EFFECTS, MUSIC, pieceLength, type EffectId, type MusicId } from '@/lib/mockup'
import { Score } from './score'
import { chain, createStage, RATE } from './synth'
import { RECIPES } from './synthEffects'
import { PIECES } from './synthMusic'

/** Seconds that a piece goes on ringing once it is over. */
const TAIL = 3.5
/** Samples that a context goes through at a time, and those that a compressor is late. */
const QUANTUM = 128
const LATE = Math.floor(0.006 * RATE)
/** How loud a sound is once it is settled, and as far as any moment of it may go. */
const LEVEL = { music: 0.09, effect: 0.18, peak: 0.84 }
/** Seconds of sound that the ear takes as one thing. */
const WINDOW = 0.1

const channelsOf = (buffer: AudioBuffer): Float32Array<ArrayBuffer>[] => Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i))

/** How loud each moment is, without what is too low for most speakers. */
function loudnessOf(channels: Float32Array[], size: number): number[] {
  const energy = Array.from({ length: Math.ceil(channels[0].length / size) }, () => 0)
  const keep = 1 / (1 + (2 * Math.PI * 150) / RATE)
  for (const channel of channels) {
    let last = 0
    let high = 0
    for (let i = 0; i < channel.length; i++) {
      high = keep * (high + channel[i] - last)
      last = channel[i]
      energy[Math.floor(i / size)] += high * high
    }
  }
  return energy.map((sum) => Math.sqrt(sum / size / channels.length))
}

function scale(channels: Float32Array[], loud: number, target: number) {
  let peak = 0
  for (const channel of channels) for (const v of channel) peak = Math.max(peak, Math.abs(v))
  const gain = Math.min(target / (loud || 1), LEVEL.peak / (peak || 1))
  for (const channel of channels) for (let i = 0; i < channel.length; i++) channel[i] *= gain
}

async function makeEffect(id: EffectId, duration: number): Promise<AudioBuffer> {
  const seconds = duration / 1000
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE)
  RECIPES[id](createStage(context, { room: 1.4 }), seconds)
  const buffer = await context.startRendering()
  const channels = channelsOf(buffer)
  // Whatever goes on ringing is let go before the end.
  const fade = Math.round(Math.min(0.12, seconds * 0.2) * RATE)
  for (const channel of channels) for (let i = 1; i <= fade; i++) channel[channel.length - i] *= (i - 1) / fade
  scale(channels, Math.max(...loudnessOf(channels, Math.round(WINDOW * RATE))), LEVEL.effect)
  return buffer
}

/** Has a score be played while it is rendered, a bar at a time: what is not there yet costs nothing. */
function perform(context: OfflineAudioContext, { queue, beat }: Score) {
  const bars: (() => void)[][] = []
  for (const { at, play } of queue) (bars[Math.floor(at / beat / 4 + 1e-6)] ??= []).push(play)
  bars.forEach((plays, bar) => {
    const play = () => plays.forEach((start) => start())
    // Not every browser knows how to stop along the way.
    if (bar === 0 || !context.suspend) return play()
    void context.suspend((Math.floor((bar * 4 * beat * RATE) / QUANTUM) * QUANTUM) / RATE).then(() => {
      play()
      return context.resume()
    })
  })
}

/** The last touch: less of what is low, more of what is bright, and what is loud holds back the rest, which makes one thing of many instruments. */
async function master(loop: AudioBuffer): Promise<AudioBuffer> {
  // It is already at it when the loop starts, as it will be from the second time on.
  const before = Math.min(loop.length, RATE)
  const context = new OfflineAudioContext(2, before + LATE + loop.length, RATE)
  const source = new AudioBufferSourceNode(context, { buffer: loop, loop: true })
  chain(
    source,
    new BiquadFilterNode(context, { type: 'lowshelf', frequency: 130, gain: -4 }),
    new BiquadFilterNode(context, { type: 'highshelf', frequency: 2_600, gain: 4.5 }),
    new BiquadFilterNode(context, { type: 'highshelf', frequency: 11_000, gain: -7 }),
    new DynamicsCompressorNode(context, { threshold: -18, knee: 10, ratio: 2.6, attack: 0.012, release: 0.2 }),
    context.destination,
  )
  source.start(0, (loop.length - before) / RATE)
  const rendered = await context.startRendering()
  const mastered = new AudioBuffer({ length: loop.length, numberOfChannels: 2, sampleRate: RATE })
  channelsOf(rendered).forEach((channel, i) => mastered.copyToChannel(channel.subarray(before + LATE), i))
  return mastered
}

async function makePiece(id: MusicId): Promise<AudioBuffer> {
  const { bpm, bars, ...music } = MUSIC.find((piece) => piece.id === id)!
  const { write, room, echo = 0.75, swing } = PIECES[id]
  const seconds = pieceLength({ ...music, bpm, bars }) / 1000
  // Several players, each with some of the bars, take much less than one with all of them.
  const players = Math.min(bars / 2, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)))
  const turns = Array.from({ length: players + 1 }, (_, i) => Math.round((bars / players) * i))
  const playing: Promise<AudioBuffer>[] = []
  for (const [i, to] of turns.slice(1).entries()) {
    const score = new Score({ bpm, bars: [turns[i], to], swing })
    const context = new OfflineAudioContext(2, Math.ceil(((seconds * (to - turns[i])) / bars + TAIL) * RATE), RATE)
    write(createStage(context, { room, echo: echo * score.beat }), score)
    perform(context, score)
    playing.push(context.startRendering())
    // The page has things of its own to do.
    await new Promise((resolve) => setTimeout(resolve))
  }
  const parts = await Promise.all(playing)
  // Each goes on ringing over the next one, and the last, over the first.
  const loop = new AudioBuffer({ length: Math.round(seconds * RATE), numberOfChannels: 2, sampleRate: RATE })
  parts.forEach((part, i) => {
    const from = Math.round(((seconds * turns[i]) / bars) * RATE)
    channelsOf(part).forEach((channel, side) => {
      const whole = loop.getChannelData(side)
      const over = Math.max(0, from + channel.length - whole.length)
      for (let j = 0; j < channel.length - over; j++) whole[from + j] += channel[j]
      for (let j = 0; j < over; j++) whole[j] += channel[channel.length - over + j]
    })
  })
  const mastered = await master(loop)
  const channels = channelsOf(mastered)
  scale(channels, loudnessOf(channels, mastered.length)[0], LEVEL.music)
  return mastered
}

const EFFECT_TIMES = new Map<string, number>(EFFECTS.flatMap(({ sounds }) => sounds.map(({ id, duration }) => [id, duration] as const)))

/** Makes one of the sounds of the studio. */
export function makeSound(id: string): Promise<AudioBuffer> {
  const duration = EFFECT_TIMES.get(id)
  if (duration !== undefined) return makeEffect(id as EffectId, duration)
  if (id in PIECES) return makePiece(id as MusicId)
  return Promise.reject(new Error(`no such sound: ${id}`))
}
