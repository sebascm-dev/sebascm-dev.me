'use client'

// What the pointer, the wheel and the fingers do on the canvas. How far each of
// them takes the mockup is decided in lib/mockup/interaction.

import { useEffect, useRef, useState, type DragEvent, type PointerEvent, type RefObject } from 'react'
import { applyDrag, applyPinch, applyWheel, isTap, placementOf, roundPlacement, type Placement } from '@/lib/mockup'
import { useStudio } from './useStudio'

type Point = { x: number; y: number }

type Press = {
  start: Placement
  /** Middle of the fingers, and the distance between them: zero for a single one. */
  middle: Point
  spread: number
  /** Becomes true once the pointer travels past the tap tolerance. */
  moved: boolean
}

/** Time without turns, in ms, after which the wheel has stopped. */
const WHEEL_REST = 260
/** Some browsers count what the wheel turns in lines, of this many px. */
const LINE = 16

/** Lets go of a text being edited, or of a button that Enter would press again. */
function dropFocus() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

function measure(fingers: Map<number, Point>): Pick<Press, 'middle' | 'spread'> {
  const [a, b = a] = [...fingers.values()]
  return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, spread: Math.hypot(a.x - b.x, a.y - b.y) }
}

/**
 * @param area Listens to the wheel: the canvas and the room around it.
 * @param width On-screen size of the canvas, in px.
 * @param wheel Whether the wheel does anything.
 * @param onTap A press that went nowhere, at that point of the window.
 */
export function useCanvasGestures(area: RefObject<HTMLElement | null>, { width, height, wheel, onTap }: { width: number; height: number; wheel: boolean; onTap: (x: number, y: number) => void }) {
  const { state, update, dragMode } = useStudio()
  const [busy, setBusy] = useState(false)
  const press = useRef<Press | null>(null)
  const fingers = useRef(new Map<number, Point>())
  /** Where the wheel has taken the mockup so far, unrounded; null while it is still. */
  const turned = useRef<Placement | null>(null)
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(rest.current), [])

  // React listens to the wheel passively, and Ctrl would zoom the whole page.
  useEffect(() => {
    const node = area.current
    if (!node || !wheel || !width) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (!turned.current) {
        dropFocus()
        setBusy(true)
      }
      const unit = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE : 1
      // Shift turns the wheel of a mouse sideways; not every browser says so.
      const sideways = e.shiftKey && e.deltaX === 0
      const next = applyWheel(
        dragMode,
        turned.current ?? placementOf(state),
        { dx: (sideways ? e.deltaY : e.deltaX) * unit, dy: sideways ? 0 : e.deltaY * unit, zooming: e.ctrlKey || e.metaKey },
        { width, height },
      )
      turned.current = next
      update(roundPlacement(next))
      clearTimeout(rest.current)
      rest.current = setTimeout(() => {
        turned.current = null
        setBusy(false)
      }, WHEEL_REST)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [area, wheel, width, height, dragMode, state, update])

  const begin = (moved: boolean) => {
    press.current = { start: placementOf(state), ...measure(fingers.current), moved }
    setBusy(moved)
  }

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || fingers.current.size > 1) return
    dropFocus()
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    begin(fingers.current.size > 1)
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const from = press.current
    if (!from || !fingers.current.has(e.pointerId)) return
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const { middle, spread } = measure(fingers.current)
    const dx = middle.x - from.middle.x
    const dy = middle.y - from.middle.y
    if (!from.moved) {
      if (isTap(dx, dy)) return
      from.moved = true
      setBusy(true)
    }
    update(from.spread > 0 ? applyPinch(from.start, spread / from.spread, dx, dy, { width, height }) : applyDrag(dragMode, from.start, dx, dy, { width, height }, { precision: e.shiftKey }))
  }

  const release = (e: PointerEvent<HTMLElement>) => {
    if (!fingers.current.delete(e.pointerId)) return
    // The finger that stays goes on from where it is.
    if (fingers.current.size > 0) return begin(true)
    press.current = null
    setBusy(false)
  }

  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const tapped = press.current && !press.current.moved
    release(e)
    if (tapped) onTap(e.clientX, e.clientY)
  }

  /** Taken by a picture, the browser would drag it away and cancel the gesture. */
  const onDragStart = (e: DragEvent) => e.preventDefault()

  return { busy, canvas: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: release, onDragStart } }
}
