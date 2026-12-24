'use client'

// The screen of a device with a video on it. Whoever shows the slide draws its
// frames here, over the picture that stands for it.

import { useContext, useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Footage } from '@/lib/mockup'
import { ProjectorContext } from './projector'
import css from './studio.module.css'

export type Film = {
  /** Slide and device in which it is. */
  slideId: string
  slot: number
  footage: Footage
  /** Px it is drawn with for each px of its layout. */
  fineness: number
}

export function Projection({ film: { slot, footage, fineness }, className, style }: { film: Film; className: string; style?: CSSProperties }) {
  const projector = useContext(ProjectorContext)
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = footage
  useLayoutEffect(() => {
    const screen = ref.current
    if (!projector || !screen) return
    // As many as are seen: with more, small letters would flicker.
    const shown = Math.max(screen.offsetWidth, (screen.offsetHeight * width) / height)
    const wide = Math.min(width, Math.max(1, Math.ceil(shown * fineness)))
    if (screen.width !== wide) {
      screen.width = wide
      screen.height = Math.round((wide * height) / width)
    }
    return projector.lend(slot, screen)
  }, [projector, slot, width, height, fineness])
  return projector && <canvas ref={ref} className={`${css.film} ${className}`} style={style} />
}
