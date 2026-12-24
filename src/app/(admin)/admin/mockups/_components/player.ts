'use client'

// The moment of the film that is on screen. It changes with every frame, so it
// lives out of React: only what has to follow it listens to it.

import { createContext, useContext, useSyncExternalStore } from 'react'
import { isOver, momentAt, playFrom, scenesOf, type Moment, type StudioDoc } from '@/lib/mockup'

export type ClockState = {
  moment: Moment
  playing: boolean
  /** What the pointer looks at on the timeline, while the film is still. */
  peek: Moment | null
}

export type Clock = ReturnType<typeof createClock>

/** The most a frame takes the film on: a window that was hidden goes on from where it was. */
const LONGEST_FRAME = 250

export function createClock(doc: StudioDoc) {
  let state: ClockState = { moment: { slideId: doc.activeId, at: 0 }, playing: false, peek: null }
  let scenes = scenesOf(doc)
  /** Slide being edited, which is not always the one on screen while the film is on. */
  let edited = doc.activeId
  let speed = 1
  let frame = 0
  /** Time of the last frame. */
  let last = 0
  const listeners = new Set<() => void>()
  const set = (change: Partial<ClockState>) => {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    // The first frame may carry a time from before it was asked for.
    const passed = Math.min(LONGEST_FRAME, Math.max(0, now - last))
    last = Math.max(now, last)
    set({ moment: playFrom(scenes, state.moment, passed * speed) })
  }
  const pause = () => {
    if (!state.playing) return
    cancelAnimationFrame(frame)
    set({ playing: false })
  }

  return {
    get: () => state,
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
    seek: (moment: Moment) => set({ moment, peek: null }),
    peek(moment: Moment | null) {
      if (!state.playing && moment !== state.peek) set({ peek: moment })
    },
    /** @param rate Times as fast as it is. */
    play(rate = 1) {
      speed = rate
      if (state.playing) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
      set({ playing: true, peek: null, moment: isOver(scenes, state.moment) ? momentAt(scenes, 0) : state.moment })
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
