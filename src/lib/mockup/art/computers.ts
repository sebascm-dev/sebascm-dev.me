// Laptops and desktop screens seen from the front, in units of a drawing 1000
// units wide: the base of a laptop, or the panel of a screen on a desk.

import type { Body } from './types'
import { bodyTone, circle, path, roundRect, shade, smoothRect, type Box, type Pen, type Stop } from './pen'

// ─── Laptops ────────────────────────────────────────────────────────────────

type LaptopSpec = {
  /** Width of the lid. */
  lid: number
  /** From the lid to the screen: at the sides and above it. */
  side: number
  top: number
  /** From the screen to the base, and how much of it belongs to the lighter hinge. */
  below: number
  hinge: number
  corner: number
  /** Corners of the screen: above and below. */
  radius: [number, number]
  /** Metal seen around the lid. */
  rim: number
  base: number
  camera: 'notch' | 'island' | 'dot' | 'dots'
  /** `mac`: a flat slab with rounded lower corners. `wedge`: a thin edge over a belly that curves inwards. */
  body: 'mac' | 'wedge'
  feet: 'dark' | 'light' | 'strip'
}

const MAC: LaptopSpec = { lid: 822, side: 12.5, top: 13.4, below: 30, hinge: 21.5, corner: 26, radius: [9.5, 1], rim: 2.6, base: 36.4, camera: 'notch', body: 'mac', feet: 'dark' }
const NEW_PRO: LaptopSpec = { ...MAC, lid: 849, side: 11.5, top: 11.5, below: 16.3, hinge: 0, corner: 30, radius: [15, 15], camera: 'island' }
const AIR: LaptopSpec = { ...MAC, lid: 835, side: 18.2, top: 19.2, below: 38.3, hinge: 25, corner: 31, radius: [8.5, 1], rim: 4, base: 24.4 }
const WEDGE: LaptopSpec = { ...MAC, lid: 830, side: 11.5, top: 20, below: 29, hinge: 7, corner: 24, radius: [5, 5], rim: 2.6, base: 30, camera: 'dot', body: 'wedge' }

const LAPTOPS: Record<string, LaptopSpec> = {
  'macbook-pro-14-proled': NEW_PRO,
  'macbook-pro-16-proled': { ...NEW_PRO, corner: 27, side: 10.6, top: 10.6, base: 33 },
  'macbook-pro-14': MAC,
  'macbook-pro-16': { ...MAC, corner: 24, side: 11.4, top: 12.2, base: 33 },
  'macbook-air-m2': AIR,
  'macbook-air-15': { ...AIR, side: 16.2, top: 17.4, corner: 28, base: 22.6 },
  'macbook-neo': { ...AIR, lid: 858, side: 26, top: 26, below: 43.3, hinge: 27, corner: 38, radius: [10, 1], base: 29.8, camera: 'dot', feet: 'light' },
  'macbook-air-13': { ...AIR, lid: 838, side: 24, top: 30, below: 50, hinge: 25, corner: 27, radius: [0.5, 0.5], base: 23, camera: 'dot' },
  'dell-xps-14': { ...WEDGE, lid: 832, side: 5.7, top: 16.3, below: 4.6, hinge: 0, corner: 13, radius: [0.5, 0.5], base: 32, camera: 'dots', feet: 'strip' },
  'surface-laptop': WEDGE,
}

/** Room the feet take under the base. */
const FEET = 6

/** The same stops from both ends towards the middle. */
const mirrored = (stops: Stop[]): Stop[] => [...stops, ...stops.map(([at, ...rest]): Stop => [1 - at, ...rest]).reverse()]

function drawBase(pen: Pen, color: string, spec: LaptopSpec, y: number) {
  const tone = bodyTone(color)
  const bottom = y + spec.base
  if (spec.body === 'wedge') {
    // A flat edge, and the belly under it, in the shade.
    const lip = spec.feet === 'strip' ? 18.5 : 14.5
    const belly = path`M1 ${y + lip - 1}H999Q985 ${bottom - 4} 900 ${bottom}H100Q15 ${bottom - 4} 1 ${y + lip - 1}Z`
    pen.draw(belly, { fill: pen.linear([0, y + lip], [0, bottom], [[0, shade(tone, -0.62)], [0.18, shade(tone, -0.45)], [0.6, shade(tone, -0.62)], [1, shade(tone, -0.86)]]) })
    pen.draw(belly, { fill: pen.linear([0, 0], [1000, 0], mirrored([[0, '#ffffff', 0.35], [0.03, '#ffffff', 0.1], [0.12, '#ffffff', 0]])) })
    const edge = roundRect({ x: 0, y, width: 1000, height: lip }, [1, 1, 4, 4])
    pen.draw(edge, { fill: pen.linear([0, 0], [1000, 0], mirrored([[0, shade(tone, -0.1)], [0.006, shade(tone, 0.5)], [0.012, shade(tone, -0.35)], [0.03, shade(tone, -0.12)], [0.25, shade(tone, 0.06)], [0.5, shade(tone, 0.22)]])) })
    pen.draw(edge, { fill: pen.linear([0, y], [0, y + lip], [[0, '#ffffff', 0.35], [0.12, '#ffffff', 0.05], [0.7, '#000000', 0], [0.9, '#000000', 0.12], [1, '#000000', 0.5]]) })
    return
  }
  const r = Math.min(spec.base - 3, 29)
  const outline = path`M0 ${y}H1000V${bottom - r}C1000 ${bottom - r * 0.3} ${1000 - r * 0.45} ${bottom} ${1000 - r * 1.25} ${bottom}H${r * 1.25}C${r * 0.45} ${bottom} 0 ${bottom - r * 0.3} 0 ${bottom - r}Z`
  pen.draw(outline, { fill: tone })
  // The ends turn away: a dark line, a bright one and then the plain metal.
  pen.draw(outline, { fill: pen.linear([0, 0], [1000, 0], mirrored([[0, shade(tone, -0.42)], [0.005, shade(tone, -0.3)], [0.011, shade(tone, 0.55)], [0.022, shade(tone, 0.5)], [0.034, shade(tone, -0.12)], [0.06, shade(tone, 0.08)], [0.2, shade(tone, 0.16)], [0.5, shade(tone, 0.1)]])) })
  pen.draw(outline, { fill: pen.linear([0, y], [0, bottom], [[0, '#ffffff', 0.5], [0.06, '#ffffff', 0.18], [0.3, '#ffffff', 0.05], [0.55, '#000000', 0.04], [0.8, '#000000', 0.2], [0.93, '#000000', 0.36], [0.97, '#000000', 0.16], [1, '#000000', 0.5]]) })
  // Scoop to open the lid.
  const [half, deep] = [88, Math.min(13.6, spec.base * 0.42)]
  const scoop = path`M${500 - half} ${y}H${500 + half}C${500 + half} ${y + deep * 0.72} ${500 + half - 6} ${y + deep} ${500 + half - 15} ${y + deep}H${500 - half + 15}C${500 - half + 6} ${y + deep} ${500 - half} ${y + deep * 0.72} ${500 - half} ${y}Z`
  pen.draw(scoop, { fill: pen.linear([0, y], [0, y + deep], [[0, shade(tone, -0.22)], [0.35, shade(tone, 0.2)], [0.85, shade(tone, 0.55)], [1, shade(tone, 0.72)]]) })
  pen.draw(scoop, { fill: pen.linear([500 - half, 0], [500 + half, 0], mirrored([[0, shade(tone, -0.75), 0.95], [0.03, shade(tone, -0.6), 0.75], [0.07, shade(tone, -0.3), 0]])) })
}

function drawFeet(pen: Pen, color: string, spec: LaptopSpec, y: number) {
  if (spec.feet === 'strip') return void pen.draw(roundRect({ x: 120, y: y - 2.4, width: 760, height: 4.6 }, 1.4), { fill: pen.linear([0, y - 2.4], [0, y + 2.2], [[0, '#121314'], [1, '#2c2f31']]) })
  const wedge = spec.body === 'wedge'
  const [from, wide, tall] = wedge ? [59, 37, 4.2] : [55, 62, FEET - 0.6]
  for (const x of [from, 1000 - from - wide]) {
    const foot = path`M${x} ${y - 0.6}H${x + wide}C${x + wide - 1} ${y + tall} ${x + wide - 3} ${y + tall} ${x + wide - 7} ${y + tall}H${x + 7}C${x + 3} ${y + tall} ${x + 1} ${y + tall} ${x} ${y - 0.6}Z`
    const light = spec.feet === 'light'
    pen.draw(foot, { fill: light ? pen.linear([0, y], [0, y + tall], [[0, shade(color, -0.45)], [1, shade(color, 0.15)]]) : pen.linear([0, y], [0, y + tall], [[0, '#0b0c0d'], [0.45, '#3c4043'], [0.7, '#202325'], [1, '#0c0d0e']]) })
  }
}

function drawCamera(pen: Pen, camera: LaptopSpec['camera'], screen: Box, top: number) {
  const dot = (x: number, y: number, r: number, light = 0.55) => pen.draw(circle(x, y, r), { fill: pen.radial([x, y], r, [[0, '#2b3350', light], [0.45, '#14161f', 1], [1, '#0a0a0c', 1]]) })
  if (camera === 'notch') {
    const [w, h, r] = [98, 17.6, 5.5]
    const [l, t] = [500 - w / 2, screen.y - 1]
    pen.draw(path`M${l - 3} ${t}H${l + w + 3}V${screen.y}Q${l + w} ${screen.y} ${l + w} ${screen.y + 3}V${screen.y + h - r}Q${l + w} ${screen.y + h} ${l + w - r} ${screen.y + h}H${l + r}Q${l} ${screen.y + h} ${l} ${screen.y + h - r}V${screen.y + 3}Q${l} ${screen.y} ${l - 3} ${screen.y}Z`, { fill: '#010101' })
    dot(500, screen.y + 4.4, 2.9, 0.9)
  } else if (camera === 'island') {
    const box: Box = { x: 500 - 16.2, y: screen.y + 4.8, width: 32.4, height: 18 }
    pen.draw(roundRect(box, 9), { fill: '#010101' })
    dot(500 + 8, box.y + 9, 2.6, 0.9)
  } else if (camera === 'dot') {
    dot(500, screen.y - top * 0.5, 2.5, 0.8)
  } else {
    for (const x of [448, 474, 526, 552]) dot(x, screen.y - top * 0.42, 3.4, 0.25)
    dot(500, screen.y - top * 0.42, 3.8, 0.8)
  }
}

export function laptopBody(id: string, aspect: number): Body | null {
  const spec = LAPTOPS[id]
  if (!spec) return null
  const x = (1000 - spec.lid) / 2
  const screen: Box = { x: x + spec.side, y: spec.top, width: spec.lid - 2 * spec.side, height: (spec.lid - 2 * spec.side) / aspect }
  const baseTop = screen.y + screen.height + spec.below
  const bottom = baseTop + spec.base
  const [a, b] = spec.radius
  const inScreen = spec.camera === 'notch' || spec.camera === 'island'
  const camera = (pen: Pen) => drawCamera(pen, spec.camera, screen, spec.top)
  return {
    height: bottom + FEET,
    screen,
    radius: spec.radius,
    hole: a === b ? smoothRect(screen, a) : roundRect(screen, [a, a, b, b]),
    margin: 4,
    front: inScreen ? camera : undefined,
    draw(pen, { color }) {
      // The lid stands behind the base, so its lower corners are only hinted.
      const lid = roundRect({ x, y: 0, width: spec.lid, height: baseTop + 1 }, [spec.corner, spec.corner, 7, 7])
      const tone = bodyTone(color)
      pen.draw(lid, { fill: '#020202' })
      for (const [width, light, opacity] of [[2 * spec.rim, -0.62, 1], [1.5 * spec.rim, -0.3, 1], [0.9 * spec.rim, 0.12, 1], [0.35 * spec.rim, -0.4, 1]]) pen.draw(lid, { stroke: shade(tone, light), width, opacity, clip: lid })
      for (const [width, opacity] of [[2 * spec.rim + 7, 0.04], [2 * spec.rim + 3, 0.07]]) pen.draw(lid, { stroke: '#ffffff', width, opacity, clip: lid })
      if (spec.hinge) {
        const box: Box = { x: x + spec.rim, y: baseTop - spec.hinge, width: spec.lid - 2 * spec.rim, height: spec.hinge }
        pen.draw(roundRect(box, [0, 0, 8, 8]), { fill: pen.linear([0, box.y], [0, baseTop], [[0, '#26272a'], [0.08, '#1c1d1f'], [0.7, '#131415'], [1, '#060606']]) })
      }
      pen.draw(roundRect({ x: x + 1, y: baseTop - 3, width: spec.lid - 2, height: 3 }, 0), { fill: pen.linear([0, baseTop - 3], [0, baseTop], [[0, '#000000', 0], [1, '#000000', 0.8]]) })
      drawFeet(pen, color, spec, bottom)
      drawBase(pen, color, spec, baseTop)
      if (!inScreen) camera(pen)
    },
  }
}

// ─── Desktop screens ────────────────────────────────────────────────────────

type DesktopSpec = {
  bezel: number
  corner: number
  /** Coloured strip below the glass. */
  chin: number
  glass: 'white' | 'black'
  camera: boolean
  /** Width of the stand and how far down it goes. */
  stand: [number, number]
}

const DESKTOPS: Record<string, DesktopSpec> = {
  'imac-24': { bezel: 23.8, corner: 14, chin: 101, glass: 'white', camera: true, stand: [238, 158] },
  'pro-display-xdr': { bezel: 12.2, corner: 7, chin: 0, glass: 'black', camera: false, stand: [249, 169] },
  'studio-display': { bezel: 21, corner: 7.5, chin: 0, glass: 'black', camera: true, stand: [244, 187] },
  'imac-pro': { bezel: 24, corner: 12, chin: 104, glass: 'black', camera: true, stand: [236, 160] },
}

/** A sheet of aluminium that bends at the bottom into a foot. */
function drawStand(pen: Pen, color: string, [width, height]: [number, number], y: number) {
  const tone = shade(color, -0.06)
  const x = 500 - width / 2
  const bend = y + height - 21
  const sheet: Box = { x, y, width, height: height - 11 }
  const outline = roundRect(sheet, 0)
  pen.draw(outline, { fill: pen.linear([0, y], [0, bend + 10], [[0, shade(tone, -0.24)], [0.1, shade(tone, -0.13)], [0.32, shade(tone, 0.06)], [0.55, shade(tone, 0.16)], [0.8, shade(tone, 0.02)], [0.93, shade(tone, -0.08)], [0.97, shade(tone, 0.42)], [1, shade(tone, 0.5)]]) })
  // The light gathers in the middle and leaves the sides darker.
  pen.draw(outline, { fill: pen.linear([x, 0], [x + width, 0], mirrored([[0, '#000000', 0.16], [0.03, '#ffffff', 0.12], [0.1, '#000000', 0.03], [0.22, '#ffffff', 0.03], [0.36, '#ffffff', 0.08], [0.5, '#ffffff', 0.09]])) })
  pen.draw(circle(500, bend + 4, width * 0.42, 30), { fill: '#000000', opacity: 0.1, blur: 9, clip: roundRect({ ...sheet, height: height - 26 }, 0) })
  pen.draw(roundRect({ x, y, width, height: 9 }, 0), { fill: pen.linear([0, y], [0, y + 9], [[0, '#000000', 0.34], [1, '#000000', 0]]) })
  const foot: Box = { x: x + 0.5, y: y + height - 13, width: width - 1, height: 12 }
  pen.draw(roundRect(foot, [0, 0, 2, 2]), { fill: pen.linear([x, 0], [x + width, 0], mirrored([[0, shade(tone, -0.3)], [0.015, shade(tone, 0.6)], [0.035, shade(tone, -0.25)], [0.07, shade(tone, 0.3)], [0.5, shade(tone, 0.36)]])) })
  pen.draw(roundRect({ ...foot, height: 3 }, 0), { fill: shade(tone, -0.52) })
  for (const at of [x + 4, x + width - 38]) pen.draw(roundRect({ x: at, y: y + height - 1.6, width: 34, height: 1.8 }, 0.8), { fill: shade(tone, -0.7) })
}

export function desktopBody(id: string, aspect: number): Body | null {
  const spec = DESKTOPS[id]
  if (!spec) return null
  const screen: Box = { x: spec.bezel, y: spec.bezel, width: 1000 - 2 * spec.bezel, height: (1000 - 2 * spec.bezel) / aspect }
  const glass = screen.height + 2 * spec.bezel
  const panel = glass + spec.chin
  const height = panel + spec.stand[1]
  const hole = roundRect(screen, 0.5)
  return {
    height,
    screen,
    radius: [0, 0],
    hole,
    margin: 4,
    draw(pen, { color }) {
      const tone = shade(color, -0.04)
      drawStand(pen, color, spec.stand, panel - 1)
      const box: Box = { x: 0, y: 0, width: 1000, height: panel }
      const outline = smoothRect(box, spec.corner)
      const white = spec.glass === 'white'
      pen.draw(outline, { fill: white ? pen.linear([0, 0], [0, glass], [[0, '#f3f3f4'], [0.5, '#eeeeef'], [1, '#f1f1f2']]) : pen.linear([0, 0], [0, glass], [[0, '#141414'], [0.3, '#0b0b0b'], [1, '#040404']]) })
      if (spec.chin) {
        const chin = roundRect({ x: 0, y: glass, width: 1000, height: spec.chin }, 0)
        pen.draw(chin, { clip: outline, fill: pen.linear([0, glass], [1000, panel], [[0, shade(tone, 0.02)], [0.3, shade(tone, 0.12)], [0.62, shade(tone, 0.02)], [1, shade(tone, 0.08)]]) })
        pen.draw(chin, { clip: outline, fill: pen.linear([0, glass], [0, panel], [[0, '#000000', 0.12], [0.03, '#000000', 0.02], [0.75, '#ffffff', 0.04], [1, '#ffffff', 0.16]]) })
      }
      // Edge of the case: a line of light inside a darker one.
      for (const [width, opacity] of [[7, white ? 0.05 : 0.03], [3.4, white ? 0.08 : 0.05]]) pen.draw(outline, { stroke: white ? '#5a6470' : '#ffffff', width, opacity, clip: outline })
      pen.draw(outline, { stroke: white ? shade(tone, -0.12) : '#1d1e20', width: 1.6, opacity: 0.8, clip: outline })
      pen.draw(hole, { stroke: white ? '#4d4f54' : '#1b1b1c', width: 1.3 })
      if (spec.camera) {
        const [y, r] = [spec.bezel * 0.45, white ? 5.6 : 3]
        pen.draw(circle(500, y, r), { fill: pen.radial([500, y], r, [[0, '#24283c'], [0.4, '#0e0f14'], [0.8, '#111113'], [1, '#050506']]) })
      }
    },
  }
}
