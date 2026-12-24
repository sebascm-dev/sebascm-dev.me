// Phones seen from the front. Everything is measured in millimetres, taken
// from the real devices, and scaled to a drawing 1000 units wide.

import type { Body } from './types'
import { bevel, circle, inset, lens, path, roundRect, shade, smoothRect, smoothRects, type Box, type Pen, type Profile } from './pen'

/** Blasted aluminium: one soft band of light. */
const SATIN: Profile = [[0, -0.62], [0.1, -0.34], [0.26, 0.06], [0.46, 0.34], [0.6, 0.58], [0.72, 0.26], [0.86, -0.18], [1, -0.66]]
/** Polished steel: hard bands, like a mirror. */
const POLISHED: Profile = [[0, -0.5], [0.08, 0.1], [0.2, 0.75], [0.32, 0.2], [0.46, -0.45], [0.6, -0.2], [0.72, 0.62], [0.86, 0.1], [1, -0.7]]
/** Brushed titanium: flatter, with a thin shine near the glass. */
const BRUSHED: Profile = [[0, -0.55], [0.12, -0.2], [0.35, 0.08], [0.62, 0.2], [0.78, 0.42], [0.9, -0.08], [1, -0.62]]
/** Flat sides that end in a sharp edge. */
const FLAT: Profile = [[0, -0.78], [0.07, -0.6], [0.14, 0.12], [0.5, 0.3], [0.82, 0.1], [0.9, -0.45], [1, -0.8]]
/** Two thin lines of metal with a dark gap between them. */
const DOUBLE: Profile = [[0, -0.4], [0.15, 0.1], [0.36, 0.25], [0.5, -0.42], [0.62, 0.1], [0.8, 0.6], [1, 0]]

type Key = [side: 'left' | 'right', from: number, to: number]
type Front = 'island' | 'pill' | 'notch' | 'punch'

type PhoneSpec = {
  width: number
  /** Metal seen around the glass. */
  rim: number
  /** From the outer side to the screen. */
  bezel: number
  /** Corner of the screen. */
  radius: number
  metal: Profile
  front: Front
  keys: Key[]
  /** Plastic lines that let the antennas through: distances from the top and the bottom, on both sides. */
  lines?: number[]
  /** The same on the top side, from the left. */
  topLines?: number[]
  /** Flat keys with a cap at both ends. */
  capped?: boolean
  /** Centre of the camera, from the top of the screen, and its radius. */
  camera?: [y: number, radius: number]
  /** Width of the earpiece. */
  earpiece?: number
}

const ACTION: Key = ['left', 30.9, 37.8]
const SWITCH: Key = ['left', 28.4, 33.6]
const IPHONE_KEYS: Key[] = [['left', 42.8, 54.1], ['left', 57, 68.3], ['right', 46.7, 64.4]]
const PRO_KEYS = [ACTION, ...IPHONE_KEYS]
const OLD_KEYS = [SWITCH, ...IPHONE_KEYS]
const LINES = [16.1]

const iphone = (width: number, bezel: number, radius: number, metal: Profile, extra: Partial<PhoneSpec> = {}): PhoneSpec => ({ width, rim: 1.12, bezel, radius, metal, front: 'island', keys: PRO_KEYS, lines: LINES, earpiece: 24, ...extra })

const SPECS: Record<string, PhoneSpec> = {
  'iphone-18-pro': iphone(71.9, 2.65, 10.3, SATIN, { front: 'pill' }),
  'iphone-18-pro-max': iphone(78, 2.72, 10.3, SATIN, { front: 'pill', earpiece: 26 }),
  'iphone-17': iphone(71.5, 2.45, 10.3, SATIN),
  'iphone-17-air': iphone(74.7, 2.55, 10.3, POLISHED, { rim: 0.95 }),
  'iphone-17-pro': iphone(71.9, 2.65, 10.3, SATIN),
  'iphone-17-pro-max': iphone(78, 2.72, 10.3, SATIN, { earpiece: 26 }),
  'iphone-16': iphone(71.6, 3.25, 9.1, SATIN),
  'iphone-16-plus': iphone(77.8, 3.27, 9.1, SATIN),
  'iphone-16-pro': iphone(71.5, 2.45, 10.3, BRUSHED),
  'iphone-16-pro-max': iphone(77.6, 2.52, 10.3, BRUSHED),
  'iphone-15': iphone(71.6, 3.25, 9.1, SATIN, { keys: OLD_KEYS }),
  'iphone-15-plus': iphone(77.8, 3.27, 9.1, SATIN, { keys: OLD_KEYS }),
  'iphone-15-pro': iphone(70.6, 2.75, 9.1, BRUSHED),
  'iphone-15-pro-max': iphone(76.7, 2.73, 9.1, BRUSHED),
  'iphone-14': iphone(71.5, 3.45, 7.85, SATIN, { rim: 1.3, front: 'notch', keys: OLD_KEYS }),
  'iphone-14-plus': iphone(78.1, 3.62, 7.85, SATIN, { rim: 1.3, front: 'notch', keys: OLD_KEYS }),
  'iphone-14-pro': iphone(71.5, 3.2, 9.1, POLISHED, { rim: 1.5, keys: OLD_KEYS }),
  'iphone-14-pro-max': iphone(77.6, 3.2, 9.1, POLISHED, { rim: 1.5, keys: OLD_KEYS }),

  'galaxy-s26-ultra': { width: 78, rim: 1.1, bezel: 2.4, radius: 6, metal: SATIN, front: 'punch', capped: true, camera: [4, 1.98], keys: [['right', 30.9, 51], ['right', 60.4, 70.4]], lines: [14.9], topLines: [26.9], earpiece: 29.4 },
  'pixel-11-pro': { width: 72, rim: 1.26, bezel: 3.02, radius: 9.6, metal: FLAT, front: 'punch', capped: true, camera: [5.3, 2.35], keys: [['right', 42.6, 54.9], ['right', 61.7, 86]], lines: [25.8], topLines: [44.4], earpiece: 29.6 },
  'nothing-4a-pro': { width: 77, rim: 0.76, bezel: 2.56, radius: 10, metal: DOUBLE, front: 'punch', capped: true, camera: [4.6, 2], keys: [['left', 46.1, 55.7], ['right', 46, 55.9], ['right', 57.8, 67.8]], lines: [25.6, 42.5], topLines: [17.3, 59.8], earpiece: 21.5 },
  'nothing-phone': { width: 76, rim: 1.05, bezel: 2.95, radius: 9.4, metal: SATIN, front: 'punch', capped: true, camera: [4.4, 1.9], keys: [['left', 40, 50], ['left', 52.5, 62.5], ['right', 46, 60]], lines: [14], topLines: [19, 57], earpiece: 20 },
  'pixel-7-pro': { width: 76.6, rim: 0.95, bezel: 2.35, radius: 7.4, metal: POLISHED, front: 'punch', capped: true, camera: [5, 1.9], keys: [['right', 46, 56], ['right', 63, 85]], lines: [12], earpiece: 22 },
}

/** Room for the keys at both sides of the body. */
const MARGIN = 12
const KEY = 6.5

function drawKey(pen: Pen, color: string, side: 'left' | 'right', from: number, to: number, capped: boolean) {
  // Drawn as if it were on the left side, from its outer edge to the body.
  const at = (x: number) => (side === 'left' ? x : 1000 - x)
  const box: Box = { x: side === 'left' ? -KEY : 1000 - 6, y: from, width: KEY + 6, height: to - from }
  const outline = roundRect(box, capped ? 1.2 : side === 'left' ? [2.8, 0, 0, 2.8] : [0, 2.8, 2.8, 0])
  pen.draw(outline, { fill: pen.linear([at(-KEY), 0], [at(1), 0], [[0, shade(color, -0.62)], [0.14, shade(color, -0.2)], [0.34, shade(color, 0.42)], [0.62, shade(color, 0.04)], [1, shade(color, -0.55)]]) })
  // Light on the upper end, shade and a glint on the lower one.
  const end = capped ? 5 : 9
  pen.draw(outline, { fill: pen.linear([0, from], [0, to], [[0, shade(color, 0.8), 0.85], [end / (to - from), shade(color, 0.6), 0], [1 - (end * 1.5) / (to - from), '#000000', 0], [1 - 3 / (to - from), '#000000', 0.55], [1, shade(color, 0.3), 0.5]]) })
  if (capped) for (const y of [from + 9, to - 9]) pen.draw(path`M${at(-KEY)} ${y}H${at(0)}`, { stroke: shade(color, -0.75), width: 1.2, opacity: 0.8 })
  pen.draw(outline, { stroke: shade(color, -0.75), width: 1, opacity: 0.6 })
}

/** Glass that covers the front: black, and lighter where it bends towards the metal. */
export function drawGlass(pen: Pen, body: string, edge = body, soft = 9) {
  pen.draw(body, { fill: '#020202' })
  for (const [reach, opacity] of [[1, 0.03], [0.75, 0.035], [0.52, 0.045], [0.32, 0.06], [0.16, 0.09]]) pen.draw(edge, { stroke: '#ffffff', width: 2 * soft * reach, opacity, clip: edge })
  pen.draw(edge, { stroke: '#000000', width: 2.6 })
}

function drawFront(pen: Pen, spec: PhoneSpec, k: number, screen: Box) {
  const middle = screen.x + screen.width / 2
  if (spec.front === 'punch') {
    const [y, r] = spec.camera ?? [5, 2]
    pen.draw(circle(middle, screen.y + y * k, r * k), { fill: '#000000' })
    return lens(pen, middle, screen.y + y * k, r * k * 0.62)
  }
  if (spec.front === 'notch') {
    // It hangs from the bezel, with a corner that turns outwards at each side.
    const [w, h, r, turn] = [26.4 * k, 5.35 * k, 3.4 * k, 1 * k]
    const [left, right, top, bottom] = [middle - w / 2, middle + w / 2, screen.y - 1, screen.y + h]
    pen.draw(path`M${left - turn} ${top}H${right + turn}V${screen.y}Q${right} ${screen.y} ${right} ${screen.y + turn}V${bottom - r}Q${right} ${bottom} ${right - r} ${bottom}H${left + r}Q${left} ${bottom} ${left} ${bottom - r}V${screen.y + turn}Q${left} ${screen.y} ${left - turn} ${screen.y}Z`, { fill: '#020202' })
    return lens(pen, middle - w * 0.27, screen.y + h * 0.44, 1.05 * k)
  }
  const [w, h, y] = spec.front === 'pill' ? [15.6, 6, 2.35] : [20.7, 6.1, spec.radius > 10 ? 2.3 : 1.85]
  const pill: Box = { x: middle - (w * k) / 2, y: screen.y + y * k, width: w * k, height: h * k }
  pen.draw(roundRect(pill, pill.height / 2), { fill: '#000000' })
  lens(pen, pill.x + pill.width - pill.height * 0.5, pill.y + pill.height / 2, 1.02 * k)
}

export function phoneBody(id: string, aspect: number): Body | null {
  const spec = SPECS[id]
  if (!spec) return null
  const k = 1000 / spec.width
  const [rim, bezel, radius] = [spec.rim * k, spec.bezel * k, spec.radius * k]
  const screen: Box = { x: bezel, y: bezel, width: 1000 - 2 * bezel, height: (1000 - 2 * bezel) / aspect }
  const height = screen.height + 2 * bezel
  const box: Box = { x: 0, y: 0, width: 1000, height }
  const corner = radius + bezel

  return {
    height,
    screen,
    radius: [radius, radius],
    hole: smoothRect(screen, radius),
    corner: corner * 0.94,
    margin: MARGIN,
    front: (pen) => drawFront(pen, spec, k, screen),
    draw(pen, { color }) {
      for (const [side, from, to] of spec.keys) drawKey(pen, color, side, from * k, to * k, Boolean(spec.capped))
      const body = smoothRect(box, corner)
      bevel(pen, { shape: smoothRects(box, corner), depth: rim + 1, color, profile: spec.metal, span: [0, height], corner: corner * 1.1 })

      // Lines of the antennas, only on the metal.
      const line = 1.5 * k
      const lineLook = { fill: shade(color, -0.35), opacity: 0.55, clip: body }
      for (const y of (spec.lines ?? []).flatMap((at) => [at * k, height - at * k])) for (const x of [0, 1000 - rim]) pen.draw(roundRect({ x, y: y - line / 2, width: rim, height: line }, 0), lineLook)
      for (const x of (spec.topLines ?? []).map((at) => at * k)) pen.draw(roundRect({ x: x - line / 2, y: 0, width: line, height: rim }, 0), lineLook)

      // The edge of the glass dips at the top to make room for the earpiece.
      const front = inset(box, rim)
      const [half, dip, ease] = [((spec.earpiece ?? 22) * k) / 2, 0.42 * k, 0.9 * k]
      const [l, r] = [500 - half, 500 + half]
      const edge = smoothRect(front, corner - rim, path`L${l - ease} ${rim}C${l} ${rim} ${l - ease * 0.4} ${rim + dip} ${l + ease * 0.4} ${rim + dip}H${r - ease * 0.4}C${r + ease * 0.4} ${rim + dip} ${r} ${rim} ${r + ease} ${rim}`)
      drawGlass(pen, smoothRect(front, corner - rim), edge, 0.68 * k)
    },
  }
}
