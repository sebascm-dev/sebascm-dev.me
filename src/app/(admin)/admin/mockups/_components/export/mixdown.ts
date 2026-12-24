// Everything there is to hear in a film, in one piece: its music and its
// effects, just as the speaker plays them, and what is heard in its videos.

import { heardSounds, playedSpan, scenesOf, type Footage, type Span, type StudioDoc } from '@/lib/mockup'
import { stretch } from '@/lib/video'
import { fileOf } from '../files'
import { EDGE, createLimiter, playSounds } from '../mixer'
import { samplesOf, soundKey } from '../soundBank'

/** Samples of a second. */
const RATE = 48_000
/** Samples that the limiter keeps to itself before it lets any out. */
const HELD = 0.006 * RATE

const samples = (ms: number) => Math.round((ms * RATE) / 1_000)

/** The videos that are heard, and when: until they are over, or until their slide is. */
const heardVideos = (doc: StudioDoc): (Span & { footage: Footage })[] =>
  scenesOf(doc).flatMap(({ slide: { media, state }, start, end }) => {
    if (!state.hasMockup) return []
    return media.slice(0, state.count).flatMap(({ video: footage }) => {
      if (!footage?.sound) return []
      const span = playedSpan(footage)
      return [{ footage, start: start + span.start, end: Math.min(end, start + span.end) }]
    })
  })

/** What is heard of a video for some ms of the film, or null if nothing is. */
async function soundOf({ file: id, from, speed }: Footage, length: number): Promise<AudioBuffer | null> {
  const file = await fileOf(id)
  if (!file) return null
  // Most screen recordings have no sound at all.
  const whole = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer()).catch(() => null)
  if (!whole) return null
  const channels = Array.from({ length: whole.numberOfChannels }, (_, i) => whole.getChannelData(i).subarray(samples(from), samples(from + length * speed)))
  if (channels[0].length === 0) return null
  const played = stretch(channels, speed, RATE)
  const buffer = new AudioBuffer({ length: played[0].length, numberOfChannels: played.length, sampleRate: RATE })
  played.forEach((channel, i) => buffer.copyToChannel(channel, i))
  return buffer
}

/** @returns What is heard in a stretch of the film, or null when nothing is. */
export async function mixDown(doc: StudioDoc, { start, end }: Span): Promise<AudioBuffer | null> {
  const ready = new Map<string, AudioBuffer>()
  for (const { sound } of heardSounds(doc)) {
    const buffer = await samplesOf(sound).catch(() => null)
    if (buffer) ready.set(soundKey(sound), buffer)
  }

  const length = samples(end - start)
  const context = new OfflineAudioContext(2, length + HELD, RATE)
  const out = createLimiter(context)
  out.connect(context.destination)
  let count = playSounds(out, doc, (sound) => ready.get(soundKey(sound)), { from: start }).length

  for (const { footage, ...span } of heardVideos(doc)) {
    if (span.start >= end || span.end <= start) continue
    const buffer = await soundOf(footage, span.end - span.start)
    if (!buffer) continue
    const [from, to] = [(span.start - start) / 1_000, (span.end - start) / 1_000]
    const edge = Math.min(EDGE / 1_000, (to - from) / 2)
    const volume = new GainNode(context, { gain: 0 })
    volume.gain.setValueAtTime(0, from).linearRampToValueAtTime(1, from + edge).setValueAtTime(1, to - edge).linearRampToValueAtTime(0, to)
    const source = new AudioBufferSourceNode(context, { buffer })
    source.connect(volume).connect(out)
    source.start(from)
    count++
  }
  if (count === 0) return null

  const mix = await context.startRendering()
  const heard = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE })
  for (let i = 0; i < 2; i++) heard.copyToChannel(mix.getChannelData(i).subarray(HELD) as Float32Array<ArrayBuffer>, i)
  return heard
}
