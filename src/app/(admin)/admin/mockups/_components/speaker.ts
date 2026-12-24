'use client'

// Has the sounds of the film be heard along with it. A batch of them is set out
// from wherever the film is, and from then on it goes by itself: it is only set
// out again when something changes or the film goes somewhere else.

import { filmLength, heardSounds, scenesOf, timeOf, type Scene, type Sound, type StudioDoc } from '@/lib/mockup'
import { createLimiter, playSounds } from './mixer'
import type { Clock } from './player'
import { samplesOf, soundKey } from './soundBank'

/** Ms that what is heard may be away from what is seen. */
const FAR = 60
/** Seconds it takes to set out a batch, and to let go of the one before. */
const SOON = 0.03
const FADE = 0.012
/** The least a batch lasts, in ms, while what is in it goes on changing. */
const LEAST = 150

type Batch = { /** Second of the context, and ms of the film that is heard then. */ at: number; from: number; rate: number; since: number; stop: () => void }

/** A sound that is being heard on its own. */
export type Listening = { key: string; /** It is not ready yet. */ waiting: boolean; /** Ms that are left of it when it starts. */ length: number }

export type Speaker = ReturnType<typeof createSpeaker>

export function createSpeaker(clock: Clock) {
  let open = false
  let doc: StudioDoc | null = null
  let scenes: Scene[] = []
  /** What of the document can be heard, to know when it changes. */
  let heard: unknown[] = []
  let context: AudioContext | null = null
  let output: AudioNode | null = null
  let batch: Batch | null = null
  /** What is in the batch is no longer what there is to be heard. */
  let stale = false
  /** The sounds of the document that are ready. */
  let ready = new Map<string, AudioBuffer>()

  let listening: Listening | null = null
  let quieten: (() => void) | null = null
  const listeners = new Set<() => void>()
  const tell = (next: Listening | null) => {
    listening = next
    for (const listener of listeners) listener()
  }

  const wake = (): AudioContext => {
    if (!context) {
      context = new AudioContext()
      output = createLimiter(context)
      output.connect(context.destination)
      context.addEventListener('statechange', sync)
    }
    if (context.state !== 'running') void context.resume()
    return context
  }

  /** Somewhere to play for a while, and what puts an end to it. */
  const channel = (audio: AudioContext) => {
    const volume = new GainNode(audio)
    volume.connect(output!)
    const stop = (sources: AudioScheduledSourceNode[]) => () => {
      volume.gain.setTargetAtTime(0, audio.currentTime, FADE / 3)
      for (const source of sources) source.stop(audio.currentTime + 2 * FADE)
    }
    return { volume, stop }
  }
  /** Seconds from when something is played until it is heard. */
  const delay = ({ outputLatency, baseLatency }: AudioContext) => outputLatency || baseLatency || 0

  const hush = () => {
    batch?.stop()
    batch = null
  }

  function sync() {
    const { moment, playing, rate, quiet } = clock.get()
    if (!open || !doc || !playing || quiet || document.hidden) return hush()
    if (listening) listen(null)
    if (heardSounds(doc).length === 0) return hush()
    const audio = wake()
    // It cannot be heard until the page is used.
    if (audio.state !== 'running') return hush()
    const time = timeOf(scenes, moment)
    if (batch) {
      const drift = batch.from + (audio.currentTime - batch.at) * 1_000 * rate - time
      const settled = !stale || performance.now() - batch.since < LEAST
      // The first time, the speakers take a while to open, and until then it does not go on.
      const opening = audio.currentTime === batch.at
      if (batch.rate === rate && settled && (opening || Math.abs(drift) < FAR)) return
    }
    hush()
    const { volume, stop } = channel(audio)
    const at = audio.currentTime
    const sources = playSounds(volume, doc, (sound) => ready.get(soundKey(sound)), { from: time + (SOON + delay(audio)) * 1_000 * rate, at: at + SOON, rate })
    batch = { at, from: time, rate, since: performance.now(), stop: stop(sources) }
    stale = false
  }

  /** Has a sound be heard on its own, once, instead of the one that was; or nothing. The film has to be still. */
  function listen(sound: Sound | null, from = 0) {
    quieten?.()
    quieten = null
    if (!sound) return listening && tell(null)
    const next: Listening = { key: soundKey(sound), waiting: true, length: sound.duration - from }
    tell(next)
    const audio = wake()
    const over = () => {
      if (listening?.key === next.key && !listening.waiting) tell(null)
    }
    samplesOf(sound).then(
      (buffer) => {
        if (listening !== next) return
        const { volume, stop } = channel(audio)
        const source = new AudioBufferSourceNode(audio, { buffer })
        source.connect(volume)
        source.start(0, from / 1_000)
        quieten = stop([source])
        const now = { ...next, waiting: false }
        source.addEventListener('ended', () => {
          if (listening === now) over()
        })
        tell(now)
      },
      () => {
        if (listening === next) tell(null)
      },
    )
  }

  return {
    listen,
    /** What is being heard on its own. */
    listening: () => listening,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    load(next: StudioDoc) {
      doc = next
      scenes = scenesOf(next)
      const now = [next.sounds, next.silent, filmLength(next)]
      if (now.some((part, i) => part !== heard[i])) stale = true
      heard = now
      const keys = new Set(next.sounds.map(({ sound }) => soundKey(sound)))
      ready = new Map([...ready].filter(([key]) => keys.has(key)))
      for (const { sound } of next.sounds) {
        const key = soundKey(sound)
        if (ready.has(key)) continue
        samplesOf(sound).then(
          (buffer) => {
            if (ready.has(key) || !doc?.sounds.some((clip) => soundKey(clip.sound) === key)) return
            ready.set(key, buffer)
            stale = true
            // It has been waited for long enough.
            if (batch) batch.since = -LEAST
          },
          () => {
            // Its file is gone: it keeps its place, in silence.
          },
        )
      }
      sync()
    },
    /** Goes after the film, until what it returns is called. */
    start() {
      open = true
      const unsubscribe = clock.subscribe(sync)
      document.addEventListener('visibilitychange', sync)
      return () => {
        open = false
        unsubscribe()
        document.removeEventListener('visibilitychange', sync)
        hush()
        listen(null)
        void context?.close()
        context = null
      }
    },
  }
}
