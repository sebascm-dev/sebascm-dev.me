'use client'

// What the canvas points out while a text, or the mockup next to it, is being
// placed. How long each line is gets decided in lib/mockup/guides.

import { useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { pickedKey, spacingGuides, strayOf, textOutline, textSide, type Box, type Guide, type GuideTone } from '@/lib/mockup'
import { MARGIN } from './MockupCanvas'
import { EASE } from './motion'
import { cx } from './ui'
import { useStudio } from './useStudio'

type Props = { width: number; height: number }

const TEXTS = '[data-text-block]'

/** Where something of the canvas is, in px from its corner. */
function boxOf(canvas: HTMLElement | null, selector: string): Box | null {
  const node = canvas?.querySelector(selector)
  if (!canvas || !node) return null
  const frame = canvas.getBoundingClientRect()
  const { left, top, width, height } = node.getBoundingClientRect()
  // The texts have some room around them while they are uncovered.
  const room = selector === TEXTS ? parseFloat(getComputedStyle(node).paddingLeft) : 0
  return { left: left - frame.left + room, top: top - frame.top + room, width: width - 2 * room, height: height - 2 * room }
}

const sameBox = (a: Box | null, b: Box | null) => a === b || (a !== null && b !== null && (['left', 'top', 'width', 'height'] as const).every((key) => Math.abs(a[key] - b[key]) < 0.5))

/** A line around the text being written, or around all of them while their place is being chosen. */
export function TextOutline({ width, height }: Props) {
  const { state, canvasRef, selectedTextId, textPointed } = useStudio()
  const [box, setBox] = useState<Box | null>(null)
  const line = textPointed ? null : selectedTextId
  const on = !state.hideText && state.texts.length > 0 && (textPointed || line !== null)
  useLayoutEffect(() => {
    if (!on) return
    const next = boxOf(canvasRef.current, line ? `[data-text-line="${line}"]` : TEXTS)
    setBox((now) => (sameBox(now, next) ? now : next))
  }, [on, line, state, canvasRef, width, height])
  if (!box) return null
  const { radius, ...place } = textOutline(box, { width, height }, { side: textSide(state), margin: MARGIN * Math.min(width, height), full: line === null || state.texts.length === 1 })
  return <span aria-hidden className={cx('absolute border-2 border-[rgba(125,125,125,0.9)] pointer-events-none transition-opacity duration-150', !on && 'opacity-0')} style={{ ...place, borderRadius: radius }} />
}

const COLOR: Record<GuideTone, string> = { off: '#ff9f0a', right: '#d6ffe2', tight: '#ff453a' }
/** Time the lines stay after the last change, in ms. */
const LINGER = 1500

function GuideLine({ axis, tone, left, top, length }: Guide) {
  const color = COLOR[tone]
  const thick = tone === 'tight' ? 2 : 1.5
  const along = axis === 'x'
  return (
    <span
      className="absolute"
      style={{
        left: along ? left : left - thick / 2,
        top: along ? top - thick / 2 : top,
        width: along ? length : thick,
        height: along ? thick : length,
        background: `linear-gradient(${along ? 'to right' : 'to bottom'}, transparent, ${color} 22%, ${color} 78%, transparent)`,
        filter: `drop-shadow(0 0 4px ${color})`,
      }}
    >
      {tone === 'right' && <span className="absolute left-1/2 top-1/2 size-[7px] -translate-1/2 rounded-full" style={{ background: color }} />}
    </span>
  )
}

/** While the mockup is moved next to a text: how far it is from its place, and from the edge. */
export function SpacingGuides({ width, height }: Props) {
  const { slide, state, picks, canvasRef } = useStudio()
  const [guides, setGuides] = useState<Guide[]>([])
  const side = textSide(state)
  const paired = !state.hideText && state.texts.length > 0 && state.hasMockup && !state.hideMockup
  /** What is being placed: the mockup of the slide, or that of one of its moves. */
  const subject = [slide.id, ...picks.map(pickedKey)].join('+')
  /** What sets them off. Another subject, or another size of the window, does not. */
  const placed = [subject, state.offsetX, state.offsetY, state.zoom, state.gapToMockup, side].join()
  const seen = useRef(placed)
  useLayoutEffect(() => {
    const [before, now] = [seen.current, placed]
    seen.current = placed
    if (before === now || before.split(',')[0] !== subject || !paired) return
    const text = boxOf(canvasRef.current, TEXTS)
    const mockup = boxOf(canvasRef.current, '[data-mockup]')
    if (!text || !mockup) return
    const { offsetX, offsetY } = strayOf(state)
    const away = { x: (offsetX / 100) * width, y: (offsetY / 100) * height }
    setGuides(spacingGuides({ side, canvas: { width, height }, margin: MARGIN * Math.min(width, height), text, mockup, away, even: state.gapToMockup === 100 }))
  }, [placed, paired, side, subject, state, canvasRef, width, height])
  useLayoutEffect(() => {
    if (guides.length === 0) return
    const timer = setTimeout(() => setGuides([]), LINGER)
    return () => clearTimeout(timer)
  }, [guides])
  return (
    <AnimatePresence>
      {guides.length > 0 && (
        <motion.div aria-hidden className="absolute inset-0 pointer-events-none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={EASE}>
          {guides.map((guide) => (
            <GuideLine key={guide.id} {...guide} />
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
