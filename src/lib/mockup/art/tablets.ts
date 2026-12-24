// Tablets and phones that unfold, seen from the front. Measured in millimetres
// and scaled to a drawing 1000 units wide.

import type { Body } from './types'
import { bevel, circle, inset, lens, path, roundRect, shade, smoothRect, smoothRects, type Box, type Pen, type Profile } from './pen'
import { drawGlass } from './phones'

/** Thin chamfer: a line of light between two dark ones. */
const CHAMFER: Profile = [[0, -0.5], [0.25, -0.05], [0.5, 0.5], [0.72, 0.1], [1, -0.55]]

type Side = 'top' | 'right' | 'bottom' | 'left'
type Key = [side: Side, from: number, to: number]

type SlabSpec = {
  width: number
  rim: number
  /** From the outer side to the screen, at the sides and above and below it. */
  bezel: [number, number]
  /** Corners of the body and of the screen. */
  corner: number
  radius: number
  keys: Key[]
  /** Camera: distance from the left and the top, and radius. */
  camera?: (width: number, height: number) => [number, number, number]
  /** With a soft frame around the inner screen and a hinge in the middle. */
  folds?: boolean
  /** Plastic lines that let the antennas through, above and below: distances from both sides. */
  lines?: number[]
}

const sideCamera = (from: number, radius = 1.1) => (width: number, height: number): [number, number, number] => [width - from, height / 2, radius]

const SPECS: Record<string, SlabSpec> = {
  'ipad-pro-11': { width: 177.5, rim: 0.9, bezel: [8.4, 8.4], corner: 14.2, radius: 6.2, keys: [['top', 151, 166], ['right', 20, 32], ['right', 35, 47]], camera: sideCamera(4.2) },
  'ipad-pro-13': { width: 215.5, rim: 0.9, bezel: [8.45, 8.45], corner: 14.2, radius: 6.2, keys: [['top', 189, 204], ['right', 20, 32], ['right', 35, 47]], camera: sideCamera(4.2) },
  'ipad-air': { width: 178.5, rim: 1, bezel: [9.4, 9.4], corner: 14.6, radius: 5.4, keys: [['top', 148, 166], ['right', 21, 32], ['right', 35, 46]], camera: sideCamera(4.8) },
  'ipad-air-13': { width: 214.9, rim: 1, bezel: [8.9, 8.9], corner: 14.6, radius: 5.4, keys: [['top', 184, 202], ['right', 21, 32], ['right', 35, 46]], camera: sideCamera(4.6) },
  'ipad-mini': { width: 134.8, rim: 0.95, bezel: [7, 7], corner: 14, radius: 7.6, keys: [['top', 14, 24.2], ['top', 26.4, 36.6], ['top', 101, 119.6]], camera: sideCamera(3.6) },
  'galaxy-tab-s12': { width: 185.4, rim: 0.9, bezel: [8.3, 8.3], corner: 10.6, radius: 1.8, keys: [['right', 45, 65], ['right', 75, 88]], camera: sideCamera(4, 0.8) },
  'surface-pro-13': { width: 209, rim: 1.1, bezel: [12.2, 5.8], corner: 8.4, radius: 0.8, keys: [['right', 20, 35], ['right', 42, 65]], camera: sideCamera(6.2, 1.9) },
  'iphone-duo': { width: 164, rim: 0.92, bezel: [3.1, 2.95], corner: 13.8, radius: 10.4, keys: [['top', 119, 129.8], ['top', 132.4, 143.2], ['right', 33.4, 52]], folds: true },
  'galaxy-z-fold-8': { width: 143.2, rim: 0.72, bezel: [2.45, 2.45], corner: 3.3, radius: 1.5, keys: [['right', 11, 27.5], ['right', 37, 48.5]], camera: (width) => [width * 0.75, 6.5, 1.6], folds: true, lines: [21.6, 44.8] },
}

const MARGIN = 10

function drawKey(pen: Pen, color: string, side: Side, from: number, to: number, height: number, out: number) {
  const flat = side === 'top' || side === 'bottom'
  const box: Box = {
    top: { x: from, y: -out, width: to - from, height: out + 3 },
    bottom: { x: from, y: height - 3, width: to - from, height: out + 3 },
    left: { x: -out, y: from, width: out + 3, height: to - from },
    right: { x: 997, y: from, width: out + 3, height: to - from },
  }[side]
  const outline = roundRect(box, Math.min(1.6, out * 0.5))
  pen.draw(outline, { fill: shade(color, -0.3) })
  pen.draw(outline, { fill: pen.linear([flat ? from : 0, flat ? 0 : from], [flat ? to : 0, flat ? 0 : to], [[0, shade(color, 0.7), 0.9], [0.06, shade(color, 0.2), 0.2], [0.5, shade(color, 0.3), 0.5], [0.94, shade(color, -0.4), 0.2], [1, shade(color, 0.6), 0.8]]) })
  pen.draw(outline, { stroke: shade(color, -0.75), width: 0.9, opacity: 0.75 })
}

/** Two halves that meet in the middle, with the caps that hide their hinge. */
function drawHinge(pen: Pen, color: string, spec: SlabSpec, k: number, height: number) {
  const gap = 0.55 * k
  const rim = spec.rim * k
  for (const [y, inwards] of [[0, 1], [height, -1]]) {
    const deep = y + inwards * rim * 1.25
    pen.draw(path`M${500 - gap * 1.6} ${y}Q${500 - gap * 0.3} ${y} ${500} ${deep}Q${500 + gap * 0.3} ${y} ${500 + gap * 1.6} ${y}Z`, { fill: '#000000' })
    pen.draw(path`M${500 - gap * 1.6} ${y}Q${500 - gap * 0.4} ${y + inwards * 0.6} ${500 - gap * 0.2} ${deep}`, { stroke: shade(color, 0.5), width: 0.9, opacity: 0.7 })
    const [from, to] = [y + inwards * rim * 1.35, y + inwards * (spec.bezel[1] - 0.5) * k]
    const cap = roundRect({ x: 466, y: Math.min(from, to), width: 68, height: Math.abs(to - from) }, 2)
    pen.draw(cap, { fill: pen.linear([0, from], [0, to], [[0, '#3a3c3e'], [0.4, '#2c2e30'], [1, '#232425']]) })
    pen.draw(cap, { stroke: '#0d0d0e', width: 1.4 })
    for (const x of [466, 530]) pen.draw(roundRect({ x, y: Math.min(from, to) + 1, width: 4, height: Math.abs(to - from) - 2 }, 1.6), { fill: '#17181a' })
  }
}

export function tabletBody(id: string, aspect: number): Body | null {
  const spec = SPECS[id]
  if (!spec) return null
  const k = 1000 / spec.width
  const [side, end] = [spec.bezel[0] * k, spec.bezel[1] * k]
  const screen: Box = { x: side, y: end, width: 1000 - 2 * side, height: (1000 - 2 * side) / aspect }
  const height = screen.height + 2 * end
  const box: Box = { x: 0, y: 0, width: 1000, height }
  const [corner, radius, rim] = [spec.corner * k, spec.radius * k, spec.rim * k]
  const drawCamera = (pen: Pen) => {
    if (!spec.camera) return
    const [x, y, r] = spec.camera(spec.width, height / k).map((value) => value * k)
    if (spec.folds) pen.draw(circle(x, y, r * 1.5), { fill: '#000000' })
    lens(pen, x, y, r)
  }

  return {
    height,
    screen,
    radius: [radius, radius],
    hole: smoothRect(screen, radius),
    corner: corner * 0.94,
    margin: MARGIN,
    // The one of a foldable is a hole in its screen; the rest are in the glass around it.
    front: spec.folds && spec.camera ? drawCamera : undefined,
    draw(pen, { color }) {
      const out = spec.folds ? 5 : 3.2
      for (const [where, from, to] of spec.keys) drawKey(pen, color, where, from * k, to * k, height, out)
      bevel(pen, { shape: smoothRects(box, corner), depth: rim + 0.6, color, profile: CHAMFER, span: [0, height], corner, steps: 10 })
      const glass = smoothRect(inset(box, rim), corner - rim)
      drawGlass(pen, glass, glass, spec.folds ? 2 : 5)
      if (spec.folds) {
        // The raised frame that keeps the inner screen off the other half.
        const edge = smoothRect(inset(box, rim + 0.4), corner - rim - 0.4)
        pen.draw(edge, { fill: pen.linear([0, 0], [0, height], [[0, '#3b3d3f'], [0.06, '#303234'], [0.5, '#2d2f31'], [0.94, '#2a2b2d'], [1, '#212224']]) })
        for (const [width, light] of [[8, 0.05], [5, 0.06], [2.4, 0.08]]) pen.draw(edge, { stroke: '#ffffff', width, opacity: light, clip: edge })
        pen.draw(smoothRect(inset(screen, -1.8), radius + 1.8), { stroke: '#000000', width: 2.6 })
      }
      const line = 1.2 * k
      for (const x of (spec.lines ?? []).flatMap((at) => [at * k, 1000 - at * k])) for (const y of [0, height - rim]) pen.draw(roundRect({ x: x - line / 2, y, width: line, height: rim }, 0), { fill: shade(color, -0.4), opacity: 0.6 })
      if (spec.folds) drawHinge(pen, color, spec, k, height)
      else drawCamera(pen)
    },
  }
}
