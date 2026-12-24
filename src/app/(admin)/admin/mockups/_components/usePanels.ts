'use client'

// Which settings are in sight, and what is picked on the timeline: one follows
// the other.

import { useCallback, useMemo, useState } from 'react'
import { getActiveSlide, heldClip, isThere, togglePicked, type Picked, type Slide, type StudioDoc } from '@/lib/mockup'

export type Tab = 'slide' | 'mockup' | 'text'
/** In an animated document, whether the settings are about how things look or about how they move. */
export type Mode = 'style' | 'animate'
/** Which part of its stay the movement of something is about. */
export type Phase = 'enter' | 'middle' | 'exit'

type Panel = { tab: Tab; mode: Mode; /** The last one looked at in each tab. */ phases: Record<Tab, Phase> }

const PLACES: Record<Picked['kind'], { tab: Tab; phase?: Phase; /** Its settings are only about movement. */ moving: boolean }> = {
  enter: { tab: 'mockup', phase: 'enter', moving: true },
  move: { tab: 'mockup', phase: 'middle', moving: true },
  exit: { tab: 'mockup', phase: 'exit', moving: true },
  transition: { tab: 'slide', moving: true },
  text: { tab: 'text', moving: false },
}
/** Where the settings of something are. */
export const tabOf = ({ kind }: Picked): Tab => PLACES[kind].tab

const NONE: Picked[] = []

/** What the settings in sight are about, of all that has a place on the timeline. */
function subjectOf({ tab, mode, phases }: Panel, slide: Slide, chosen: Picked | undefined): Picked | null {
  const slideId = slide.id
  if (tab === 'text') {
    const clip = heldClip(slide)
    return clip && { slideId, kind: 'text', id: clip.id }
  }
  if (mode === 'style') return null
  if (tab === 'slide') return { slideId, kind: 'transition' }
  const phase = phases.mockup
  if (phase !== 'middle') return { slideId, kind: phase }
  return chosen?.kind === 'move' && chosen.slideId === slideId ? chosen : null
}

export function usePanels(doc: StudioDoc) {
  const [panel, show] = useState<Panel>({ tab: 'mockup', mode: 'style', phases: { slide: 'middle', mockup: 'middle', text: 'enter' } })
  const [chosen, setPicks] = useState<Picked[]>(NONE)
  const { tab, phases } = panel

  const picks = useMemo(() => {
    if (!doc.animated) return NONE
    // Like any other selection, it lasts while there is something of it left.
    const there = chosen.filter((picked) => isThere(doc, picked))
    if (there.length > 1) return there.length === chosen.length ? chosen : there
    const subject = subjectOf(panel, getActiveSlide(doc), there[0])
    return subject && isThere(doc, subject) ? [subject] : NONE
  }, [doc, panel, chosen])

  /** Opens a tab on how its things look, unless told otherwise. What was chosen may not be of it, and is let go of. */
  const openTab = useCallback((next: Tab, mode: Mode = 'style', phase?: Phase) => {
    show(({ phases }) => ({ tab: next, mode, phases: phase ? { ...phases, [next]: phase } : phases }))
    setPicks(NONE)
  }, [])

  /**
   * Chooses something on the timeline, or adds it to what is chosen. The
   * settings of a single thing open, and it is what comes back.
   */
  const choose = useCallback(
    (picked: Picked, more = false): Picked | null => {
      const next = more ? togglePicked(picks, picked) : [picked]
      const [only, another] = next
      if (only && !another) {
        const { tab: own, phase, moving } = PLACES[only.kind]
        // A text may be chosen to change either thing about it.
        show((now) => ({ tab: own, mode: moving ? 'animate' : now.tab === own ? now.mode : 'style', phases: phase ? { ...now.phases, [own]: phase } : now.phases }))
      }
      setPicks(next)
      return only && !another ? only : null
    },
    [picks],
  )

  return { tab, mode: doc.animated ? panel.mode : 'style', phase: phases[tab], openTab, picks, setPicks, choose, release: useCallback(() => setPicks(NONE), []) }
}
