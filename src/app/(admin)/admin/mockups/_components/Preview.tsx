'use client'

import { memo, useEffect, useMemo, useState, type ReactNode, type Ref } from 'react'
import type { MockupState, Pose, Slide } from '@/lib/mockup'
import { MockupCanvas } from './MockupCanvas'
import css from './studio.module.css'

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

/** What is still to be painted, in order. */
const waiting = new Set<() => void>()
let frame = 0

function paintNext() {
  const [paint] = waiting
  if (paint) {
    waiting.delete(paint)
    paint()
  }
  frame = waiting.size > 0 ? requestAnimationFrame(paintNext) : 0
}

/**
 * Keeps what is in it until its turn. There is one at each frame, so that many
 * pictures at once do not stop what they come in.
 *
 * @param after Ms to let go before that.
 */
export function InTurn({ after = 0, children }: { after?: number; children: ReactNode }) {
  const [painted, setPainted] = useState(false)
  useEffect(() => {
    const paint = () => setPainted(true)
    const timer = setTimeout(() => {
      waiting.add(paint)
      frame ||= requestAnimationFrame(paintNext)
    }, after)
    return () => {
      clearTimeout(timer)
      waiting.delete(paint)
    }
  }, [after])
  return painted && <span className={css.comes}>{children}</span>
}

/** Height of a column miniature: the shape of the canvas, down to that of a story on a phone. */
export function previewHeight(state: Pick<MockupState, 'width' | 'height'>, width: number): number {
  return Math.round(Math.min((width * 16) / 9, Math.max(60, (width * state.height) / state.width)))
}
