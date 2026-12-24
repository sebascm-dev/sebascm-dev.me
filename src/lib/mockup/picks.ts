// What is chosen on the timeline, and what can be done to it all at once:
// moving it, hiding it, copying it or taking it away.

import {
  addTextClip,
  blockOf,
  changeClip,
  duplicateClip,
  gapsBetween,
  lasting,
  passingTime,
  removeTextClip,
  resizeSpan,
  roomToPass,
  slideSpan,
  textClips,
  withClip,
  withTextClips,
  wordsOfClip,
  TIMES,
  type Move,
  type Span,
  type TextBlockState,
  type TextClip,
} from './animation'
import type { Slide, StudioDoc } from './document'
import { filmLength, scenesOf } from './film'
import { playedSpan } from './footage'
import { SOUND_TIMES, changeSound, moveSound, soundSpan, trimSound, type SoundClip, type SoundKind } from './sound'
import { createId } from './text'
import { momentAt, timeOf, type Moment } from './timeline'

type BlockKind = 'move' | 'text'
/** A block of one of the tracks of a slide. */
type PickedBlock = { slideId: string; kind: BlockKind; id: string }
/** Something of a slide. How a mockup comes and goes, and how a slide gives way, are the only ones of their kind in it. */
export type SlidePicked = PickedBlock | { slideId: string; kind: 'enter' | 'exit' | 'transition' }
/** What is heard belongs to the whole film. */
export type PickedSound = { slideId?: undefined; kind: SoundKind; id: string }
/** Something with a place on the timeline. */
export type Picked = SlidePicked | PickedSound
/** Those that there can be any number of. */
export type PickedClip = PickedBlock | PickedSound

const isBlock = (picked: Picked): picked is PickedBlock => picked.kind === 'move' || picked.kind === 'text'
export const isSound = (picked: Picked): picked is PickedSound => picked.kind === 'music' || picked.kind === 'effect'

/** What tells it from everything else. */
export const pickedKey = (picked: Picked): string => [picked.slideId, picked.kind, 'id' in picked ? picked.id : ''].join('/')

/** The same choice with one more thing or, if it was already there, with one less. */
export function togglePicked(picks: Picked[], picked: Picked): Picked[] {
  const rest = picks.filter((other) => pickedKey(other) !== pickedKey(picked))
  return rest.length < picks.length ? rest : [...picks, picked]
}

const blocksOf = (slide: Slide, kind: BlockKind): (Move | TextClip)[] => (kind === 'text' ? textClips(slide) : slide.animation.moves)
const trackOf = (slide: Slide, kind: BlockKind, except: string[] = []): Span[] => blocksOf(slide, kind).filter(({ id }) => !except.includes(id))
const slideOf = ({ slides }: StudioDoc, id: string) => slides.find((slide) => slide.id === id)
const soundsOf = ({ sounds }: StudioDoc, picks: Picked[]) => picks.filter(isSound).flatMap(({ id }) => sounds.find((clip) => clip.id === id) ?? [])

/** When something of a slide begins and ends in it, or null when it is not there. */
export function spanOf(slide: Slide, picked: SlidePicked): Span | null {
  if (isBlock(picked)) return blocksOf(slide, picked.kind).find(({ id }) => id === picked.id) ?? null
  const { duration, enter, exit, transition } = slide.animation
  if (picked.kind === 'enter') return enter && { start: 0, end: passingTime(enter, duration) }
  if (picked.kind === 'exit') return exit && { start: duration - passingTime(exit, duration), end: duration }
  // Half of it is for the slide that comes.
  return transition && { start: duration - transition.duration / 2, end: duration }
}

/** Everything on one of the tracks of a slide. How the mockup comes and goes is with its moves. */
export function onTrack(slide: Slide, kind: BlockKind): Picked[] {
  const slideId = slide.id
  const blocks = blocksOf(slide, kind).map(({ id }): Picked => ({ slideId, kind, id }))
  if (kind === 'text') return blocks
  const { enter, exit } = slide.animation
  return [...(enter ? [{ slideId, kind: 'enter' } as const] : []), ...blocks, ...(exit ? [{ slideId, kind: 'exit' } as const] : [])]
}

/** When something begins and ends in the film, or null when it is not there. */
export function filmSpan(doc: StudioDoc, picked: Picked): Span | null {
  if (isSound(picked)) {
    const [clip] = soundsOf(doc, [picked])
    const total = filmLength(doc)
    return clip && clip.start < total ? { start: clip.start, end: Math.min(total, soundSpan(clip, total).end) } : null
  }
  const scene = scenesOf(doc).find(({ slide }) => slide.id === picked.slideId)
  const span = scene && spanOf(scene.slide, picked)
  return span ? { start: scene.start + span.start, end: scene.start + span.end } : null
}

/** Whether what was picked is still there. */
export const isThere = (doc: StudioDoc, picked: Picked): boolean => filmSpan(doc, picked) !== null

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
  picks.reduce((now, picked) => {
    if (isSound(picked)) {
      const sounds = now.sounds.filter(({ id }) => id !== picked.id)
      return sounds.length === now.sounds.length ? now : { ...now, sounds }
    }
    return changeSlide(now, picked.slideId, (slide) => {
      const { animation } = slide
      if (!isBlock(picked)) return animation[picked.kind] ? { ...slide, animation: { ...animation, [picked.kind]: null } } : slide
      if (picked.kind === 'text') return removeTextClip(slide, picked.id)
      const moves = animation.moves.filter(({ id }) => id !== picked.id)
      return moves.length === animation.moves.length ? slide : { ...slide, animation: { ...animation, moves } }
    })
  }, doc)

/** Whether everything picked that can be hidden already is. */
export function arePickedHidden(doc: StudioDoc, picks: Picked[]): boolean {
  const blocks = picks.filter(isBlock).map(({ slideId, kind, id }) => blocksOf(slideOf(doc, slideId)!, kind).find((block) => block.id === id))
  const all = [...blocks, ...soundsOf(doc, picks)]
  return all.length > 0 && all.every((block) => block?.hidden)
}

/** Has something be there without being seen, or heard. */
export function hidePicked(doc: StudioDoc, picks: Picked[], hidden: boolean): StudioDoc {
  const change = <T extends { hidden: boolean }>(block: T): T => (block.hidden === hidden ? block : { ...block, hidden })
  return picks.reduce((now, picked) => {
    if (isSound(picked)) return changeSound(now, picked.id, change)
    return isBlock(picked) ? changeSlide(now, picked.slideId, (slide) => changeBlocks(slide, picked.kind, [picked.id], change)) : now
  }, doc)
}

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
  const sounds = soundsOf(doc, picks)
  const total = filmLength(doc)
  const alone = sounds.length + tracks.reduce((sum, { mine }) => sum + mine.length, 0) === 1
  const reaches = [
    ...tracks.map(({ slide, mine, others }) => reachOf(mine, others, slide.animation.duration)),
    // There is nothing for them to run into.
    ...sounds.map((clip) => [-Infinity, Infinity].map((to) => moveSound(clip, to, total).start - clip.start)),
  ]
  const step = Math.min(Math.max(by, ...reaches.map(([back]) => back)), ...reaches.map(([, forth]) => forth))
  const moved = sounds.reduce((now, { id }) => changeSound(now, id, (clip) => moveSound(clip, clip.start + step, total)), doc)
  return tracks.reduce(
    (now, { slide, kind, ids, others }) =>
      changeSlide(now, slide.id, (own) =>
        changeBlocks(own, kind, ids, (block) => {
          const { start, end } = alone ? slideSpan(block, others, block.start + by, slide.animation.duration) : { start: block.start + step, end: block.end + step }
          return start === block.start ? block : { ...block, start, end }
        }),
      ),
    moved,
  )
}

/** Takes one end of something to another time, of its slide or of the film, as far as there is room for it. */
export function resizePicked(doc: StudioDoc, picked: Picked, edge: 'start' | 'end', to: number): StudioDoc {
  if (isSound(picked)) return changeSound(doc, picked.id, (clip) => trimSound(clip, edge, to, filmLength(doc)))
  return changeSlide(doc, picked.slideId, (slide) => {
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
    const duration = Math.max(TIMES.motion.min, Math.min(wanted, roomToPass(animation.duration)))
    return duration === motion.duration ? slide : { ...slide, animation: { ...animation, [picked.kind]: { ...motion, duration } } }
  })
}

/** Makes a slide last something else. */
export const resizeSlide = (doc: StudioDoc, id: string, duration: number): StudioDoc =>
  changeSlide(doc, id, (slide) => {
    const animation = lasting(slide.animation, duration)
    return animation === slide.animation ? slide : { ...slide, animation }
  })

/** Times of a slide where something begins or ends, for what is dragged to stick to. */
export function marksOf(slide: Slide, except: Picked[] = []): number[] {
  const ids = except.filter(isBlock).map(({ id }) => id)
  const slideId = slide.id
  const passings = (['enter', 'exit'] as const).flatMap((kind) => spanOf(slide, { slideId, kind }) ?? [])
  const videos = slide.media.slice(0, slide.state.count).flatMap(({ video }) => (video ? [playedSpan(video)] : []))
  return [0, slide.animation.duration, ...[...passings, ...trackOf(slide, 'move', ids), ...trackOf(slide, 'text', ids), ...videos].flatMap(({ start, end }) => [start, end])]
}

/** The same for all of the film, with what is heard in it. */
export function filmMarks(doc: StudioDoc, except: Picked[] = []): number[] {
  const total = filmLength(doc)
  const taken = soundsOf(doc, except)
  const sounds = doc.sounds.filter((clip) => !taken.includes(clip)).map((clip) => soundSpan(clip, total))
  const slides = scenesOf(doc).flatMap(({ slide, start }) => marksOf(slide, except).map((at) => start + at))
  return [...new Set([...slides, ...sounds.flatMap(({ start, end }) => [start, end])])]
}

// ─── Copying ────────────────────────────────────────────────────────────────

type WrittenClip = TextClip & { block: TextBlockState }
type BlockCopy = { kind: 'move'; block: Move } | { kind: 'text'; block: WrittenClip }
/** Things that can be put anywhere else, with everything they need. */
export type Copied = ((BlockCopy | { kind: 'sound'; block: SoundClip }) & { /** Time since the first of them. */ after: number })[]

/** A block as it is copied: the words of the text in hand are those of its slide. */
function copyOf(slide: Slide, { kind, id }: PickedBlock): BlockCopy | null {
  if (kind === 'move') {
    const move = slide.animation.moves.find((m) => m.id === id)
    return move ? { kind, block: move } : null
  }
  const clip = textClips(slide).find((c) => c.id === id)
  return clip ? { kind, block: { ...clip, block: blockOf({ ...slide.state, ...wordsOfClip(slide.state, clip) }) } } : null
}

export function copyPicked(doc: StudioDoc, picks: Picked[]): Copied {
  const blocks = scenesOf(doc).flatMap(({ slide, start }) =>
    picks.filter(isBlock).flatMap((picked) => {
      const copy = picked.slideId === slide.id ? copyOf(slide, picked) : null
      return copy ? [{ ...copy, after: start + copy.block.start }] : []
    }),
  )
  const found: Copied = [...blocks, ...soundsOf(doc, picks).map((block) => ({ kind: 'sound' as const, block, after: block.start }))]
  const first = Math.min(...found.map(({ after }) => after))
  return found.map((copy) => ({ ...copy, after: copy.after - first }))
}

/** How copied blocks travel in the clipboard: as text, for any window of the studio to take them. */
const PARCEL = 'mockup-clips:'
export const packClips = (copied: Copied): string => PARCEL + JSON.stringify(copied)

/** Whether it has what it takes to be a copy: it may have been written by anyone. */
function isCopy({ kind, after, block }: Copied[number]): boolean {
  if (!Number.isFinite(after) || !block) return false
  if (kind === 'sound') return typeof block.sound?.id === 'string' && block.sound.duration > 0 && Number.isFinite(block.from) && (block.length === null || block.length > 0)
  return block.end > block.start && (kind === 'move' ? Number.isFinite(block.zoom) && Boolean(block.home) : kind === 'text' && Array.isArray(block.block.texts))
}

/** The blocks in a text, or null when it is any other text. */
export function unpackClips(text: string): Copied | null {
  if (!text.startsWith(PARCEL)) return null
  try {
    const copied = JSON.parse(text.slice(PARCEL.length)) as Copied
    return copied.length > 0 && copied.every(isCopy) ? copied : null
  } catch {
    return null
  }
}

/** What comes of adding blocks: the document, and those that are new. */
export type Added = { doc: StudioDoc; picks: Picked[] }

function addSound({ doc, picks }: Added, clip: SoundClip, start: number): Added {
  const id = createId('sound')
  return { doc: { ...doc, sounds: [...doc.sounds, { ...clip, id, start }] }, picks: [...picks, { kind: clip.kind, id }] }
}

function addCopy({ doc, picks }: Added, slide: Slide, copy: BlockCopy, { start, end }: Span): Added {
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
      if (copy.kind === 'sound') return addSound(now, copy.block, moveSound(copy.block, from + copy.after, filmLength(doc)).start)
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

/** A copy of each thing after it, in its same slide. Null when there is no room for any. */
export function duplicatePicked(doc: StudioDoc, picks: Picked[]): Added | null {
  const total = filmLength(doc)
  const added = picks.reduce<Added>(
    (now, picked) => {
      if (isSound(picked)) {
        const [clip] = soundsOf(now.doc, [picked])
        const start = clip ? soundSpan(clip, total).end : total
        return start <= total - SOUND_TIMES.min ? addSound(now, clip, start) : now
      }
      if (!isBlock(picked)) return now
      const slide = slideOf(now.doc, picked.slideId)
      const copy = slide && copyOf(slide, picked)
      const place = copy && duplicateClip<Move | TextClip>(copy.block, trackOf(slide, picked.kind), slide.animation.duration)
      return place ? addCopy(now, slide, copy, place) : now
    },
    { doc, picks: [] },
  )
  return added.picks.length > 0 ? added : null
}
