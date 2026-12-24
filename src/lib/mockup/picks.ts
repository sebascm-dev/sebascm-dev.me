// What is chosen on the timeline, and what can be done to it all at once:
// moving it, hiding it, copying it or taking it away.

import {
  addTextClip,
  blockOf,
  changeClip,
  duplicateClip,
  gapsBetween,
  lasting,
  mockupTrack,
  removeTextClip,
  resizeSpan,
  roomToPass,
  slideSpan,
  textClips,
  withClip,
  withPassing,
  withTextClips,
  wordsOfClip,
  TIMES,
  type Move,
  type Span,
  type TextBlockState,
  type TextClip,
} from './animation'
import type { Slide, StudioDoc } from './document'
import { scenesOf } from './film'
import { playedSpan } from './footage'
import { createId } from './text'
import { momentAt, timeOf, type Moment } from './timeline'

type BlockKind = 'move' | 'text'
/** A block of one of the tracks of a slide. */
type PickedBlock = { slideId: string; kind: BlockKind; id: string }
/** Something with a place on the timeline. How a mockup comes and goes, and how a slide gives way, are the only ones of their kind in it. */
export type Picked = PickedBlock | { slideId: string; kind: 'enter' | 'exit' | 'transition' }

const isBlock = (picked: Picked): picked is PickedBlock => 'id' in picked

/** What tells it from everything else. */
export const pickedKey = (picked: Picked): string => [picked.slideId, picked.kind, isBlock(picked) ? picked.id : ''].join('/')

/** The same choice with one more thing or, if it was already there, with one less. */
export function togglePicked(picks: Picked[], picked: Picked): Picked[] {
  const rest = picks.filter((other) => pickedKey(other) !== pickedKey(picked))
  return rest.length < picks.length ? rest : [...picks, picked]
}

const blocksOf = (slide: Slide, kind: BlockKind): (Move | TextClip)[] => (kind === 'text' ? textClips(slide) : slide.animation.moves)
const trackOf = (slide: Slide, kind: BlockKind, except: string[] = []): Span[] => (kind === 'text' ? textClips(slide).filter(({ id }) => !except.includes(id)) : mockupTrack(slide.animation, except))
const slideOf = ({ slides }: StudioDoc, id: string) => slides.find((slide) => slide.id === id)

/** When something of a slide begins and ends, or null when it is not there. */
export function spanOf(slide: Slide, picked: Picked): Span | null {
  if (isBlock(picked)) return blocksOf(slide, picked.kind).find(({ id }) => id === picked.id) ?? null
  const { duration, enter, exit, transition } = slide.animation
  if (picked.kind === 'enter') return enter && { start: 0, end: enter.duration }
  if (picked.kind === 'exit') return exit && { start: duration - exit.duration, end: duration }
  // Half of it is for the slide that comes.
  return transition && { start: duration - transition.duration / 2, end: duration }
}

/** Everything on one of the tracks of a slide, in order. */
export function onTrack(slide: Slide, kind: BlockKind): Picked[] {
  const slideId = slide.id
  const blocks = blocksOf(slide, kind).map(({ id }): Picked => ({ slideId, kind, id }))
  if (kind === 'text') return blocks
  const { enter, exit } = slide.animation
  return [...(enter ? [{ slideId, kind: 'enter' } as const] : []), ...blocks, ...(exit ? [{ slideId, kind: 'exit' } as const] : [])]
}

/** Whether what was picked is still there. */
export function isThere(doc: StudioDoc, picked: Picked): boolean {
  const slide = slideOf(doc, picked.slideId)
  return Boolean(slide && spanOf(slide, picked))
}

/** The same document with a slide changed, or the very same one if it stays as it was. */
export function changeSlide(doc: StudioDoc, id: string, change: (slide: Slide) => Slide): StudioDoc {
  const slides = doc.slides.map((slide) => (slide.id === id ? change(slide) : slide))
  return slides.some((slide, i) => slide !== doc.slides[i]) ? { ...doc, slides } : doc
}

/** Changes some blocks of a track, whatever they are. */
function changeBlocks(slide: Slide, kind: BlockKind, ids: string[], change: <T extends Move | TextClip>(block: T) => T): Slide {
  const ready = kind === 'text' ? withTextClips(slide) : slide
  const { animation } = ready
  const changed = <T extends Move | TextClip>(list: T[]): T[] => ids.reduce((next, id) => changeClip(next, id, change), list)
  return { ...ready, animation: { ...animation, ...(kind === 'text' ? { texts: changed(animation.texts) } : { moves: changed(animation.moves) }) } }
}

export const removePicked = (doc: StudioDoc, picks: Picked[]): StudioDoc =>
  picks.reduce(
    (now, picked) =>
      changeSlide(now, picked.slideId, (slide) => {
        const { animation } = slide
        if (!isBlock(picked)) return animation[picked.kind] ? { ...slide, animation: { ...animation, [picked.kind]: null } } : slide
        if (picked.kind === 'text') return removeTextClip(slide, picked.id)
        const moves = animation.moves.filter(({ id }) => id !== picked.id)
        return moves.length === animation.moves.length ? slide : { ...slide, animation: { ...animation, moves } }
      }),
    doc,
  )

/** Whether everything picked that can be hidden already is. */
export function arePickedHidden(doc: StudioDoc, picks: Picked[]): boolean {
  const blocks = picks.filter(isBlock).map(({ slideId, kind, id }) => blocksOf(slideOf(doc, slideId)!, kind).find((block) => block.id === id))
  return blocks.length > 0 && blocks.every((block) => block?.hidden)
}

export const hidePicked = (doc: StudioDoc, picks: Picked[], hidden: boolean): StudioDoc =>
  picks.filter(isBlock).reduce((now, { slideId, kind, id }) => changeSlide(now, slideId, (slide) => changeBlocks(slide, kind, [id], (block) => (block.hidden === hidden ? block : { ...block, hidden }))), doc)

// ─── Moving ─────────────────────────────────────────────────────────────────

/** How far some blocks can go together, back and forth, without running into the rest or out of the slide. */
function reachOf(blocks: Span[], others: Span[], total: number): [back: number, forth: number] {
  const back = blocks.map(({ start }) => start - Math.max(0, ...others.filter(({ end }) => end <= start).map(({ end }) => end)))
  const forth = blocks.map(({ end }) => Math.min(total, ...others.filter(({ start }) => start >= end).map(({ start }) => start)) - end)
  return [-Math.min(...back), Math.min(...forth)]
}

/**
 * Moves blocks some ms. One alone jumps over the others to wherever it fits;
 * several keep their distance, and stop when any of them cannot go on.
 *
 * @param doc As it was when they were taken: `by` counts from there.
 */
export function dragPicked(doc: StudioDoc, picks: Picked[], by: number): StudioDoc {
  const blocks = picks.filter(isBlock)
  const tracks = doc.slides.flatMap((slide) =>
    (['move', 'text'] as const).flatMap((kind) => {
      const ids = blocks.filter((block) => block.slideId === slide.id && block.kind === kind).map(({ id }) => id)
      const mine = blocksOf(slide, kind).filter(({ id }) => ids.includes(id))
      return mine.length > 0 ? [{ slide, kind, ids, mine, others: trackOf(slide, kind, ids) }] : []
    }),
  )
  const alone = tracks.length === 1 && tracks[0].mine.length === 1
  const reaches = tracks.map(({ slide, mine, others }) => reachOf(mine, others, slide.animation.duration))
  const step = Math.min(Math.max(by, ...reaches.map(([back]) => back)), ...reaches.map(([, forth]) => forth))
  return tracks.reduce(
    (now, { slide, kind, ids, others }) =>
      changeSlide(now, slide.id, (own) =>
        changeBlocks(own, kind, ids, (block) => {
          const { start, end } = alone ? slideSpan(block, others, block.start + by, slide.animation.duration) : { start: block.start + step, end: block.end + step }
          return start === block.start ? block : { ...block, start, end }
        }),
      ),
    doc,
  )
}

/** Takes one end of something to another time of its slide, as far as there is room for it. */
export const resizePicked = (doc: StudioDoc, picked: Picked, edge: 'start' | 'end', to: number): StudioDoc =>
  changeSlide(doc, picked.slideId, (slide) => {
    const { animation } = slide
    if (isBlock(picked)) {
      const others = trackOf(slide, picked.kind, [picked.id])
      return changeBlocks(slide, picked.kind, [picked.id], (block) => {
        const { start, end } = resizeSpan(block, others, edge, to, animation.duration)
        return start === block.start && end === block.end ? block : { ...block, start, end }
      })
    }
    const motion = picked.kind === 'transition' ? null : animation[picked.kind]
    if (picked.kind === 'transition' || !motion) return slide
    const wanted = Math.round((picked.kind === 'enter' ? to : animation.duration - to) / 10) * 10
    const duration = Math.max(TIMES.motion.min, Math.min(wanted, roomToPass(animation, picked.kind)))
    return duration === motion.duration ? slide : { ...slide, animation: withPassing(animation, picked.kind, { ...motion, duration }) }
  })

/** Makes a slide last something else. */
export const resizeSlide = (doc: StudioDoc, id: string, duration: number): StudioDoc =>
  changeSlide(doc, id, (slide) => {
    const animation = lasting(slide.animation, duration)
    return animation === slide.animation ? slide : { ...slide, animation }
  })

/** Times of a slide where something begins or ends, for what is dragged to stick to. */
export function marksOf(slide: Slide, except: Picked[] = []): number[] {
  const ids = except.filter(isBlock).map(({ id }) => id)
  const videos = slide.media.slice(0, slide.state.count).flatMap(({ video }) => (video ? [playedSpan(video)] : []))
  return [0, slide.animation.duration, ...[...mockupTrack(slide.animation, ids), ...trackOf(slide, 'text', ids), ...videos].flatMap(({ start, end }) => [start, end])]
}

// ─── Copying ────────────────────────────────────────────────────────────────

type WrittenClip = TextClip & { block: TextBlockState }
type Copy = { kind: 'move'; block: Move } | { kind: 'text'; block: WrittenClip }
/** Blocks that can be put anywhere else, with everything they need. */
export type Copied = (Copy & { /** Time since the first of them. */ after: number })[]

/** A block as it is copied: the words of the text in hand are those of its slide. */
function copyOf(slide: Slide, { kind, id }: PickedBlock): Copy | null {
  if (kind === 'move') {
    const move = slide.animation.moves.find((m) => m.id === id)
    return move ? { kind, block: move } : null
  }
  const clip = textClips(slide).find((c) => c.id === id)
  return clip ? { kind, block: { ...clip, block: blockOf({ ...slide.state, ...wordsOfClip(slide.state, clip) }) } } : null
}

export function copyPicked(doc: StudioDoc, picks: Picked[]): Copied {
  const found = scenesOf(doc).flatMap(({ slide, start }) =>
    picks.filter(isBlock).flatMap((picked) => {
      const copy = picked.slideId === slide.id ? copyOf(slide, picked) : null
      return copy ? [{ ...copy, after: start + copy.block.start }] : []
    }),
  )
  const first = Math.min(...found.map(({ after }) => after))
  return found.map((copy) => ({ ...copy, after: copy.after - first }))
}

/** How copied blocks travel in the clipboard: as text, for any window of the studio to take them. */
const PARCEL = 'mockup-clips:'
export const packClips = (copied: Copied): string => PARCEL + JSON.stringify(copied)

const isSpan = (block: unknown): block is Span => {
  const { start, end } = (block ?? {}) as Partial<Span>
  return Number.isFinite(start) && Number.isFinite(end) && end! > start!
}

/** The blocks in a text, or null when it is any other text. */
export function unpackClips(text: string): Copied | null {
  if (!text.startsWith(PARCEL)) return null
  try {
    const copied = JSON.parse(text.slice(PARCEL.length)) as Copied
    const sound = copied.every(({ kind, after, block }) => Number.isFinite(after) && isSpan(block) && (kind === 'move' ? Number.isFinite(block.zoom) && Boolean(block.home) : Array.isArray(block.block.texts)))
    return sound && copied.length > 0 ? copied : null
  } catch {
    return null
  }
}

/** What comes of adding blocks: the document, and those that are new. */
export type Added = { doc: StudioDoc; picks: Picked[] }

function addCopy({ doc, picks }: Added, slide: Slide, copy: Copy, { start, end }: Span): Added {
  const id = createId(copy.kind === 'text' ? 'clip' : 'move')
  const added = changeSlide(doc, slide.id, (own) =>
    copy.kind === 'text' ? addTextClip(own, { ...copy.block, id, start, end }) : { ...own, animation: { ...own.animation, moves: withClip(own.animation.moves, { ...copy.block, id, start, end }) } },
  )
  return { doc: added, picks: [...picks, { slideId: slide.id, kind: copy.kind, id }] }
}

/** Puts copied blocks from a moment on, each in the nearest place of its slide in which it fits. Null when none does. */
export function pastePicked(doc: StudioDoc, copied: Copied, moment: Moment): Added | null {
  const scenes = scenesOf(doc)
  const from = timeOf(scenes, moment)
  const added = copied.reduce<Added>(
    (now, copy) => {
      const { slideId, at } = momentAt(scenes, from + copy.after)
      const slide = slideOf(now.doc, slideId)!
      const track = trackOf(slide, copy.kind)
      const length = copy.block.end - copy.block.start
      const total = slide.animation.duration
      const fits = gapsBetween(track, total).some((gap) => gap.end - gap.start >= length)
      return fits ? addCopy(now, slide, copy, slideSpan({ start: at, end: at + length }, track, at, total)) : now
    },
    { doc, picks: [] },
  )
  return added.picks.length > 0 ? added : null
}

/** A copy of each block after it, in its same slide. Null when there is no room for any. */
export function duplicatePicked(doc: StudioDoc, picks: Picked[]): Added | null {
  const added = picks.filter(isBlock).reduce<Added>(
    (now, picked) => {
      const slide = slideOf(now.doc, picked.slideId)
      const copy = slide && copyOf(slide, picked)
      const place = copy && duplicateClip<Move | TextClip>(copy.block, trackOf(slide, picked.kind), slide.animation.duration)
      return place ? addCopy(now, slide, copy, place) : now
    },
    { doc, picks: [] },
  )
  return added.picks.length > 0 ? added : null
}
