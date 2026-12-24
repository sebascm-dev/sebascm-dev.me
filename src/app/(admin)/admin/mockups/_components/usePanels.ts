'use client'

// Which settings are in sight, and what is picked on the timeline: one follows
// the other.

import { useCallback, useMemo, useState } from 'react'
import { isThere, togglePicked, type Picked, type StudioDoc } from '@/lib/mockup'

export type Tab = 'slide' | 'mockup' | 'text'
/** In an animated document, whether the panels are about how things look or about how they move. */
export type Mode = 'style' | 'animate'
/** Which part of its stay the movement of something is about. */
export type Phase = 'enter' | 'middle' | 'exit'

type Place = { tab: Tab; phase?: Phase; /** Its settings are only about movement. */ moving: boolean }
const PLACES: Record<Picked['kind'], Place> = {
  enter: { tab: 'mockup', phase: 'enter', moving: true },
  move: { tab: 'mockup', phase: 'middle', moving: true },
  exit: { tab: 'mockup', phase: 'exit', moving: true },
  transition: { tab: 'slide', moving: true },
  text: { tab: 'text', moving: false },
}
/** Where the settings of something are. */
export const tabOf = ({ kind }: Picked): Tab => PLACES[kind].tab

const NONE: Picked[] = []

export function usePanels(doc: StudioDoc) {
  const [tab, showTab] = useState<Tab>('mockup')
  const [mode, storeMode] = useState<Mode>('style')
  const [phase, storePhase] = useState<Phase>('middle')
  const [chosen, setPicks] = useState<Picked[]>(NONE)

  // Like any other selection, it lasts while there is something of it left.
  const picks = useMemo(() => {
    const there = doc.animated ? chosen.filter((picked) => isThere(doc, picked)) : NONE
    return there.length === chosen.length ? chosen : there.length === 0 ? NONE : there
  }, [doc, chosen])

  /** Lets go of what does not belong to the settings in sight. */
  const keep = useCallback((stays: (place: Place) => boolean) => setPicks((now) => (now.every((picked) => stays(PLACES[picked.kind])) ? now : NONE)), [])

  const openTab = useCallback(
    (next: Tab) => {
      showTab(next)
      keep((place) => place.tab === next)
    },
    [keep],
  )
  const setMode = useCallback(
    (next: Mode) => {
      storeMode(next)
      if (next === 'style') keep((place) => !place.moving)
    },
    [keep],
  )
  const setPhase = useCallback(
    (next: Phase) => {
      storePhase(next)
      keep((place) => !place.phase || place.phase === next)
    },
    [keep],
  )

  /** Chooses something on the timeline and opens its settings, or adds it to what is chosen. */
  const choose = useCallback((picked: Picked, more = false) => {
    if (more) return setPicks((now) => togglePicked(now, picked))
    const { tab, phase, moving } = PLACES[picked.kind]
    setPicks([picked])
    showTab(tab)
    if (moving) storeMode('animate')
    if (phase) storePhase(phase)
  }, [])

  return { tab, openTab, mode, setMode, phase, setPhase, picks, setPicks, choose, release: useCallback(() => setPicks(NONE), []) }
}
