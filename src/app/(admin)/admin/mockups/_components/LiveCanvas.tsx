'use client'

// The slide on the canvas: as it was designed or, in an animated document, as
// it is at the moment the clock says.

import { useMemo, type Ref } from 'react'
import { poseAt } from '@/lib/mockup'
import { MockupCanvas, type CanvasHandlers } from './MockupCanvas'
import { shownMoment, useClock } from './player'
import { ProjectorContext } from './projector'
import { useStudio } from './useStudio'

/** The film at the moment that is on screen. Without anything to handle, it is only there to be seen. */
export function FilmCanvas({ width, handlers, ref }: { width: number; handlers?: CanvasHandlers; ref?: Ref<HTMLDivElement> }) {
  const { doc, selectedTextId, projector, stop, light } = useStudio()
  const { slideId, at } = useClock(shownMoment)
  const playing = useClock((state) => state.playing)
  const still = useClock(({ peek }) => !peek) && !playing
  // One that has just been taken away is on for as long as the clock takes to hear about it.
  const index = Math.max(0, doc.slides.findIndex(({ id }) => id === slideId))
  // While it is being edited, what counts is where things end up. How they get there is seen when it plays.
  const editing = handlers !== undefined && !playing
  const whole = editing && still && at === stop
  const pose = useMemo(() => poseAt(doc.slides, index, at, { whole, placed: editing }), [doc.slides, index, at, whole, editing])
  const writing = editing && still && selectedTextId !== null
  // Words being written stand still, and whole.
  const shown = useMemo(() => (writing ? { ...pose, text: null } : pose), [writing, pose])
  return (
    <ProjectorContext.Provider value={projector}>
      <MockupCanvas ref={ref} slide={doc.slides[index]} width={width} pose={shown} lean={light} handlers={still ? handlers : undefined} empty={handlers ? undefined : 'blank'} />
    </ProjectorContext.Provider>
  )
}

export function LiveCanvas(props: { width: number; handlers: CanvasHandlers }) {
  const { doc, slide, canvasRef } = useStudio()
  return doc.animated ? <FilmCanvas ref={canvasRef} {...props} /> : <MockupCanvas ref={canvasRef} slide={slide} {...props} />
}
