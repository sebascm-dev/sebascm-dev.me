// Drags, turns of the wheel and pinches mapped onto the editor state. Pure, so
// the feel of them (sensitivity, limits, direction) is pinned down by tests.

import type { Placement } from './layouts'
import { clampNumber } from './render'

export type DragMode = 'zoom' | 'tilt'

type DragStart = Pick<Placement, 'offsetX' | 'offsetY' | 'rotateX' | 'rotateY'>
type Size = { width: number; height: number }

/** Largest offset from the centre, in % of the canvas: enough to show the end of a phone up close. */
export const OFFSET_LIMIT = 60
/** Largest tilt around X or Y, in degrees. */
export const TILT_LIMIT = 60
export const ZOOM_RANGE = { min: 25, max: 600 } as const
/** Degrees of tilt for a drag across the whole canvas. */
const TILT_PER_CANVAS = 120
/** Share of the normal sensitivity used while Shift is held. */
const PRECISION_FACTOR = 0.25

// A tenth is under a pixel of the canvas: whole numbers would move the mockup in
// steps that can be seen. The `|| 0` gets rid of negative zeros.
const round = (value: number) => Math.round(value * 10) / 10 || 0
const within = (value: number, limit: number) => clampNumber(value, -limit, limit)

/** Where a drag of (dx, dy) px leaves the mockup, unrounded. */
function dragged(mode: DragMode, start: DragStart, dx: number, dy: number, size: Size): Partial<DragStart> {
  if (mode === 'zoom') {
    return {
      offsetX: within(start.offsetX + (dx / size.width) * 100, OFFSET_LIMIT),
      offsetY: within(start.offsetY + (dy / size.height) * 100, OFFSET_LIMIT),
    }
  }
  // Dragging right turns the face to the right (+Y); dragging up tips the top
  // edge away from the viewer (+X), which is why dy is inverted.
  return {
    rotateX: within(start.rotateX - (dy / size.height) * TILT_PER_CANVAS, TILT_LIMIT),
    rotateY: within(start.rotateY + (dx / size.width) * TILT_PER_CANVAS, TILT_LIMIT),
  }
}

/** A placement as the state keeps it. */
export function roundPlacement<T extends Partial<Placement>>(placement: T): T {
  return Object.fromEntries(Object.entries(placement).map(([key, value]) => [key, round(value as number)])) as T
}

/**
 * @param dx Horizontal pointer travel since the gesture started, in px.
 * @param dy Vertical pointer travel since the gesture started, in px.
 * @param size On-screen size of the canvas, in px.
 * @param precision Fine control while Shift is held: a quarter of the travel.
 */
export function applyDrag(mode: DragMode, start: DragStart, dx: number, dy: number, size: Size, { precision = false }: { precision?: boolean } = {}): Partial<DragStart> {
  const factor = precision ? PRECISION_FACTOR : 1
  return roundPlacement(dragged(mode, start, dx * factor, dy * factor, size))
}

/** Pointer travel, in px, below which a press counts as a click rather than a drag. */
const TAP_TOLERANCE = 4

/** Whether a press that travelled (dx, dy) px was a tap rather than a drag. */
export function isTap(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) < TAP_TOLERANCE
}

// ─── Wheel, trackpad and fingers ────────────────────────────────────────────

/**
 * Most travel of one turn of the wheel that counts, in px. Fingers on a trackpad
 * stay below it and move the mockup as far as they go; a notch of a mouse wheel
 * reports a hundred at once.
 */
const WHEEL_STEP = 24
/** The same while zooming: a notch is 13 %, and a pinch is followed exactly. */
const ZOOM_STEP = 12

export type WheelTurn = {
  dx: number
  dy: number
  /** Ctrl is held, which is also how browsers report a pinch on a trackpad. */
  zooming: boolean
}

/**
 * Where a turn of the wheel leaves the mockup, unrounded: the next turn starts
 * from there, so that the slow ones add up as well.
 */
export function applyWheel(mode: DragMode, from: Placement, { dx, dy, zooming }: WheelTurn, size: Size): Placement {
  if (zooming) return { ...from, zoom: clampNumber(from.zoom * Math.exp(-within(dy, ZOOM_STEP) / 100), ZOOM_RANGE.min, ZOOM_RANGE.max) }
  // The content goes the way it does on a page: up when scrolling down.
  return { ...from, ...dragged(mode, from, -within(dx, WHEEL_STEP), -within(dy, WHEEL_STEP), size) }
}

/** Where two fingers leave the mockup: `spread` times as far apart, their middle (dx, dy) px away. */
export function applyPinch(start: Placement, spread: number, dx: number, dy: number, size: Size): Partial<Placement> {
  return roundPlacement({ ...dragged('zoom', start, dx, dy, size), zoom: clampNumber(start.zoom * spread, ZOOM_RANGE.min, ZOOM_RANGE.max) })
}

// ─── Pads ───────────────────────────────────────────────────────────────────

/** A point on the tilt pad (0-1 on each axis, origin top-left) as a rotation. */
export function tiltFromPad(x: number, y: number): { rotateX: number; rotateY: number } {
  return roundPlacement({ rotateX: within(-(y - 0.5) * 2 * TILT_LIMIT, TILT_LIMIT), rotateY: within((x - 0.5) * 2 * TILT_LIMIT, TILT_LIMIT) })
}

/** Inverse of tiltFromPad: where the pad handle sits for a given rotation. */
export function padFromTilt(rotateX: number, rotateY: number): { x: number; y: number } {
  return {
    x: 0.5 + rotateY / (2 * TILT_LIMIT),
    y: 0.5 - rotateX / (2 * TILT_LIMIT),
  }
}

/** A point on the position pad as an offset from the centre, in % of the canvas. */
export function offsetFromPad(x: number, y: number): { offsetX: number; offsetY: number } {
  return roundPlacement({ offsetX: within((x - 0.5) * 2 * OFFSET_LIMIT, OFFSET_LIMIT), offsetY: within((y - 0.5) * 2 * OFFSET_LIMIT, OFFSET_LIMIT) })
}

export function padFromOffset(offsetX: number, offsetY: number): { x: number; y: number } {
  return { x: 0.5 + offsetX / (2 * OFFSET_LIMIT), y: 0.5 + offsetY / (2 * OFFSET_LIMIT) }
}
