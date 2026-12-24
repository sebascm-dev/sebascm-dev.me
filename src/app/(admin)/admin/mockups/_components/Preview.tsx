'use client'

import { memo, useMemo, type Ref } from 'react'
import type { MockupState, Pose, Slide } from '@/lib/mockup'
import { MockupCanvas } from './MockupCanvas'

/**
 * Live miniature of a slide, optionally with some settings changed. `cover`
 * fills the box and crops; otherwise the whole canvas fits inside it.
 */
export const Preview = memo(function Preview({
  slide,
  patch,
  pose,
  width,
  height,
  cover = false,
  optics = false,
  canvasRef,
}: {
  slide: Slide
  patch?: Partial<MockupState>
  /** What everything in it is doing, for a slide of an animated document. */
  pose?: Pose
  width: number
  height: number
  cover?: boolean
  /** Draws the lens of the portrait mode too; at this size it rarely shows. */
  optics?: boolean
  canvasRef?: Ref<HTMLDivElement>
}) {
  const shown = useMemo(() => (patch ? { ...slide, state: { ...slide.state, ...patch } } : slide), [slide, patch])
  const aspect = shown.state.width / shown.state.height
  const canvasWidth = cover ? Math.max(width, height * aspect) : Math.min(width, height * aspect)
  return (
    <span aria-hidden className="grid place-items-center overflow-clip pointer-events-none" style={{ width, height }}>
      <MockupCanvas ref={canvasRef} slide={shown} pose={pose} width={canvasWidth} preview optics={optics} />
    </span>
  )
})

/** Height of a column miniature: the shape of the canvas, down to that of a story on a phone. */
export function previewHeight(state: Pick<MockupState, 'width' | 'height'>, width: number): number {
  return Math.round(Math.min((width * 16) / 9, Math.max(60, (width * state.height) / state.width)))
}
