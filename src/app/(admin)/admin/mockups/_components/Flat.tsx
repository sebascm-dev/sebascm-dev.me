'use client'

// What devices have drawn with curves, as a flat picture, for the files. When
// Chrome draws a page on a canvas it goes wrong with those that are in
// perspective: their gradients end up somewhere else and their strokes come out
// thicker. On screen it makes a flat picture of a device before it turns it, so
// here it is done by hand.

import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Icon } from '@tabler/icons-react'
import { deviceArtUrl, deviceForSlot, findDevice, findVariant, type Slide } from '@/lib/mockup'
import css from './studio.module.css'
import { cx } from './ui'

/** The most a picture is made of: its longest side and all of it, in pixels. */
const MAX_SIDE = 8192
const MAX_PIXELS = 32_000_000
/** Side of the grid the icons are drawn on. */
const ICON_GRID = 24

/** Made by the processor: from the graphics card, it would have to be brought back for each picture of a film. */
const penOf = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: true })

const drawings = new Map<string, HTMLImageElement>()

/** Has at hand the bodies of the devices of a slide: they are there from the first time they are drawn. */
export async function readyToFlatten({ state }: Slide): Promise<void> {
  const load = async (url: string) => {
    if (!url || drawings.has(url)) return
    const drawing = new Image()
    drawing.src = url
    await drawing.decode()
    drawings.set(url, drawing)
  }
  await Promise.all(
    Array.from({ length: state.count }, (_, index) => {
      const { deviceId, variantId } = deviceForSlot(state, index)
      const device = findDevice(deviceId)
      return load(deviceArtUrl(device, findVariant(device, variantId)))
    }),
  )
}

/** @param pixels Those it has across. */
export function FlatDrawing({ url, pixels, className, style }: { url: string; pixels: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const drawing = drawings.get(url)
    if (!canvas || !drawing) return
    const tall = drawing.naturalHeight / drawing.naturalWidth
    const width = Math.min(pixels, MAX_SIDE, MAX_SIDE / tall, Math.sqrt(MAX_PIXELS / tall))
    canvas.width = Math.round(width)
    canvas.height = Math.round(width * tall)
    penOf(canvas)?.drawImage(drawing, 0, 0, canvas.width, canvas.height)
  }, [url, pixels])
  return <canvas ref={ref} aria-hidden className={cx(css.film, className)} style={style} />
}

export function FlatIcon({ icon: Drawing, color, stroke, pixels, style }: { icon: Icon; color: string; stroke: number; pixels: number; style: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const context = canvas && penOf(canvas)
    const icon = canvas?.querySelector('svg')
    if (!canvas || !context || !icon) return
    canvas.width = canvas.height = Math.max(1, Math.ceil(pixels))
    context.scale(canvas.width / ICON_GRID, canvas.height / ICON_GRID)
    context.fillStyle = context.strokeStyle = color
    context.lineWidth = stroke
    context.lineCap = context.lineJoin = 'round'
    const solid = icon.getAttribute('fill') !== 'none'
    for (const path of icon.querySelectorAll('path')) {
      const line = new Path2D(path.getAttribute('d') ?? '')
      if (solid) context.fill(line)
      else context.stroke(line)
    }
  }, [Drawing, color, stroke, pixels])
  return (
    <canvas ref={ref} aria-hidden className={css.film} style={style}>
      {/* Nobody sees what there is inside a canvas: it is only there to be read. */}
      <Drawing color={color} stroke={stroke} />
    </canvas>
  )
}
