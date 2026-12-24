'use client'

// What a sound looks like: how loud every moment of it is, the same up and down.

import { memo, useLayoutEffect, useRef, type CSSProperties } from 'react'
import type { Sound } from '@/lib/mockup'
import { FINE, useOutline, type Outline } from './soundBank'
import { cx } from './ui'

/** Columns there are at most, of a pixel of the screen each; from there on, they are stretched. */
const MOST = 8_000
/** Brings what is quiet closer to what is loud. */
const LIFT = 0.8

/** How loud something is at a part of its length, both from 0 to 1. */
export type Turn = { at: number; level: number }
const EVEN: Turn[] = [{ at: 0, level: 1 }]

/** The loudest of a stretch of an outline; closer than its points, somewhere between two of them. */
function loudest(outline: Outline, from: number, to: number, loop: boolean): number {
  const at = (i: number) => (loop ? outline[i % outline.length] : (outline[i] ?? 0))
  const first = Math.floor(from)
  if (to - from < 1) return at(first) + (at(first + 1) - at(first)) * (from - first)
  let most = 0
  for (let i = first; i < to; i++) most = Math.max(most, at(i))
  return most
}

type Stretch = { /** Ms of the sound with which it begins, and how many there are. */ from: number; length: number; /** After its end, it begins again. */ loop: boolean; turns: Turn[]; width: number; height: number; color: string }

function draw(canvas: HTMLCanvasElement, outline: Outline | null, { from, length, loop, turns, width, height, color }: Stretch) {
  const { devicePixelRatio: ratio } = window
  const columns = Math.max(1, Math.min(MOST, Math.round(width * ratio)))
  const rows = Math.round(height * ratio)
  canvas.width = columns
  canvas.height = rows
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = color
  const point = (ms: number) => (ms * FINE) / 1_000
  let turn = 0
  for (let x = 0; x < columns; x++) {
    const part = x / columns
    while (turn < turns.length - 1 && turns[turn + 1].at <= part) turn++
    const [a, b] = [turns[turn], turns[turn + 1] ?? turns[turn]]
    const level = b.at > a.at ? a.level + ((b.level - a.level) * (part - a.at)) / (b.at - a.at) : b.level
    const tall = outline ? loudest(outline, point(from + part * length), point(from + ((x + 1) / columns) * length), loop) ** LIFT * level * rows : 0
    // Silence is seen as well.
    const line = Math.max(ratio, tall)
    context.fillRect(x, (rows - line) / 2, 1, line)
  }
}

export const Wave = memo(function Wave({
  sound,
  from = 0,
  length = sound.duration,
  loop = false,
  turns = EVEN,
  width,
  height,
  color = 'rgba(255, 255, 255, 0.75)',
  fluid = false,
  className,
  style,
}: { sound: Sound; /** How loud it is heard along it. Always the same list while it does not change. */ turns?: Turn[]; /** As wide as where it is, whatever it is drawn with. */ fluid?: boolean; className?: string; style?: CSSProperties } & Partial<Omit<Stretch, 'turns' | 'width' | 'height'>> & Pick<Stretch, 'width' | 'height'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const outline = useOutline(sound)
  useLayoutEffect(() => {
    if (canvas.current) draw(canvas.current, outline, { from, length, loop, turns, width, height, color })
  }, [outline, from, length, loop, turns, width, height, color])
  return <canvas ref={canvas} aria-hidden className={cx('pointer-events-none', className)} style={{ ...style, width: fluid ? '100%' : width, height }} />
})
