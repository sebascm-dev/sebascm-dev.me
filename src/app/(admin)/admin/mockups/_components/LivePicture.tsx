'use client'

// A picture of the painter that changes with the time of the slide. It has a
// canvas of its own: as an image of CSS, each moment of it would have to be
// encoded to be decoded again.

import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { paintOn, type Brush } from './painter'
import css from './studio.module.css'
import { cx } from './ui'

type Props = {
  /** Always the same one for the same picture. */
  brush: Brush
  /** Canvas of the slide, which decides its proportions. */
  size: { width: number; height: number }
  /** Pixels it is drawn with, across. */
  pixels: number
  /** Seconds since the slide came. */
  time: number
  style?: CSSProperties
}

export function LivePicture({ brush, size: { width, height }, pixels, time, style }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    if (ref.current) paintOn(ref.current, brush, { width, height }, pixels, time)
  }, [brush, width, height, pixels, time])
  return <canvas ref={ref} aria-hidden className={cx(css.film, 'absolute inset-0 size-full pointer-events-none')} style={style} />
}
