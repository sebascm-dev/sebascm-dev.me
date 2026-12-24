// What there is to see of a motion: the stretch of the film in which it happens,
// for the canvas to play it once, and a film with nothing else, for its card.

import { DEFAULT_ANIMATION, arrivalOf, createTextClip, passingTime, stopOf, textClips, type MockupMotion, type MoveEnd, type Passing, type SlideAnimation, type TextClip, type TextEmphasis, type TextMotion } from './animation'
import type { Slide, StudioDoc } from './document'
import { filmLength, sceneAt, scenesOf, wholeAt } from './film'
import { findEmphasis, findTextMotion, halfway } from './motion'
import type { SlidePicked } from './picks'
import { soundSpan, type SoundClip } from './sound'

// ─── On the canvas ──────────────────────────────────────────────────────────

/** A stretch of the film, and where to leave it afterwards. Times count from the start of the slide, and may go into the next one. */
export type Glimpse = { slideId: string; from: number; to: number; rest: number; /** It is there to be heard, and not only to be seen. */ heard?: boolean }

/** What is seen of how things were before they change. */
const LEAD = 300
/** The most of an emphasis that is worth waiting for. */
const ENOUGH = 2_600

/** The last instant in which all of a text is in sight. */
const lastWhole = ({ start, end, exit }: TextClip) => Math.max(start, end - Math.round(passingTime(exit, end - start)) - 1)

/** What is looked at of something: of a text, how it comes, stays or goes; of a move, one of its ends. */
export type Part = Passing | 'middle' | MoveEnd

/**
 * What there is to see of something on the timeline. Of what is not there, only
 * where it would be: a stretch without any length.
 */
export function glimpseOf(slide: Slide, picked: SlidePicked, part?: Part): Glimpse | null {
  const { duration, enter, exit, transition, moves } = slide.animation
  const stretch = (from: number, to: number, rest: number): Glimpse => ({ slideId: slide.id, from: Math.max(0, from), to, rest: Math.min(duration - 1, Math.max(0, rest)) })
  if (picked.kind === 'text') {
    const clip = textClips(slide).find(({ id }) => id === picked.id)
    if (!clip) return null
    const [whole, last] = [wholeAt(clip), lastWhole(clip)]
    if (part === 'exit') return clip.exit ? stretch(last - LEAD, clip.end, last) : stretch(last, last, last)
    if (part !== 'middle') return clip.enter ? stretch(clip.start, whole, whole) : stretch(clip.start, clip.start, clip.start)
    const { emphasis } = clip
    const until = emphasis ? Math.min(last, whole + (findEmphasis(emphasis.id).whole ? ENOUGH : Math.min(ENOUGH, 2.5 * emphasis.period))) : whole
    return stretch(whole, until, until)
  }
  if (picked.kind === 'move') {
    const move = moves.find(({ id }) => id === picked.id)
    return move ? stretch(move.start - LEAD, arrivalOf(move), stopOf(move, part === 'start' ? 'start' : 'end')) : null
  }
  const [coming, going] = [passingTime(enter, duration), passingTime(exit, duration)]
  if (picked.kind === 'enter') return stretch(0, coming, coming)
  if (picked.kind === 'exit') return exit ? stretch(duration - going - LEAD, duration, duration - going - 1) : stretch(duration, duration, duration)
  const half = (transition?.duration ?? 0) / 2
  return half > 0 ? stretch(duration - half - LEAD, duration + half + LEAD, duration - half) : stretch(duration, duration, duration)
}

/** What is worth hearing of a piece of music that has just been chosen. */
const TASTE = 8_000

/** The stretch of the film in which a sound is heard. */
export function glimpseOfSound(doc: StudioDoc, clip: SoundClip): Glimpse {
  const total = filmLength(doc)
  const { slide, start } = sceneAt(scenesOf(doc), clip.start)
  const at = clip.start - start
  return { slideId: slide.id, from: Math.max(0, at - (clip.kind === 'music' ? 0 : LEAD)), to: Math.min(total, soundSpan(clip, total).end + LEAD, clip.start + TASTE) - start, rest: at, heard: true }
}

// ─── On a card ──────────────────────────────────────────────────────────────

/** A film with nothing but a motion, that goes round, and the instant that tells most about it. */
type Demo = { length: number; still: number }
export type SlideDemo = Demo & { slides: Slide[] }
export type TextDemo = Demo & { clip: TextClip }

/** What things stay as they are before it starts again. */
const STAY = 700
/** How long a film with only an entrance or an exit is: neither takes more than half of it. */
const lengthFor = (duration: number) => duration + Math.max(STAY, duration)

const onlyWith = (slide: Slide, animation: Partial<SlideAnimation>): Slide => ({ ...slide, animation: { ...DEFAULT_ANIMATION, parallax: slide.animation.parallax, ...animation } })

/** How a mockup comes, or goes. */
export function passingDemo(slide: Slide, passing: Passing, motion: MockupMotion): SlideDemo {
  const length = lengthFor(motion.duration)
  const half = motion.duration * halfway(motion.curve)
  return { slides: [onlyWith(slide, { duration: length, [passing]: motion })], length, still: passing === 'enter' ? half : length - half }
}

/** How a slide gives way to the next one. */
export function transitionDemo(slide: Slide, next: Slide, transition: NonNullable<SlideAnimation['transition']>): SlideDemo {
  const duration = STAY + transition.duration / 2
  return { slides: [onlyWith(slide, { duration, transition }), onlyWith(next, { duration })], length: 2 * duration, still: duration + 0.1 * transition.duration }
}

/** How a text comes, or goes. */
export function textDemo(passing: Passing, motion: TextMotion): TextDemo {
  const length = lengthFor(motion.duration)
  const half = motion.duration * (motion.unit === 'block' ? halfway(findTextMotion(motion.id).curve) : 0.5)
  return { clip: { ...createTextClip({ start: 0, end: length }), [passing]: motion }, length, still: passing === 'enter' ? half : length - half }
}

/** What a text does while it is there. */
export function emphasisDemo(emphasis: TextEmphasis): TextDemo {
  const { whole } = findEmphasis(emphasis.id)
  const length = whole ? ENOUGH : 2 * emphasis.period
  // Those that go round are at their highest half a turn after they start.
  return { clip: { ...createTextClip({ start: 0, end: length }), emphasis }, length, still: whole ? length * 0.8 : 1.5 * emphasis.period }
}

/** What is on at a time of the film of a card. */
export function demoAt({ slides }: SlideDemo, time: number): { index: number; at: number } {
  const [{ animation }, next] = slides
  return next && time >= animation.duration ? { index: 1, at: time - animation.duration } : { index: 0, at: time }
}
