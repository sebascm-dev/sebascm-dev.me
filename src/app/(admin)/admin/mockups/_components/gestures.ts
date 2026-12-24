'use client'

// What the pointer does on the timeline. Every drag starts from the document as
// it was when it began, so that going back undoes it.

import type { PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import {
  EMPTY_MEDIA,
  NEW_CLIP,
  addTextClip,
  changeFootage,
  changeSlide,
  createMove,
  createTextClip,
  dragPicked,
  filmMarks,
  filmSpan,
  freshWords,
  isOpening,
  marksOf,
  momentAt,
  moveFootage,
  pickedKey,
  playedSpan,
  resizePicked,
  resizeSlide,
  roomAt,
  roomToOpen,
  snapSpan,
  snapTime,
  stopOf,
  textClips,
  timeOf,
  trimFootage,
  withClip,
  type Picked,
  type Point,
  type Scene,
  type Slide,
  type Span,
} from '@/lib/mockup'
import type { Clock } from './player'
import type { Gestures, MenuTarget } from './Tracks'
import type { useStudio } from './useStudio'

/** Px a press has to travel to be more than a click, and closeness that makes a block stick to something. */
const CLICK = 3
const STICKY = 7

/** What is on screen while a gesture goes on. */
type Showing = {
  studio: ReturnType<typeof useStudio>
  clock: Clock
  scenes: Scene[]
  /** Px a second takes. */
  scale: number
  /** The film, from its first instant. */
  strip: HTMLElement
  openMenu: (anchor: HTMLElement, target: MenuTarget, point?: Point) => void
  unfold: (slideId: string) => void
}

/** What a press does, from when it goes somewhere until it is let go. */
type Press = { onStart?: () => void; onMove: (x: number) => void; onEnd?: () => void; /** It went nowhere. */ onTap?: () => void }

/** Goes after a press until it is let go, wherever it goes. */
function pursue({ currentTarget, pointerId, clientX }: PointerEvent, { onStart, onMove, onEnd, onTap }: Press) {
  const letGo = new AbortController()
  let moved = false
  const move = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointerId) return
    if (!moved) {
      if (Math.abs(e.clientX - clientX) < CLICK) return
      moved = true
      onStart?.()
    }
    onMove(e.clientX)
  }
  const end = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointerId) return
    letGo.abort()
    if (moved) onEnd?.()
    else if (e.type === 'pointerup') onTap?.()
  }
  currentTarget.setPointerCapture(pointerId)
  window.addEventListener('pointermove', move, { signal: letGo.signal })
  window.addEventListener('pointerup', end, { signal: letGo.signal })
  window.addEventListener('pointercancel', end, { signal: letGo.signal })
}

type Adding = Pick<Showing['studio'], 'changeDoc' | 'seek' | 'pick'>

/** Gives a slide a new move, with the camera still where it was, and takes it in hand: from its start, if it is the one that opens it. */
export function addMove({ changeDoc, seek, pick }: Adding, slide: Slide, room: Span) {
  const slideId = slide.id
  const move = createMove(slide.state, room)
  const end = isOpening(move) ? 'start' : 'end'
  changeDoc((d) => changeSlide(d, slideId, (s) => ({ ...s, animation: { ...s.animation, moves: withClip(s.animation.moves, move) } })))
  seek({ slideId, at: stopOf(move, end) })
  pick({ slideId, kind: 'move', id: move.id }, false, end)
}

/** Gives a slide a new text, and takes it in hand. What comes back are its words. */
export function addText({ changeDoc, seek, pick }: Adding, slide: Slide, room: Span) {
  const slideId = slide.id
  const block = freshWords(slide.state)
  const clip = { ...createTextClip(room), block }
  changeDoc((d) => changeSlide(d, slideId, (s) => addTextClip({ ...s, state: { ...s.state, hideText: false } }, clip)))
  seek({ slideId, at: room.start })
  pick({ slideId, kind: 'text', id: clip.id })
  return block.texts
}

export type TimelineGestures = ReturnType<typeof createGestures>

export function createGestures() {
  /** Set before anything can be pressed. */
  let now!: Showing

  const timeAt = (x: number) => ((x - now.strip.getBoundingClientRect().left) / now.scale) * 1_000
  const sceneOf = (slideId: string) => now.scenes.find(({ slide }) => slide.id === slideId)!
  const timeIn = (slideId: string, x: number) => timeAt(x) - sceneOf(slideId).start
  const momentUnder = (x: number) => momentAt(now.scenes, timeAt(x))
  const seekTo = (x: number) => now.studio.seek(momentUnder(x))
  /** The same closeness on screen, however close the film is seen. */
  const reach = () => (STICKY / now.scale) * 1_000
  /** Whether the film is over by then. */
  const isPast = (x: number) => timeAt(x) > now.scenes[now.scenes.length - 1].end + reach()
  const playhead = () => timeOf(now.scenes, now.clock.get().moment)
  const startOf = (picked: Picked) => momentAt(now.scenes, filmSpan(now.studio.doc, picked)?.start ?? 0)
  /** With a button down, what the pointer goes over is not what it looks at. */
  const follow = (e: PointerEvent, press: Press) => {
    now.clock.peek(null)
    pursue(e, press)
  }
  /** Takes the film to a device, and its settings with it. */
  const showDevice = (slot: number, x: number) => {
    const { setTab, setActiveSlot } = now.studio
    seekTo(x)
    setTab('mockup', 'style')
    setActiveSlot(slot)
  }

  /** Adds a block where it was offered; false when there is no room for it. */
  const add = (slideId: string, kind: 'text' | 'move', at: number): boolean => {
    const { slide } = sceneOf(slideId)
    const { duration, moves } = slide.animation
    const room = roomAt(kind === 'text' ? textClips(slide) : moves, at, NEW_CLIP, duration)
    if (!room) return false
    if (kind === 'text') addText(now.studio, slide, room)
    else addMove(now.studio, slide, room)
    return true
  }

  const gestures: Gestures = {
    timeIn,
    timeAt,

    take(e, picked, edge) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { slideId } = picked
      if (!edge && (e.shiftKey || e.ctrlKey || e.metaKey)) return now.studio.pick(picked, true)
      const among = now.studio.picks.some((other) => pickedKey(other) === pickedKey(picked))
      const { clientX } = e
      const from = timeAt(clientX)
      const gesture = `drag:${e.timeStamp}`
      let start: { doc: Showing['studio']['doc']; picks: Picked[]; marks: number[] } | null = null
      const block = filmSpan(now.studio.doc, picked)!
      // The picture of where the camera sets off from takes to there.
      const outset = e.target instanceof Element && e.target.closest('[data-outset]') !== null
      // What is in a slide counts its time from there.
      const since = slideId === undefined ? 0 : sceneOf(slideId).start
      follow(e, {
        onStart() {
          // Once they are on the page, the document is the one to start from.
          flushSync(() => {
            if (!among || edge) now.studio.pick(picked)
            if (slideId !== undefined && slideId !== now.studio.doc.activeId) seekTo(clientX)
          })
          const { doc, picks } = now.studio
          const taken = edge ? [picked] : picks
          start = { doc, picks: taken, marks: [...filmMarks(doc, taken), playhead()] }
        },
        onMove(x) {
          if (!start) return
          const { doc, picks, marks } = start
          const by = timeAt(x) - from
          if (edge) {
            const to = snapTime(block[edge] + by, marks, reach())
            now.studio.changeDoc(() => resizePicked(doc, picked, edge, to - since), gesture)
          } else {
            const to = snapSpan(block, block.start + by, marks, reach())
            now.studio.changeDoc(() => dragPicked(doc, picks, to - block.start), gesture)
          }
        },
        onTap() {
          now.studio.pick(picked, false, outset ? 'start' : 'end')
          now.studio.seek(momentAt(now.scenes, outset ? block.start : Math.min(block.end - 1, Math.max(block.start, from))))
        },
      })
    },

    choose(picked) {
      now.studio.pick(picked)
      now.studio.seek(startOf(picked))
    },

    stretch(e, slideId) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { doc } = now.studio
      const { slide } = sceneOf(slideId)
      const marks = marksOf(slide).filter((mark) => mark > 0)
      const from = timeAt(e.clientX)
      const gesture = `drag:${e.timeStamp}`
      follow(e, {
        onMove(x) {
          const wanted = slide.animation.duration + timeAt(x) - from
          const to = snapTime(wanted, [...marks, Math.round(wanted / 1_000) * 1_000], reach())
          now.studio.changeDoc(() => resizeSlide(doc, slideId, to === wanted ? Math.round(wanted / 100) * 100 : to), gesture)
        },
      })
    },

    lengthen: (slideId, by) => now.studio.changeDoc((d) => resizeSlide(d, slideId, sceneOf(slideId).slide.animation.duration + by), 'length'),

    press(e, slideId, kind) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { clientX } = e
      const offered = !now.studio.timeline.careful || e.altKey
      const at = timeIn(slideId, clientX)
      follow(e, {
        onMove: seekTo,
        onTap() {
          if (!offered || !add(slideId, kind, at)) seekTo(clientX)
        },
      })
    },

    pressMedia(e, slideId, slot) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { clientX } = e
      follow(e, { onMove: seekTo, onTap: () => showDevice(slot, clientX) })
    },

    takeVideo(e, slideId, slot, edge) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { doc } = now.studio
      const { slide } = sceneOf(slideId)
      const video = slide.media[slot].video!
      const total = slide.animation.duration
      const block = playedSpan(video)
      const { clientX } = e
      const from = timeIn(slideId, clientX)
      const gesture = `drag:${e.timeStamp}`
      // It does not stick to itself.
      const marks = [...marksOf({ ...slide, media: slide.media.map((m, i) => (i === slot ? EMPTY_MEDIA : m)) }), playhead() - sceneOf(slideId).start]
      follow(e, {
        onStart: () => flushSync(() => showDevice(slot, clientX)),
        onMove(x) {
          const by = timeIn(slideId, x) - from
          const next = edge ? trimFootage(video, edge, snapTime(block[edge] + by, marks, reach())) : moveFootage(video, snapSpan(block, block.start + by, marks, reach()), total)
          now.studio.changeDoc(() => changeSlide(doc, slideId, (s) => changeFootage(s, slot, () => next)), gesture)
          // Where it is being cut is what there is to see.
          if (edge) now.clock.peek({ slideId, at: edge === 'start' ? next.start : Math.min(total, playedSpan(next).end) - 1 })
        },
        onEnd: () => now.clock.peek(null),
        onTap: () => showDevice(slot, clientX),
      })
    },

    pressSound(e, kind) {
      if (e.button !== 0) return
      e.stopPropagation()
      const { clientX } = e
      const offered = !now.studio.timeline.careful || e.altKey
      follow(e, {
        onMove: seekTo,
        onTap() {
          seekTo(clientX)
          // The next sound that is chosen will go there.
          if (offered) now.studio.openSounds(kind, true)
        },
      })
    },

    open(slideId) {
      const { slide } = sceneOf(slideId)
      const room = roomToOpen(slide.animation)
      if (room) addMove(now.studio, slide, room)
    },

    showMenu(anchor, target, point) {
      const { studio } = now
      const { slideId } = target
      if (slideId !== undefined && slideId !== studio.doc.activeId) studio.seek('kind' in target ? startOf(target) : { slideId, at: 0 })
      if ('kind' in target && !studio.picks.some((other) => pickedKey(other) === pickedKey(target))) studio.pick(target)
      now.openMenu(anchor, target, point)
    },

    unfold: (slideId) => now.unfold(slideId),
  }

  return {
    gestures,
    /** Tells what is on screen, for the next gesture. */
    show: (showing: Showing) => {
      now = showing
    },
    /** A press on the ruler, or anywhere without anything of its own, takes the film there. A finger may only want to move the band. */
    scrub(e: PointerEvent) {
      const { clientX } = e
      if (e.button !== 0 || isPast(clientX)) return
      const go = () => seekTo(clientX)
      if (e.pointerType !== 'touch') go()
      follow(e, { onMove: seekTo, onTap: e.pointerType === 'touch' ? go : undefined })
    },
    /** What the canvas shows while the pointer goes by. */
    peek: (x: number | null) => now.clock.peek(x === null || isPast(x) ? null : momentUnder(x)),
  }
}
