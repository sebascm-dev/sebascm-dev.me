// What is heard in a film: music under it, and effects here and there. Unlike
// everything else, their times, in ms, are those of the whole film.

import { toCentiseconds, type Span } from './animation'
import type { StudioDoc } from './document'
import { filmLength } from './film'
import { createId } from './text'

export type SoundKind = 'music' | 'effect'

/** Something to be heard: one of the sounds of the studio or, when it is one's own, a file of the library. */
export type Sound = { id: string; own: boolean; label: string; /** Ms it lasts. */ duration: number }

export type SoundClip = {
  id: string
  kind: SoundKind
  sound: Sound
  start: number
  /** Moment of the sound with which it begins. */
  from: number
  /** Ms it takes of the film or, without a number, all that is left of it. Music starts again as many times as it needs. */
  length: number | null
  /** From 0 to 100. */
  volume: number
  /** Ms it takes to be fully heard, and to die away. */
  fadeIn: number
  fadeOut: number
  /** It has its place, but it is not heard. */
  hidden: boolean
}

export const SOUND_TIMES = {
  /** The least that is left of a clip. */
  min: 50,
  /** The longest fades. */
  fade: { music: 5_000, effect: 1_000 },
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(min, max), Math.max(min, value))
const wrap = (value: number, length: number) => ((value % length) + length) % length

export const createSoundClip = (kind: SoundKind, sound: Sound, { start = 0, length = kind === 'music' ? null : sound.duration }: { start?: number; length?: number | null } = {}): SoundClip => ({
  id: createId('sound'),
  kind,
  sound,
  start,
  from: 0,
  length,
  volume: 100,
  fadeIn: 0,
  fadeOut: kind === 'music' ? 1_000 : 0,
  hidden: false,
})

/** What it takes of a film that lasts `total`. */
export const soundSpan = ({ start, length }: SoundClip, total: number): Span => ({ start, end: length === null ? Math.max(start, total) : start + length })

/** The clips of a track that are within the film, in order; of two that start together, the shortest goes last. */
export function soundsOn({ slides, sounds }: Pick<StudioDoc, 'slides' | 'sounds'>, kind: SoundKind): SoundClip[] {
  const total = filmLength({ slides })
  const end = (clip: SoundClip) => soundSpan(clip, total).end
  return sounds.filter((clip) => clip.kind === kind && clip.start < total).sort((a, b) => a.start - b.start || end(b) - end(a))
}

/** The clips that are heard at some time. */
export const heardSounds = (doc: StudioDoc): SoundClip[] => (['music', 'effect'] as const).flatMap((kind) => (doc.silent.includes(kind) ? [] : soundsOn(doc, kind).filter(({ hidden, volume }) => !hidden && volume > 0)))

// ─── Loudness ───────────────────────────────────────────────────────────────

/** How loud a clip is, from 0 to 1, when it begins, once it is fully heard, when it starts to fade and when it is over. */
export function envelopeOf(clip: SoundClip, total: number): { at: number; level: number }[] {
  const start = clip.start
  const end = Math.min(total, soundSpan(clip, total).end)
  // Half way along the slider sounds half as loud.
  const level = (clip.volume / 100) ** 2
  const squeeze = Math.min(1, (end - start) / (clip.fadeIn + clip.fadeOut || 1))
  return [
    { at: start, level: clip.fadeIn > 0 ? 0 : level },
    { at: start + clip.fadeIn * squeeze, level },
    { at: end - clip.fadeOut * squeeze, level },
    { at: end, level: clip.fadeOut > 0 ? 0 : level },
  ]
}

export function levelAt(clip: SoundClip, total: number, time: number): number {
  const turns = envelopeOf(clip, total)
  const next = turns.findIndex(({ at }) => at > time)
  if (next <= 0) return next === 0 || time > turns[turns.length - 1].at ? 0 : turns[turns.length - 1].level
  const [a, b] = [turns[next - 1], turns[next]]
  return a.level + ((b.level - a.level) * (time - a.at)) / (b.at - a.at)
}

/** Moment of the sound that is heard at a time of the film. */
export const soundAt = ({ kind, start, from, sound }: SoundClip, time: number): number => (kind === 'music' ? wrap(from + time - start, sound.duration) : from + time - start)

// ─── Changes ────────────────────────────────────────────────────────────────

export const isSame = (a: Sound, b: Sound): boolean => a.id === b.id && a.own === b.own

/** The same document with a clip changed, or the very same one if it stays as it was. */
export function changeSound(doc: StudioDoc, id: string, change: (clip: SoundClip) => SoundClip): StudioDoc {
  const sounds = doc.sounds.map((clip) => (clip.id === id ? change(clip) : clip))
  return sounds.some((clip, i) => clip !== doc.sounds[i]) ? { ...doc, sounds } : doc
}

export const patchSound = (doc: StudioDoc, id: string, patch: Partial<SoundClip>): StudioDoc =>
  changeSound(doc, id, (clip) => (Object.entries(patch).every(([key, value]) => clip[key as keyof SoundClip] === value) ? clip : { ...clip, ...patch }))

/**
 * Puts a sound in the film. While the film is on the clip in hand, it gives way
 * to it, and so does the music that was on: two pieces are never heard at once.
 * Anywhere else, an effect goes at the time the film is, and music from there
 * on; the first piece, under all of it.
 */
export function placeSound(doc: StudioDoc, kind: SoundKind, sound: Sound, { time, inHand = null }: { time: number; inHand?: string | null }): { doc: StudioDoc; id: string } {
  const total = filmLength(doc)
  const track = soundsOn(doc, kind)
  const there = track.filter((clip) => time >= clip.start && time < soundSpan(clip, total).end)
  const old = there.find(({ id }) => id === inHand) ?? (kind === 'music' ? there.at(-1) : undefined)
  if (old) return { doc: changeSound(doc, old.id, (clip) => (isSame(clip.sound, sound) ? clip : { ...clip, sound, from: 0, length: kind === 'music' ? clip.length : sound.duration })), id: old.id }
  const at = clamp(toCentiseconds(time), 0, total - SOUND_TIMES.min)
  const next = track.find(({ start }) => start > at)
  const clip = kind === 'effect' ? createSoundClip(kind, sound, { start: at }) : createSoundClip(kind, sound, { start: track.length === 0 ? 0 : at, length: next ? next.start - at : null })
  return { doc: { ...doc, sounds: [...doc.sounds, clip] }, id: clip.id }
}

/** Moves a clip to another time, no further than the end of the film while it fits. */
export function moveSound(clip: SoundClip, to: number, total: number): SoundClip {
  const length = clip.length === null || clip.length > total ? SOUND_TIMES.min : clip.length
  const start = clamp(toCentiseconds(to), 0, total - length)
  return start === clip.start ? clip : { ...clip, start }
}

/** Takes one of its ends to another time: what is left of it is heard when it was. */
export function trimSound(clip: SoundClip, edge: 'start' | 'end', to: number, total: number): SoundClip {
  const { start, from, kind, sound } = clip
  const { end } = soundSpan(clip, total)
  const endless = kind === 'music'
  if (edge === 'end') {
    // Up to the end of the film, it goes wherever the end goes.
    if (endless && to >= total) return clip.length === null ? clip : { ...clip, length: null }
    const length = clamp(toCentiseconds(to) - start, SOUND_TIMES.min, endless ? Infinity : sound.duration - from)
    return length === clip.length ? clip : { ...clip, length }
  }
  const since = clamp(toCentiseconds(to), endless ? 0 : Math.max(0, start - from), end - SOUND_TIMES.min)
  if (since === start) return clip
  const next = from + since - start
  return { ...clip, start: since, from: endless ? wrap(next, sound.duration) : next, length: clip.length === null ? null : end - since }
}

/** Makes a track be heard, or not. */
export const silence = (doc: StudioDoc, kind: SoundKind, on: boolean): StudioDoc => (doc.silent.includes(kind) === on ? doc : { ...doc, silent: on ? [...doc.silent, kind] : doc.silent.filter((other) => other !== kind) })
