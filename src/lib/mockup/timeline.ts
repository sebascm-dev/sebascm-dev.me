// The timeline: how much room a second takes, what its ruler says and where the
// film has got to. Times are in ms and, unless told otherwise, of the film.

import { holdTextClip, snapTime, textClips, type Span } from './animation'
import { getActiveSlide, selectSlide, updateActiveSlide, type StudioDoc } from './document'
import { clipAt, sceneAt, type Scene } from './film'

// ─── Room ───────────────────────────────────────────────────────────────────

/** Px a second takes, from the furthest to the closest. */
export const SCALE = { min: 12, max: 1_300, rest: 125 }

/** Px of a second for a position of the zoom, from 0 to 100: each step enlarges it as much. */
export const scaleFrom = (zoom: number): number => SCALE.min * (SCALE.max / SCALE.min) ** (zoom / 100)
export const zoomFrom = (scale: number): number => (100 * Math.log(scale / SCALE.min)) / Math.log(SCALE.max / SCALE.min)

/** Lengths of time a ruler can name. */
const STEPS = [100, 250, 500, 1_000, 2_000, 5_000]
/** Least room between two names, in px. Those that are not of a whole second are longer. */
const APART = { whole: 60, broken: 110 }

/** Ms between two names of the ruler, and between two of its marks: seconds without room for their name are marked all the same. */
export function rulerSteps(scale: number): { named: number; marked: number } {
  const named = STEPS.find((ms) => (ms / 1_000) * scale >= (ms < 1_000 ? APART.broken : APART.whole)) ?? STEPS[STEPS.length - 1]
  return { named, marked: Math.min(named, 1_000) }
}

/** Ms the ruler goes on once a film is over: ten seconds, or fewer when they would take too much room. */
export const rulerRest = (scale: number): number => Math.min(10, Math.ceil(2_000 / scale)) * 1_000

// ─── Names ──────────────────────────────────────────────────────────────────

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** What a clock would say: `0:07`. */
export const clockTime = (ms: number): string => minutes(Math.max(0, ms) / 1_000 + 1e-6)

/** The name of a mark of the ruler: `0`, `0:07`, `0:07,5`. */
export function markName(ms: number): string {
  if (ms === 0) return '0'
  const rest = ms % 1_000
  return clockTime(ms) + (rest === 0 ? '' : `,${String(rest).padStart(3, '0').replace(/0+$/, '')}`)
}

/** A length of time in words: `1,5 s`. */
export const secondsName = (ms: number): string => `${String(Math.round(ms / 10) / 100).replace('.', ',')} s`

/** How long a file is: `0,6 s` or, from ten seconds on, `1:20`. */
export const lengthName = (ms: number): string => (ms < 9_950 ? secondsName(Math.round(ms / 100) * 100) : clockTime(ms))

// ─── Moments ────────────────────────────────────────────────────────────────

/** A slide, and the time since it came. */
export type Moment = { slideId: string; at: number }

/** The last instant of something that still belongs to it. */
const LAST = 1

export function timeOf(scenes: Scene[], { slideId, at }: Moment): number {
  const scene = scenes.find(({ slide }) => slide.id === slideId)
  return scene ? Math.min(scene.end, scene.start + at) : 0
}

/** What is on at a time. The very end still belongs to the last slide. */
export function momentAt(scenes: Scene[], time: number): Moment {
  const { slide, start, end } = sceneAt(scenes, Math.max(0, time))
  return { slideId: slide.id, at: Math.min(end - LAST, Math.max(start, time)) - start }
}

const lengthOf = (scenes: Scene[]) => scenes[scenes.length - 1].end

/** Whether there is nothing left to play. */
export const isOver = (scenes: Scene[], moment: Moment): boolean => timeOf(scenes, moment) >= lengthOf(scenes) - LAST

/** Where the film gets to from a moment, after a while: when it ends, it starts again. */
export const playFrom = (scenes: Scene[], moment: Moment, passed: number): Moment => momentAt(scenes, (timeOf(scenes, moment) + passed) % lengthOf(scenes))

/** The document once the playhead is somewhere: the slide that is on is the one being edited, and so are the words in sight. */
export function lookAt(doc: StudioDoc, { slideId, at }: Moment): StudioDoc {
  const chosen = selectSlide(doc, slideId)
  if (!doc.animated) return chosen
  const clip = clipAt(textClips(getActiveSlide(chosen)), at)
  // Without words of its own, it is already in hand.
  return clip?.block ? updateActiveSlide(chosen, (slide) => holdTextClip(slide, clip.id)) : chosen
}

/** Time over a cut within which going back means to the slide before. */
const JUST_CUT = 300

/** The start of the slide that is on, or of the one before when it has just come. */
export function cutBefore(scenes: Scene[], time: number): number {
  const { start, index } = sceneAt(scenes, time)
  return time - start > JUST_CUT || index === 0 ? start : scenes[index - 1].start
}

/** The start of the next slide, or the end of the film. */
export function cutAfter(scenes: Scene[], time: number): number {
  const { end, index } = sceneAt(scenes, time)
  return index === scenes.length - 1 ? end - LAST : end
}

// ─── Dragging ───────────────────────────────────────────────────────────────

/** Start of a block dragged to a time, if either of its ends is close enough to a mark. */
export function snapSpan({ start, end }: Span, to: number, marks: number[], reach: number): number {
  const length = end - start
  const [head, tail] = [snapTime(to, marks, reach), snapTime(to + length, marks, reach) - length]
  if (head === to) return tail
  return tail === to || Math.abs(head - to) <= Math.abs(tail - to) ? head : tail
}
