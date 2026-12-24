// Puts the sounds of a film in their place, for whoever wants to hear it: the
// speaker while it is on, or the file it is exported to.

import { envelopeOf, filmLength, heardSounds, levelAt, soundAt, soundSpan, type Sound, type StudioDoc } from '@/lib/mockup'

/** Ms it takes to come in the middle of a sound, or to leave it, without a click. */
export const EDGE = 6

/** Keeps all of it from going past what can be heard, however many sounds there are at once. */
export const createLimiter = (context: BaseAudioContext) => new DynamicsCompressorNode(context, { threshold: -4, knee: 2, ratio: 20, attack: 0.002, release: 0.12 })

/**
 * Has the sounds of a film be heard through `out`. What there is at `from` ms
 * of it is heard at second `at` of the context.
 */
export function playSounds(out: AudioNode, doc: StudioDoc, samplesOf: (sound: Sound) => AudioBuffer | undefined, { from = 0, at = 0, rate = 1 }: { from?: number; at?: number; rate?: number } = {}): AudioScheduledSourceNode[] {
  const { context } = out
  const total = filmLength(doc)
  const when = (time: number) => at + (time - from) / 1_000 / rate
  return heardSounds(doc).flatMap((clip) => {
    const buffer = samplesOf(clip.sound)
    const begin = Math.max(from, clip.start)
    const end = Math.min(total, soundSpan(clip, total).end)
    if (!buffer || end - begin < 2 * EDGE) return []

    const volume = new GainNode(context, { gain: 0 })
    const level = (time: number) => levelAt(clip, total, time)
    // A sound that is not cut has its own way to come.
    const whole = soundAt(clip, begin) === 0
    volume.gain.setValueAtTime(whole ? level(begin) : 0, when(begin))
    const turns = envelopeOf(clip, total).filter((turn) => turn.at > begin + EDGE && turn.at < end - EDGE)
    for (const turn of [{ at: begin + EDGE, level: level(begin + EDGE) }, ...turns, { at: end - EDGE, level: level(end - EDGE) }, { at: end, level: 0 }]) volume.gain.linearRampToValueAtTime(turn.level, when(turn.at))

    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate, loop: clip.kind === 'music', loopEnd: clip.sound.duration / 1_000 })
    source.connect(volume).connect(out)
    source.start(when(begin), soundAt(clip, begin) / 1_000, (end - begin) / 1_000)
    return [source]
  })
}
