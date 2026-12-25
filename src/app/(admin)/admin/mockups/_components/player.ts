'use client'

// The moment of the film that is on screen. It changes with every frame, so it
// lives out of React: only what has to follow it listens to it.

import { createContext, useContext, useSyncExternalStore } from 'react'
import { isOver, momentAt, playFrom, scenesOf, type Glimpse, type Moment, type StudioDoc } from '@/lib/mockup'

export type ClockState = {
  moment: Moment
  playing: boolean
  /** Times as fast as it is that it is being played. */
  rate: number
  /** Only a stretch is being played, for what there is to see in it: nothing of it is heard. */
  quiet: boolean
  /** What the pointer looks at on the timeline, while the film is still. */
  peek: Moment | null
  /** It has been seen in jerks: there is more to draw than this computer can. */
  jerky: boolean
}

export type Clock = ReturnType<typeof createClock>

/** The most a frame takes the film on: a window that was hidden goes on from where it was. */
const LONGEST_FRAME = 250
/** Frames a second in the light mode. */
const LIGHT_RATE = 30
/** Ms before its time in which a frame is already on time: screens do not keep that pace exactly. */
const EARLY = 3
/** Seconds with fewer frames than these look jerky, and it takes some of them in a row: the first one may only be getting ready. */
const SMOOTH = 24
const PATIENCE = 2

export function createClock(doc: StudioDoc) {
  let state: ClockState = { moment: { slideId: doc.activeId, at: 0 }, playing: false, rate: 1, quiet: false, peek: null, jerky: false }
  let scenes = scenesOf(doc)
  /** Slide being edited, which is not always the one on screen while the film is on. */
  let edited = doc.activeId
  /** The stretch being played on its own, if there is one, and how far it has got. */
  let once: { glimpse: Glimpse; time: number } | null = null
  /** What will play the next one, unless something else happens before. */
  let timer = 0
  let frame = 0
  /** Time of the last frame that was shown, and from when on there can be another. */
  let last = 0
  let due = 0
  /** Least ms from one to the next. */
  let pace = 0
  /** Frames there have been, shown or not, since a second began, and jerky seconds in a row. */
  let count = { since: 0, frames: 0, jerky: 0 }
  const listeners = new Set<() => void>()
  const set = (change: Partial<ClockState>) => {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  const watch = (now: number) => {
    count.frames++
    if (now - count.since < 1_000) return
    const jerky = count.frames < SMOOTH ? count.jerky + 1 : 0
    count = { since: now, frames: 0, jerky }
    if (jerky === PATIENCE && !state.jerky) set({ jerky: true })
  }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    watch(now)
    if (now < due - EARLY) return
    due = Math.max(due + pace, now)
    // The first frame may carry a time from before it was asked for.
    const passed = Math.min(LONGEST_FRAME, Math.max(0, now - last))
    last = Math.max(now, last)
    if (!once) return set({ moment: playFrom(scenes, state.moment, passed * state.rate) })
    const { glimpse } = once
    once.time += passed
    if (once.time < glimpse.to) return set({ moment: within(glimpse.slideId, once.time) })
    pause()
    set({ moment: { slideId: glimpse.slideId, at: glimpse.rest } })
  }
  /** What is on some time after a slide has come, be it still that one or the next. */
  const within = (slideId: string, time: number) => momentAt(scenes, (scenes.find(({ slide }) => slide.id === slideId)?.start ?? 0) + time)
  const start = (change: Partial<ClockState>) => {
    last = due = performance.now()
    count = { since: last, frames: 0, jerky: 0 }
    if (!state.playing) frame = requestAnimationFrame(tick)
    set({ ...change, playing: true, peek: null })
  }
  const forget = () => {
    clearTimeout(timer)
    once = null
  }
  const pause = () => {
    forget()
    if (!state.playing) return
    cancelAnimationFrame(frame)
    set({ playing: false })
  }

  return {
    get: () => state,
    /** Has it show fewer frames, or as many as the screen can. */
    lighten(on: boolean) {
      pace = on ? 1_000 / LIGHT_RATE : 0
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** Follows a change of the document. Going to another slide stops the film; still, it is always on the one being edited. */
    load(next: StudioDoc) {
      const { slideId, at } = state.moment
      const turned = next.activeId !== edited && next.activeId !== slideId
      scenes = scenesOf(next)
      edited = next.activeId
      if (!next.animated || turned) pause()
      const on = next.slides.find(({ id }) => id === slideId)
      if (!on || (!state.playing && slideId !== next.activeId)) set({ moment: { slideId: next.activeId, at: 0 }, peek: null })
      else if (at >= on.animation.duration) set({ moment: { slideId, at: on.animation.duration - 1 } })
    },
    seek(moment: Moment) {
      // The film goes on from there; a stretch on its own is over.
      if (once) pause()
      else forget()
      set({ moment, peek: null })
    },
    peek(moment: Moment | null) {
      if (!state.playing && moment !== state.peek) set({ peek: moment })
    },
    play(rate = 1) {
      forget()
      if (state.playing) set({ rate, quiet: false })
      else start({ rate, quiet: false, moment: isOver(scenes, state.moment) ? momentAt(scenes, 0) : state.moment })
    },
    /**
     * Plays a stretch once, and leaves the film where it says. Asked for
     * another one meanwhile, it goes on to that.
     *
     * @param wait Ms before it starts, for what may still be changing.
     */
    glance(glimpse: Glimpse, wait = 0) {
      forget()
      const go = () => {
        once = { glimpse, time: glimpse.from }
        start({ rate: 1, quiet: !glimpse.heard, moment: within(glimpse.slideId, glimpse.from) })
      }
      if (wait > 0) timer = window.setTimeout(go, wait)
      else go()
    },
    pause,
  }
}

export const ClockContext = createContext<Clock | null>(null)

export function useClockHandle(): Clock {
  const clock = useContext(ClockContext)
  if (!clock) throw new Error('useClock must be used inside StudioProvider')
  return clock
}

/** Something of the clock. `select` returns the same value while nothing of it changes. */
export function useClock<T>(select: (state: ClockState) => T): T {
  const clock = useClockHandle()
  const read = () => select(clock.get())
  return useSyncExternalStore(clock.subscribe, read, read)
}

/** What the canvas shows: where the pointer looks at, or where the film is. */
export const shownMoment = ({ moment, peek }: ClockState): Moment => peek ?? moment
