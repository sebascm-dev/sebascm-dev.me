// What moves in a slide, and when: the model, and what the timeline does to it.
// Times are in ms, and those of a slide count from its start.

import { findEmphasis, findMockupMotion, findTextMotion, reversed, type CurveId, type EmphasisId, type MockupMotionId, type TextMotionId, type TextOrder, type TextUnit } from './motion'
import { placementOf, samePlacement, strayOf, type Placed } from './layouts'
import type { MockupState } from './state'
import { createId, createText } from './text'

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

/** Where the camera is, and what it has in front. */
export type Stand = Placed & {
  /** Composition of a group meanwhile, when it is not that of the slide. */
  arrangementId: string | null
  /** Blurs what is around the mockup meanwhile. */
  portrait: boolean
}

/** A stretch in which the camera is somewhere else. */
export type Move = Stand &
  Span &
  Turns & {
    id: string
    hidden: boolean
    /** Where the camera is when the slide opens with this move; null for where the slide has it. */
    from: Stand | null
    /** What the camera takes to get there, and to come back. */
    ramp: number
    /** Getting there takes as long as the block, however long it is. */
    fitted: boolean
    curve: CurveId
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
export type TextDrift = {
  scale: number
  x: number
  y: number
  /** Strength in %, 25 = as it was designed. */
  amount: number
}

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
  /** It goes as it came, played backwards. */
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

/** `short` is its name where there is little room for it. */
export const TRANSITIONS: { id: TransitionId; label: string; short: string }[] = [
  { id: 'left', label: 'Paralaje a la izquierda', short: 'Izquierda' },
  { id: 'right', label: 'Paralaje a la derecha', short: 'Derecha' },
  { id: 'zoom', label: 'Paralaje con zoom', short: 'Zoom' },
  { id: 'flash', label: 'Destello', short: 'Destello' },
  { id: 'blink', label: 'Parpadeo', short: 'Parpadeo' },
]

/** Longest and shortest of everything that has a length. */
export const TIMES = {
  slide: { min: 1_000, max: 600_000 },
  /** Of a block of the timeline. */
  clip: { min: 200, max: 600_000 },
  /** Of an entrance, an exit, a transition or the way of the camera. */
  motion: { min: 100, max: 5_000 },
  period: { min: 300, max: 6_000 },
} as const

/** Length of a block that has just been added, and of how a mockup comes or goes. */
export const NEW_CLIP = 1_000
const NEW_PASSING = 1_500

export const DEFAULT_ANIMATION: SlideAnimation = { duration: 10_000, parallax: true, transition: null, enter: null, exit: null, moves: [], texts: [], held: null }
export const DEFAULT_TRANSITION: NonNullable<SlideAnimation['transition']> = { id: 'left', duration: 1_000 }

const TOGETHER: Turns = { by: 'all', stagger: 30 }

/** A motion of the mockup as it was designed, keeping the times of the one it replaces. */
export const createMockupMotion = (id: MockupMotionId, from?: MockupMotion | null): MockupMotion => ({ ...TOGETHER, duration: NEW_PASSING, ...from, id, curve: findMockupMotion(id).curve })

/** The same for a text. When it goes, what came last is the first to go, unless told otherwise. */
export function createTextMotion(id: TextMotionId, { from, leaving = false }: { from?: TextMotion | null; leaving?: boolean } = {}): TextMotion {
  const { unit, stagger = 35 } = findTextMotion(id)
  return { order: leaving ? 'backward' : 'forward', duration: 1_000, ...from, id, unit, stagger }
}

/** An emphasis as it was designed, keeping the strength and the pace of the one it replaces. */
export const createTextEmphasis = (id: EmphasisId, from?: TextEmphasis | null): TextEmphasis => ({ amount: 25, period: 1_000, ...from, id, unit: findEmphasis(id).unit })

/** The camera as something else has it. */
const standOf = (at: Placed): Stand => ({ ...placementOf(at), home: at.home, arrangementId: null, portrait: false })

export const createMove = (at: Placed, span: Span): Move => ({
  id: createId('move'),
  ...span,
  ...standOf(at),
  hidden: false,
  from: null,
  ramp: 1_000,
  fitted: false,
  curve: 'spring',
  ...TOGETHER,
})

const NO_DRIFT: TextDrift = { scale: 0, x: 0, y: 0, amount: 25 }

export const createTextClip = (span: Span, block: TextBlockState | null = null): TextClip => ({
  id: createId('clip'),
  ...span,
  hidden: false,
  enter: null,
  emphasis: null,
  exit: null,
  mirror: false,
  drift: NO_DRIFT,
  block,
})

export const blockOf = (state: MockupState): TextBlockState => Object.fromEntries(BLOCK_KEYS.map((key) => [key, state[key]])) as TextBlockState

const backwards = (motion: TextMotion | null) => motion && { ...motion, order: reversed(motion.order) }

/** What the panels change of a clip, with its exit after its entrance when they go together. */
export function patchTextClip(clip: TextClip, patch: Partial<TextClip>): TextClip {
  const next = { ...clip, ...patch }
  return next.mirror ? { ...next, exit: backwards(next.enter) } : next
}

export type Passing = 'enter' | 'exit'

/** What an entrance or an exit takes: half of the stay at the most, for both of them to fit in it. */
export const passingTime = (motion: { duration: number } | null, stay: number): number => Math.min(motion?.duration ?? 0, stay / 2)

/** The longest that either of them can be made. */
export const roomToPass = (stay: number): number => Math.min(TIMES.motion.max, stay / 2)

// ─── Blocks on a track ──────────────────────────────────────────────────────

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
/** Times are kept to the hundredth of a second. */
export const toCentiseconds = (time: number) => Math.round(time / 10) * 10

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

/** Where a new block goes when all that is known is where it would be best: there, or else in the first room of its track. */
export function roomNear(spans: Span[], at: number, total: number): Span | null {
  const rooms = [at, ...gapsBetween(spans, total).map(({ start }) => start)].map((start) => roomAt(spans, start, NEW_CLIP, total))
  return rooms.find((room) => room !== null) ?? null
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

/** A copy of a block right after it, or in the first room of its track after that; null when there is none. */
export function duplicateClip<T extends Span & { id: string }>(clip: T, track: Span[], total: number): T | null {
  const length = clip.end - clip.start
  const room = gapsBetween(track, total).find((gap) => gap.end > clip.end && gap.end - Math.max(gap.start, clip.end) >= length)
  if (!room) return null
  const start = Math.max(room.start, clip.end)
  return { ...clip, id: createId(clip.id.split('-')[0]), start, end: start + length }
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
  return { ...animation, duration: after, texts: byStart(texts), moves: refit(animation.moves, animation.duration, after) }
}

// ─── Moves of the camera ────────────────────────────────────────────────────

/** Where a new move goes when it is not said: where the film is, once there has been time to see how the slide starts. */
export const roomForMove = ({ moves, duration }: SlideAnimation, at: number): Span | null => roomNear(moves, Math.max(at, Math.min(NEW_PASSING, duration / 4)), duration)

/** Whether a slide opens with a move, which then says where the camera sets off from. */
export const isOpening = ({ start }: Span): boolean => start === 0

/** Room for a slide to open with a new move, or null when there already is one there. */
export const roomToOpen = ({ moves, duration }: SlideAnimation): Span | null => roomAt(moves, 0, NEW_CLIP, duration)

type Timed = Pick<Move, 'start' | 'end' | 'ramp' | 'fitted'>

/** What the camera takes to get where a move wants it. */
export const rampOf = ({ start, end, ramp, fitted }: Timed): number => (fitted ? end - start : ramp)

/** The moment in which a move has the camera where it wants it. */
export const arrivalOf = (move: Timed): number => Math.min(move.start + rampOf(move), move.end - 1)

/** Whether a move has the camera in its place at a time, and the mockup is neither coming nor going. */
export const isSettled = ({ enter, exit, duration }: SlideAnimation, move: Timed, time: number): boolean =>
  time >= Math.max(arrivalOf(move), passingTime(enter, duration)) && time <= Math.min(move.end, duration - passingTime(exit, duration))

/** The move that is on at a time or, failing that, the closest one. */
export function nearestMove({ moves }: Pick<SlideAnimation, 'moves'>, time: number): Move | null {
  const away = ({ start, end }: Span) => Math.max(0, start - time, time - end)
  return moves.reduce<Move | null>((best, move) => (best && away(best) <= away(move) ? best : move), null)
}

/**
 * The nearest time in which the mockup is where the slide says: neither coming
 * nor going, and with no move at work. The same time when there is none.
 */
export function restNear(animation: SlideAnimation, time: number): number {
  const { enter, exit, moves, duration } = animation
  const busy = moves.filter((move) => !move.hidden).map((move) => ({ start: move.start, end: Math.min(duration, move.end + move.ramp) }))
  const rests = gapsBetween([{ start: 0, end: passingTime(enter, duration) }, ...busy, { start: duration - passingTime(exit, duration), end: duration }], duration)
  const nearest = rests.map((rest) => clamp(time, rest.start, rest.end - 1)).sort((a, b) => Math.abs(a - time) - Math.abs(b - time))
  return nearest[0] ?? time
}

// ─── The camera in hand ─────────────────────────────────────────────────────

type Written = { state: MockupState; animation: SlideAnimation }

const CAMERA_KEYS = ['zoom', 'offsetX', 'offsetY', 'rotateX', 'rotateY', 'rotateZ', 'home'] as const
const isCameraKey = (key: string) => key === 'arrangementId' || (CAMERA_KEYS as readonly string[]).includes(key)

/** Whether a change of the settings moves the camera. */
export const movesCamera = (patch: Partial<MockupState>): boolean => Object.keys(patch).some(isCameraKey)

/** Where a move takes the camera or, when the slide opens with it, where it takes it from. */
export type MoveEnd = 'start' | 'end'

/** When the camera is at one of the ends of a move. */
export const stopOf = (move: Move, end: MoveEnd): number => (end === 'end' ? arrivalOf(move) : move.start)

/** The camera at one of the ends of a move. */
export const standAt = (state: MockupState, move: Move, end: MoveEnd): Stand => (end === 'end' ? move : (move.from ?? standOf(state)))

/** A move with the camera somewhere else at one of its ends. */
export const withStand = (state: MockupState, move: Move, end: MoveEnd, patch: Partial<Stand>): Move => (end === 'end' ? { ...move, ...patch } : { ...move, from: { ...standAt(state, move, end), ...patch } })

/** The settings of a slide while the camera is somewhere else. */
export const seenFrom = (state: MockupState, stand: Stand): MockupState => ({ ...state, ...placementOf(stand), home: stand.home, arrangementId: stand.arrangementId ?? state.arrangementId })

/** Every place the moves of a slide have the camera in, in order. */
export const stopsOf = ({ moves }: Pick<SlideAnimation, 'moves'>): { move: Move; end: MoveEnd }[] => moves.flatMap((move) => [...(isOpening(move) ? [{ move, end: 'start' as const }] : []), { move, end: 'end' as const }])

export type MoveChange = 'layout' | 'zoom' | 'tilt' | 'place' | 'portrait'

/** What is not as in the rest of the slide while the camera is somewhere, from what tells most about it to what tells least. */
export function changesOf(state: MockupState, stand: Stand): MoveChange[] {
  const layout = stand.arrangementId !== null || !samePlacement(stand.home, state.home)
  // A layout brings a zoom, an angle and a place of its own.
  const usual: Placed = layout ? { ...stand.home, home: stand.home } : state
  const [own, base] = [strayOf(stand), strayOf(usual)]
  const changes: Record<MoveChange, boolean> = {
    layout,
    zoom: stand.zoom !== usual.zoom,
    tilt: stand.rotateX !== usual.rotateX || stand.rotateY !== usual.rotateY || stand.rotateZ !== usual.rotateZ,
    place: own.offsetX !== base.offsetX || own.offsetY !== base.offsetY,
    portrait: stand.portrait,
  }
  return (Object.keys(changes) as MoveChange[]).filter((key) => changes[key])
}

/**
 * Changes the settings of a slide. While one of its moves is in hand, where the
 * camera is belongs to that end of the move, and the rest to the slide as always.
 */
export function patchSlide<T extends Written>(slide: T, patch: Partial<MockupState>, moveId: string | null = null, end: MoveEnd = 'end'): T {
  const { state, animation } = slide
  const move = animation.moves.find(({ id }) => id === moveId)
  const entries = Object.entries(patch) as [keyof MockupState, unknown][]
  const own = entries.filter(([key, value]) => !(move && isCameraKey(key)) && !Object.is(state[key], value))
  const next = own.length > 0 ? { ...slide, state: { ...state, ...Object.fromEntries(own) } } : slide
  if (!move) return next

  const camera: Partial<Stand> = {}
  for (const [key, value] of entries) if (isCameraKey(key)) Object.assign(camera, { [key]: value })
  // The composition of the slide needs no telling.
  if (camera.arrangementId === (state.arrangementId || null)) camera.arrangementId = null
  const stand = standAt(state, move, end)
  if (Object.entries(camera).every(([key, value]) => Object.is(stand[key as keyof Stand], value))) return next
  return { ...next, animation: { ...animation, moves: changeClip(animation.moves, move.id, (own) => withStand(state, own, end, camera)) } }
}

// ─── Texts ──────────────────────────────────────────────────────────────────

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

/** The clip whose words are those of the slide, if it has any. */
export function heldClip(slide: Written): TextClip | null {
  const clips = textClips(slide)
  return clips.find((clip) => clip.id === slide.animation.held) ?? clips.find((clip) => !clip.block) ?? clips[0] ?? null
}

/** Changes how the words in hand come, stay and go. */
export function patchHeldClip<T extends Written>(slide: T, patch: Partial<TextClip>): T {
  const ready = withTextClips(slide)
  const { animation } = ready
  const texts = animation.held === null ? animation.texts : changeClip(animation.texts, animation.held, (clip) => patchTextClip(clip, patch))
  return texts === animation.texts ? ready : { ...ready, animation: { ...animation, texts } }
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

/** Words for a clip that has just been added: a line that looks like the first one of the slide. */
export function freshWords(state: MockupState): TextBlockState {
  const [first] = state.texts
  return { ...blockOf(state), texts: [first ? { ...first, id: createId('text'), content: 'Otro texto', marks: [] } : createText('Tu título aquí')] }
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
