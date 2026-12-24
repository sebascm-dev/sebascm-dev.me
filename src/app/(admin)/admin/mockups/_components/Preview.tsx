'use client'

import { memo, useMemo } from 'react'
import type { MockupState, Slide } from '@/lib/mockup'
import { MockupCanvas } from './MockupCanvas'

/**
 * Live miniature of a slide, optionally with some settings changed. `cover`
 * fills the box and crops; otherwise the whole canvas fits inside it.
 */
export const Preview = memo(function Preview({
  slide,
  patch,
  width,
  height,
  cover = false,
}: {
  slide: Slide
  patch?: Partial<MockupState>
  width: number
  height: number
  cover?: boolean
}) {
  const shown = useMemo(() => (patch ? { ...slide, state: { ...slide.state, ...patch } } : slide), [slide, patch])
  const aspect = shown.state.width / shown.state.height
  const canvasWidth = cover ? Math.max(width, height * aspect) : Math.min(width, height * aspect)
  return (
    <span aria-hidden className="grid place-items-center overflow-hidden pointer-events-none" style={{ width, height }}>
      <MockupCanvas slide={shown} width={canvasWidth} preview />
    </span>
  )
})

/** Height of a column miniature: its real shape, within reason. */
export function previewHeight(state: Pick<MockupState, 'width' | 'height'>, width: number): number {
  return Math.round(Math.min(230, Math.max(70, (width * state.height) / state.width)))
}
