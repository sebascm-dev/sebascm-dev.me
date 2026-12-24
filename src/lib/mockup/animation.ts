// What moves in a slide, and when: the model, and what the timeline does to it.
// Times are in ms, and those of a slide count from its start.

import { findMockupMotion, findTextMotion, type CurveId, type EmphasisId, type MockupMotionId, type TextMotionId, type TextOrder, type TextUnit } from './motion'
import { placementOf, type Placed } from './layouts'
import type { MockupState } from './state'
import { createId } from './text'

// ─── The model ──────────────────────────────────────────────────────────────

/** Whether the devices of a group go at once or one after the other. */
export type Turns = {
  by: 'all' | 'device'
  /** What each device waits for the one before, in % of what it takes. */
  stagger: number
}

/** How the mockup comes, or how it goes. */
export type MockupMotion = Turns & { id: MockupMotionId; duration: number; curve: CurveId }

export type Span = { start: number; end: number }

/** A stretch in which the camera is somewhere else. */
export type Move = Placed &
  Span &
  Turns & {
    id: string
    hidden: boolean
    /** Composition of a group meanwhile, when it is not that of the slide. */
    arrangementId: string | null
    /** What the camera takes to get there, and to come back. */
    ramp: number
    curve: CurveId
    /** Blurs what is around the mockup meanwhile. */
    portrait: boolean
  }

export type TextMotion = {
  id: TextMotionId
  /** Of all the pieces together. */
  duration: number
  unit: TextUnit
  order: TextOrder
  /** Part of that time dealt out among the pieces, in %. */
  stagger: number
}

export type TextEmphasis = {
  id: EmphasisId
  unit: TextUnit
  /** Strength in %, 25 = as it was designed. */
  amount: number
  /** Of one time round. */
  period: number
}

/** Slow drift of the whole text while it is in sight: -1, 0 or 1 on each axis. */
export type TextDrift = { scale: number; x: number; y: number }

const BLOCK_KEYS = ['texts', 'textSize', 'textGap', 'textPosition', 'textAlign', 'textVerticalAlign', 'textWidth', 'gapToMockup'] as const
/** The words of a slide and how they are set. */
export type TextBlockState = Pick<MockupState, (typeof BLOCK_KEYS)[number]>

/** A stretch in which there is a text. */
export type TextClip = Span & {
  id: string
  hidden: boolean
  enter: TextMotion | null
  emphasis: TextEmphasis | null
  exit: TextMotion | null
  /** Changing the entrance changes the exit too, so that it leaves the way it came. */
  mirror: boolean
  drift: TextDrift
  /** Its words; those of the clip in hand are the ones of the slide, and it has null. */
  block: TextBlockState | null
}

export type TransitionId = 'left' | 'right' | 'zoom' | 'flash' | 'blink'

export type SlideAnimation = {
  duration: number
  /** The background follows the camera from further away. */
  parallax: boolean
  /** How it gives way to the next slide. */
  transition: { id: TransitionId; duration: number } | null
  enter: MockupMotion | null
  exit: MockupMotion | null
  moves: Move[]
  texts: TextClip[]
  /** Text clip whose words are those of the slide. */
  held: string | null
}

export const TRANSITIONS: { id: TransitionId; label: string }[] = [
  { id: 'left', label: 'Paralaje a la izquierda' },
  { id: 'right', label: 'Paralaje a la derecha' },
  { id: 'zoom', label: 'Paralaje con zoom' },
  { id: 'flash', label: 'Destello' },
  { id: 'blink', label: 'Parpadeo' },
]

/** Longest and shortest of everything that has a length. */
export const TIMES = {
  slide: { min: 1_000, max: 120_000 },
  /** Of a block of the timeline. */
  clip: { min: 200, max: 120_000 },
  /** Of an entrance, an exit, a transition or the way of the camera. */
  motion: { min: 100, max: 4_000 },
  period: { min: 300, max: 6_000 },
} as const

/** Length of a block that has just been added. */
export const NEW_CLIP = 1_000

export const DEFAULT_ANIMATION: SlideAnimation = { duration: 10_000, parallax: true, transition: null, enter: null, exit: null, moves: [], texts: [], held: null }
export const DEFAULT_TRANSITION: NonNullable<SlideAnimation['transition']> = { id: 'left', duration: 1_000 }

const TOGETHER: Turns = { by: 'all', stagger: 30 }

/** A motion of the mockup as it was designed, keeping the times of the one it replaces. */
export const createMockupMotion = (id: MockupMotionId, from?: MockupMotion | null): MockupMotion => ({ ...TOGETHER, duration: 1_000, ...from, id, curve: findMockupMotion(id).curve })

export const createTextMotion = (id: TextMotionId, from?: TextMotion | null): TextMotion => ({ order: 'forward', stagger: 33, duration: 1_000, ...from, id, unit: findTextMotion(id).unit })

export const createMove = (at: Placed, span: Span): Move => ({
  id: createId('move'),
  ...span,
  ...placementOf(at),
  home: at.home,
  hidden: false,
  arrangementId: null,
  ramp: 1_000,
  curve: 'spring',
  ...TOGETHER,
  portrait: false,
})

const NO_DRIFT: TextDrift = { scale: 0, x: 0, y: 0 }

export const createTextClip = (span: Span, block: TextBlockState | null = null): TextClip => ({
  id: createId('clip'),
  ...span,
  hidden: false,
  enter: null,
  emphasis: null,
  exit: null,
  mirror: true,
  drift: NO_DRIFT,
  block,
})

export const blockOf = (state: MockupState): TextBlockState => Object.fromEntries(BLOCK_KEYS.map((key) => [key, state[key]])) as TextBlockState

/** What the panels change of a clip, with its exit after its entrance when they go together. */
export function patchTextClip(clip: TextClip, patch: Partial<TextClip>): TextClip {
  const next = { ...clip, ...patch }
  if (!next.mirror) return next
  if ('enter' in patch || patch.mirror) return { ...next, exit: next.enter }
  return 'exit' in patch ? { ...next, enter: next.exit } : next
}

// ─── Blocks on a track ──────────────────────────────────────────────────────

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
/** Times are kept to the hundredth of a second. */
const toCentiseconds = (time: number) => Math.round(time / 10) * 10

/** The room left between some blocks, in order. */
export function gapsBetween(spans: Span[], total: number): Span[] {
  const gaps: Span[] = []
  let at = 0
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    if (start > at) gaps.push({ start: at, end: start })
    at = Math.max(at, end)
  }
  if (at < total) gaps.push({ start: at, end: total })
  return gaps
}

/** Where a new block goes when it is asked for at a time: as long as wanted, or as there is room for. */
export function roomAt(spans: Span[], at: number, length: number, total: number): Span | null {
  const gap = gapsBetween(spans, total).find(({ start, end }) => at >= start && at < end)
  if (!gap || gap.end - gap.start < TIMES.clip.min) return null
  const size = Math.min(length, gap.end - gap.start)
  const start = clamp(toCentiseconds(at), gap.start, gap.end - size)
  return { start, end: start + size }
}

/** Where a block being dragged ends up: the nearest place in which it fits. */
export function slideSpan({ start, end }: Span, others: Span[], to: number, total: number): Span {
  const length = end - start
  const places = gapsBetween(others, total)
    .filter((gap) => gap.end - gap.start >= length)
    .map((gap) => clamp(toCentiseconds(to), gap.start, gap.end - length))
  const best = places.reduce((a, b) => (Math.abs(b - to) < Math.abs(a - to) ? b : a), places[0] ?? start)
  return { start: best, end: best + length }
}

/** Where one of the ends of a block ends up: no further than its neighbours, and never too close to the other. */
export function resizeSpan({ start, end }: Span, others: Span[], edge: 'start' | 'end', to: number, total: number): Span {
  const at = toCentiseconds(to)
  if (edge === 'start') {
    const wall = Math.max(0, ...others.filter((o) => o.end <= start).map((o) => o.end))
    return { start: clamp(at, wall, end - TIMES.clip.min), end }
  }
  const wall = Math.min(total, ...others.filter((o) => o.start >= end).map((o) => o.start))
  return { start, end: clamp(at, start + TIMES.clip.min, wall) }
}

/** A time moved to the nearest mark, if one is close enough. */
export function snapTime(time: number, marks: number[], reach: number): number {
  const nearest = marks.reduce((best, mark) => (Math.abs(mark - time) < Math.abs(best - time) ? mark : best), Infinity)
  return Math.abs(nearest - time) <= reach ? nearest : time
}

const byStart = <T extends Span>(list: T[]): T[] => [...list].sort((a, b) => a.start - b.start)

/** A list of blocks with one more, in order. */
export const withClip = <T extends Span>(list: T[], clip: T): T[] => byStart([...list, clip])

/** A list of blocks with one of them changed; the same list if it stays as it was. */
export function changeClip<T extends Span & { id: string }>(list: T[], id: string, change: (clip: T) => T): T[] {
  const next = list.map((clip) => (clip.id === id ? change(clip) : clip))
  return next.some((clip, i) => clip !== list[i]) ? byStart(next) : list
}

/** A copy of a block right after it, or in the first room after that; null when there is none. */
export function duplicateClip<T extends Span & { id: string }>(list: T[], id: string, total: number): T | null {
  const clip = list.find((c) => c.id === id)
  if (!clip) return null
  const length = clip.end - clip.start
  const room = gapsBetween(list, total).find((gap) => gap.end > clip.end && gap.end - Math.max(gap.start, clip.end) >= length)
  if (!room) return null
  const start = Math.max(room.start, clip.end)
  return { ...clip, id: createId(id.split('-')[0]), start, end: start + length }
}

/** Blocks once the slide lasts something else: those that reached its end still do. */
function refit<T extends Span>(list: T[], before: number, after: number): T[] {
  return list
    .filter((clip) => clip.start <= after - TIMES.clip.min)
    .map((clip) => {
      const end = clip.end >= before ? after : Math.min(clip.end, after)
      return end === clip.end ? clip : { ...clip, end }
    })
}

export function lasting(animation: SlideAnimation, duration: number): SlideAnimation {
  const after = toCentiseconds(clamp(duration, TIMES.slide.min, TIMES.slide.max))
  if (after === animation.duration) return animation
  const texts = refit(animation.texts, animation.duration, after)
  // The words of the clip in hand are those of the slide: it stays, however short.
  const held = animation.texts.find((clip) => clip.id === animation.held)
  if (held && !texts.some((clip) => clip.id === held.id)) texts.push({ ...held, start: after - TIMES.clip.min, end: after })
  return { ...animation, duration: after, moves: refit(animation.moves, animation.duration, after), texts: byStart(texts) }
}

// ─── Texts ──────────────────────────────────────────────────────────────────

type Written = { state: MockupState; animation: SlideAnimation }

/**
 * The text clips of a slide. One whose words were written before it had any
 * animation has a single clip, as long as the slide.
 */
export function textClips({ state, animation }: Written): TextClip[] {
  if (animation.texts.length > 0) return state.texts.length > 0 ? animation.texts : animation.texts.filter((clip) => clip.id !== animation.held)
  return state.texts.length > 0 ? [impliedClip(animation.duration)] : []
}

const implied = new Map<number, TextClip>()
function impliedClip(duration: number): TextClip {
  let clip = implied.get(duration)
  if (!clip) implied.set(duration, (clip = { ...createTextClip({ start: 0, end: duration }), id: 'clip-first' }))
  return clip
}

/** A slide whose clips are all written down, ready to be changed. */
export function withTextClips<T extends Written>(slide: T): T {
  const texts = textClips(slide)
  const held = texts.some((clip) => clip.id === slide.animation.held) ? slide.animation.held : (texts.find((clip) => !clip.block)?.id ?? null)
  if (texts === slide.animation.texts && held === slide.animation.held) return slide
  return { ...slide, animation: { ...slide.animation, texts, held } }
}

/** Words of a clip, wherever they are. */
export const wordsOfClip = (state: MockupState, clip: TextClip): TextBlockState => clip.block ?? state

/** Takes a clip in hand: its words become those of the slide, and the ones it had go back to their clip. */
export function holdTextClip<T extends Written>(slide: T, id: string): T {
  const ready = withTextClips(slide)
  const { animation, state } = ready
  const clip = animation.texts.find((c) => c.id === id)
  if (!clip || animation.held === id) return ready
  const texts = animation.texts.map((c) => (c.id === id ? { ...c, block: null } : c.id === animation.held ? { ...c, block: blockOf(state) } : c))
  return { ...ready, state: { ...state, ...clip.block }, animation: { ...animation, texts, held: id } }
}

/** Takes a clip away. If it was the one in hand, the nearest takes its place. */
export function removeTextClip<T extends Written>(slide: T, id: string): T {
  const ready = withTextClips(slide)
  const at = ready.animation.texts.findIndex((clip) => clip.id === id)
  if (at === -1) return slide
  const next = ready.animation.texts[at + 1] ?? ready.animation.texts[at - 1]
  const { state, animation } = next && ready.animation.held === id ? holdTextClip(ready, next.id) : ready
  const texts = animation.texts.filter((clip) => clip.id !== id)
  return { ...ready, state: texts.length > 0 ? state : { ...state, texts: [] }, animation: { ...animation, texts, held: texts.length > 0 ? animation.held : null } }
}

/** Adds a clip with words of its own and takes it in hand. */
export function addTextClip<T extends Written>(slide: T, clip: TextClip & { block: TextBlockState }): T {
  const ready = withTextClips(slide)
  const texts = withClip<TextClip>(ready.animation.texts, clip)
  return holdTextClip({ ...ready, animation: { ...ready.animation, texts } }, clip.id)
}

// ─── Copies and old documents ───────────────────────────────────────────────

/** The same animation with blocks of its own, for the copy of a slide. */
export function renewed(animation: SlideAnimation): SlideAnimation {
  const texts = animation.texts.map((clip) => ({ ...clip, id: createId('clip') }))
  const held = animation.texts.findIndex((clip) => clip.id === animation.held)
  return { ...animation, moves: animation.moves.map((move) => ({ ...move, id: createId('move') })), texts, held: texts[held]?.id ?? null }
}

/** An animation saved by any earlier version, with whatever it may lack. */
export const reviveAnimation = (animation: Partial<SlideAnimation> | undefined): SlideAnimation => ({ ...DEFAULT_ANIMATION, ...animation })
