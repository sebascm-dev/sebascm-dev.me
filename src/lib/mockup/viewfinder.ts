// The viewfinder: the whole mockup in small, and over it a frame around the part
// that the canvas shows. Moving the frame points the camera somewhere else.

import { reachable } from './interaction'
import { roundPlacement, type Offset, type Placement } from './layouts'
import { restsOnEdge, type MockupState } from './state'

/** A distance from the middle of the canvas, as a fraction of its size. */
export type Point = { x: number; y: number }

/** Zoom that shows any mockup whole. */
const WHOLE = 100

/** What the viewfinder shows, over the slide: the mockup whole and in the middle, without the text. */
export function finderPatch(state: MockupState): Partial<MockupState> {
  // A text below a page lifts it off the edge of the canvas: without it, the
  // viewfinder would show the page standing on it.
  const kept = restsOnEdge(state) !== restsOnEdge({ ...state, hideText: true })
  return { zoom: Math.min(WHOLE, state.zoom), offsetX: 0, offsetY: 0, hideText: kept ? state.hideText : true }
}

/**
 * Where a mockup that nobody has moved is, on the canvas and in the picture of
 * the viewfinder. The text pushes it away from the middle of the canvas.
 */
export type Anchors = { canvas: Point; picture: Point }

/** The frame of the viewfinder: its middle, and its size as a fraction of the picture. */
export function finderFrame({ zoom, offsetX, offsetY }: Placement, { canvas, picture }: Anchors): Point & { size: number } {
  const size = Math.min(WHOLE, zoom) / zoom
  return { size, x: picture.x - (canvas.x + offsetX / 100) * size, y: picture.y - (canvas.y + offsetY / 100) * size }
}

/** The opposite: where the mockup has to be for the frame to have its middle there. */
export function offsetForFrame({ x, y }: Point, zoom: number, { canvas, picture }: Anchors): Offset {
  const size = Math.min(WHOLE, zoom) / zoom
  return roundPlacement(reachable({ offsetX: ((picture.x - x) / size - canvas.x) * 100, offsetY: ((picture.y - y) / size - canvas.y) * 100 }, zoom))
}
