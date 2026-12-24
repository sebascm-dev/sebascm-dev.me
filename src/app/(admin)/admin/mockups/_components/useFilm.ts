'use client'

// What an animated document adds to the studio: the clock, whoever plays its
// videos and its sounds and how its timeline is shown.

import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { SCALE, getActiveSlide, heldClip, lookAt, wholeAt, type Glimpse, type Moment, type StudioDoc } from '@/lib/mockup'
import { createClock } from './player'
import { createLiveProjector } from './projector'
import { createSpeaker } from './speaker'

/** How the timeline is shown. */
export type TimelineView = {
  /** Px a second takes. */
  scale: number
  compact: boolean
  /** Blocks are only offered while Alt is pressed. */
  careful: boolean
}

const VIEW_KEY = 'mockup-studio:timeline'
const DEFAULT_VIEW: TimelineView = { scale: SCALE.rest, compact: false, careful: false }

function readView(): TimelineView {
  try {
    return { ...DEFAULT_VIEW, ...JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') }
  } catch {
    return DEFAULT_VIEW
  }
}

/** @param show Shows something else of the document, which is not an edit of it. */
export function useFilm(doc: StudioDoc, show: (change: (doc: StudioDoc) => StudioDoc) => void) {
  const [clock] = useState(() => createClock(doc))
  const [projector] = useState(() => createLiveProjector(clock))
  const [speaker] = useState(() => createSpeaker(clock))
  const [view, storeView] = useState(readView)
  useEffect(() => projector.start(), [projector])
  useEffect(() => speaker.start(), [speaker])
  useLayoutEffect(() => {
    clock.load(doc)
    projector.load(doc)
    speaker.load(doc)
  }, [clock, projector, speaker, doc])

  const setView = useCallback((patch: Partial<TimelineView>) => {
    storeView((now) => {
      const next = { ...now, ...patch }
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(next))
      } catch {
        // It is only a preference.
      }
      return next
    })
  }, [])

  /** Takes the film to a moment: its slide, and the text in sight, are the ones being edited. */
  const seek = useCallback(
    (moment: Moment) => {
      clock.seek(moment)
      show((d) => lookAt(d, moment))
    },
    [clock, show],
  )

  /** Shows what there is to see of something that has just been chosen or changed. */
  const glance = useCallback(
    (glimpse: Glimpse | null, wait = 0) => {
      if (!glimpse) return
      const { slideId, from, to, rest } = glimpse
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (to <= from || calm) seek({ slideId, at: rest })
      else clock.glance(glimpse, wait)
    },
    [clock, seek],
  )

  const pause = useCallback(() => {
    if (!clock.get().playing) return
    clock.pause()
    seek(clock.get().moment)
  }, [clock, seek])

  /** Takes the film to where the words in hand can be read, for them to be written. */
  const showWords = useCallback(() => {
    if (!doc.animated) return
    const slide = getActiveSlide(doc)
    const clip = heldClip(slide)
    if (!clip) return
    const { moment, playing } = clock.get()
    const inSight = moment.slideId === slide.id && moment.at >= clip.start && moment.at < clip.end
    if (playing) clock.pause()
    if (playing || !inSight) seek({ slideId: slide.id, at: inSight ? moment.at : wholeAt(clip) })
  }, [clock, doc, seek])

  return { clock, projector, speaker, view, setView, seek, glance, pause, showWords }
}
