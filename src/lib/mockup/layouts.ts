// Where the devices of a slide go. A lone device has a list of placements made
// for its kind. Several are packed side by side by their own proportions, and
// the whole group is then fitted to the canvas: the same composition holds for
// any screen and any canvas.

import type { DeviceKind } from './catalog'
import type { TextPosition } from './text'

/** Share of the canvas a mockup may fill at zoom 100, in %. */
export const SAFE_BOX = { width: 82, height: 76 } as const

export type DeviceCount = 1 | 2 | 3 | 4

/** Devices that are framed alike, and so share their placements. */
export type Family = 'capture' | 'resting' | 'window' | 'phone' | 'tablet' | 'wide' | 'laptop' | 'desktop' | 'watch'

/** Devices that can be laid on their side. */
export const canTurn = (kind: DeviceKind): kind is 'phone' | 'tablet' => kind === 'phone' || kind === 'tablet'

export function familyOf(kind: DeviceKind, landscape = false): Family {
  if (kind === 'screenshot') return 'capture'
  if (kind === 'browser') return 'window'
  if (kind === 'fold') return 'phone'
  return landscape && canTurn(kind) ? 'wide' : kind
}

/** Degrees around each axis. */
type Turn = [x: number, y: number, z: number]
const UPRIGHT: Turn = [0, 0, 0]
const roll = (z: number): Turn => [0, 0, z]

// ─── One device ─────────────────────────────────────────────────────────────

/** Where the mockup is, how large and at what angle. */
export type Placement = {
  zoom: number
  /** Distance from the middle of the canvas, in % of it. */
  offsetX: number
  offsetY: number
  rotateX: number
  rotateY: number
  rotateZ: number
}

export type Layout = Placement & { id: string; label: string }

const layout = (id: string, label: string, zoom: number, [offsetX, offsetY]: [number, number] = [0, 0], [rotateX, rotateY, rotateZ]: Turn = UPRIGHT): Layout => ({
  id,
  label,
  zoom,
  offsetX,
  offsetY,
  rotateX,
  rotateY,
  rotateZ,
})

const centred = (zoom = 100) => layout('center', 'Centrado', zoom)
const rotated = (zoom: number) => layout('rotated', 'Girado', zoom, [0, 0], roll(-8))
const TILTED = [
  layout('tilt-right', 'Inclinado a la derecha', 87, [0, 0], [10, -20, 8]),
  layout('tilt-left', 'Inclinado a la izquierda', 87, [0, 0], [10, 20, -8]),
]
const ISOMETRIC = layout('isometric', 'Isométrico', 71, [0, 0], [45, 0, -45])
const FLOATING = layout('floating', 'Flotando', 79, [0, 0], [38, -6, 25])

/** Placements of a plain screenshot, the ones that suit almost anything. */
export const LAYOUTS: Layout[] = [
  centred(),
  rotated(83),
  ...TILTED,
  layout('lean', 'Tumbado', 87, [0, 0], [40, 0, 0]),
  ISOMETRIC,
  FLOATING,
  layout('bleed-bottom', 'Asomando por abajo', 112, [0, 24]),
  layout('bleed-right', 'Asomando por la derecha', 118, [24, 8], [0, -10, 0]),
  layout('close-up', 'Detalle', 170, [16, 14], [22, -18, 10]),
]

const LAYOUTS_BY_FAMILY: Record<Family, Layout[]> = {
  capture: LAYOUTS,
  resting: [centred(), layout('lean', 'Tumbado', 95, [0, 0], [35, 0, 0]), layout('tilt-left', 'Inclinado a la izquierda', 76, [2, -1], [11, 20, -7])],
  window: [
    centred(),
    layout('tilt-right', 'Inclinado a la derecha', 90, [-1.5, -1], [11, -20, 3]),
    layout('tilt-left', 'Inclinado a la izquierda', 90, [1.5, -1], [11, 20, -3]),
    layout('lean', 'Tumbado', 89, [0, -3.3], [34, 0, 0]),
    layout('corner', 'Esquina', 160, [24, 22.8]),
    layout('isometric', 'Isométrico', 130, [20, 11], [40, 0, 40]),
    layout('desk', 'En diagonal', 160, [40.8, 11.7], [35, 11, -39]),
    layout('close-up', 'Detalle', 155, [22.3, 13.4], [24, 20, -15]),
    layout('floor', 'Casi plano', 80, [0, -2.7], [50, -5, 3]),
  ],
  phone: [
    centred(),
    rotated(94),
    layout('lower-half', 'Mitad inferior', 180, [0, -30.4]),
    layout('lower-close', 'Parte inferior, de cerca', 250, [0, -57]),
    layout('upper-half', 'Mitad superior', 180, [0, 30.4]),
    layout('upper-close', 'Parte superior, de cerca', 250, [0, 57]),
    ...TILTED,
    ISOMETRIC,
    FLOATING,
  ],
  tablet: [centred(90), rotated(86), layout('upper-half', 'Mitad superior', 180, [0, 30.4]), ...TILTED, ISOMETRIC, FLOATING],
  wide: [centred(90), layout('left', 'A la izquierda', 100, [-20, 0]), layout('right', 'A la derecha', 100, [20, 0]), ...TILTED, ISOMETRIC, FLOATING],
  laptop: [
    centred(),
    layout('left', 'A la izquierda', 120, [-20, 0]),
    layout('right', 'A la derecha', 120, [20, 0]),
    layout('low-right', 'Abajo a la derecha', 150, [20, 11.5]),
    layout('low', 'Asomando por abajo', 150, [0, 11.5]),
    layout('low-left', 'Abajo a la izquierda', 150, [-20, 11.5]),
    layout('high-right', 'Arriba a la derecha', 150, [30, -11.5]),
    layout('high-left', 'Arriba a la izquierda', 150, [-30, -11.5]),
  ],
  desktop: [
    centred(),
    layout('left', 'A la izquierda', 130, [-25, -11.4]),
    layout('right', 'A la derecha', 130, [25, -11.4]),
    layout('low-right', 'Abajo a la derecha', 150, [25, 19]),
    layout('low', 'Asomando por abajo', 150, [0, 19]),
    layout('low-left', 'Abajo a la izquierda', 150, [-25, 19]),
    layout('high-right', 'Arriba a la derecha', 150, [25, -19]),
    layout('high-left', 'Arriba a la izquierda', 150, [-25, -19]),
  ],
  watch: [centred(50), layout('large', 'Grande', 100), layout('lower-half', 'Mitad inferior', 186, [0, -33]), layout('upper-half', 'Mitad superior', 186, [0, 33]), rotated(94)],
}

/** Placements offered to a lone device; the first is the one it starts with. */
export const layoutsFor = (family: Family): Layout[] => LAYOUTS_BY_FAMILY[family]

/** The placement of a layout, or of a whole slide, and nothing else. */
export function placementOf({ zoom, offsetX, offsetY, rotateX, rotateY, rotateZ }: Placement): Placement {
  return { zoom, offsetX, offsetY, rotateX, rotateY, rotateZ }
}

export const samePlacement = (a: Placement, b: Placement): boolean => (Object.keys(placementOf(a)) as (keyof Placement)[]).every((key) => a[key] === b[key])

/** A placement as the state keeps it: a hundredth is a tenth of a pixel of the canvas on screen. */
export const roundPlacement = <T extends Partial<Placement>>(placement: T): T => Object.fromEntries(Object.entries(placement).map(([key, value]) => [key, round(value)])) as T

/** A placement, and the one that its layout, look or template gave it. */
export type Placed = Placement & { home: Placement }

export type Offset = Pick<Placement, 'offsetX' | 'offsetY'>

/** Rounding that does not count as a move, in % of the canvas. */
const SLACK = 0.02

/**
 * Where a place falls with the camera closer, or further away. Zooming works
 * like a camera: whatever is in the middle of the canvas stays there.
 */
export const placeAt = (place: Placement, zoom: number): Offset => ({ offsetX: (place.offsetX * zoom) / place.zoom, offsetY: (place.offsetY * zoom) / place.zoom })

/** How far a mockup is from its place, in % of the canvas. */
export function strayOf({ home, zoom, offsetX, offsetY }: Placed): Offset {
  const place = placeAt(home, zoom)
  const stray = (value: number) => (Math.abs(value) < SLACK ? 0 : value)
  return { offsetX: stray(offsetX - place.offsetX), offsetY: stray(offsetY - place.offsetY) }
}

/** Whether the mockup has left its place. Coming closer to it, or turning it, is not leaving. */
export function isMoved(at: Placed): boolean {
  const { offsetX, offsetY } = strayOf(at)
  return offsetX !== 0 || offsetY !== 0
}

/** Offset from which a layout runs off that side of the canvas, in %. */
const OVER_THE_EDGE = 5

/** Sides of the canvas that a layout runs off: there is no room for a text there. */
export function takenSides({ offsetX, offsetY }: Placement): TextPosition[] {
  const sides: TextPosition[] = []
  if (Math.abs(offsetX) > OVER_THE_EDGE) sides.push(offsetX < 0 ? 'left' : 'right')
  if (Math.abs(offsetY) > OVER_THE_EDGE) sides.push(offsetY < 0 ? 'top' : 'bottom')
  return sides
}

// ─── Several devices ────────────────────────────────────────────────────────

/** How a device of a row departs from its usual size, upright, on the middle line. */
type Seat = {
  scale?: number
  /** Below (+) or above (-) the middle line, in heights of the tallest device. */
  y?: number
  turn?: Turn
  /** Stacking order; the last device goes in front by default. */
  z?: number
}

/** Fixed place of a page that stands on the edge of the canvas, in % of it. */
type Spot = { x: number; y: number; width: number; turn?: Turn }

export type Arrangement = { id: string; label: string } & (
  | {
      type: 'row'
      count: Exclude<DeviceCount, 1>
      /** Space between neighbours, in mean widths of the two; below zero they overlap. */
      gaps: number[]
      seats: Seat[]
    }
  /** Devices of several kinds, next to each other at the size they really have. */
  | { type: 'mix'; place: 'stacked' | 'mirrored' | 'apart' | 'level' }
  | { type: 'resting'; count: 2; spots: Spot[] }
)

const row = (id: string, label: string, gap: number | number[], ...seats: Seat[]): Arrangement => ({
  id,
  label,
  type: 'row',
  count: seats.length as Exclude<DeviceCount, 1>,
  gaps: typeof gap === 'number' ? seats.slice(1).map(() => gap) : gap,
  seats,
})

const TILT_BACK: Turn = [15, 20, -20]
const ISOMETRIC_TURN: Turn = [40, 0, -30]

/** Rows in perspective: they suit any flat device. */
const DEEP_ROWS = [
  row('duo-diagonal', 'Diagonal', -0.61, { y: 0.35, turn: TILT_BACK }, { y: -0.35, turn: TILT_BACK }),
  row('duo-stagger', 'Escalonados en ángulo', -0.32, { y: -0.27, turn: [0, 30, 0] }, { y: 0.27, turn: [0, 30, 0] }),
  row('duo-facing', 'Abiertos en ángulo', -0.02, { y: 0.27, turn: [0, -30, 0] }, { y: -0.27, turn: [0, 30, 0] }),
  row('trio-isometric', 'Isométrico', -0.27, { y: 0.36, turn: ISOMETRIC_TURN }, { turn: ISOMETRIC_TURN }, { y: -0.36, turn: ISOMETRIC_TURN }),
]

/** Rows for whatever has none of its own. */
const ROWS = [
  row('duo-row', 'Lado a lado', 0.2, {}, {}),
  row('duo-tilt', 'Enfrentados', 0.2, { y: -0.1, turn: roll(-5) }, { y: 0.1, turn: roll(2) }),
  row('duo-overlap', 'Solapados', -0.22, { y: -0.15, turn: roll(-5) }, { y: 0.15, turn: roll(5) }),
  row('trio-row', 'En fila', 0.07, {}, {}, {}),
  row('trio-focus', 'Protagonista', -0.15, { scale: 0.74, y: 0.13, turn: [0, 18, 0], z: 0 }, { z: 2 }, { scale: 0.74, y: 0.13, turn: [0, -18, 0], z: 1 }),
  row('trio-fan', 'Abanico', -0.23, { scale: 0.9, y: 0.12, turn: roll(-10), z: 0 }, { y: -0.06, z: 2 }, { scale: 0.9, y: 0.12, turn: roll(10), z: 1 }),
  row('trio-stair', 'Escalera', -0.3, { y: -0.41 }, {}, { y: 0.41 }),
  row('trio-cascade', 'Cascada', -0.54, { y: -0.3, turn: roll(-6) }, { turn: roll(-6) }, { y: 0.3, turn: roll(-6) }),
  row('quad-row', 'En fila', 0.1, {}, {}, {}, {}),
  row('quad-steps', 'Escalonados', 0.1, { y: -0.12 }, { y: 0.12 }, { y: -0.12 }, { y: 0.12 }),
  ...DEEP_ROWS,
]

const PHONE_ROWS = [
  row('phone-pair', 'Lado a lado', 0.6, {}, {}),
  row('phone-steps', 'Escalonados', 0.6, { y: -0.135 }, { y: 0.135 }),
  row('phone-close', 'Juntos y escalonados', -0.05, { y: -0.1 }, { y: 0.1 }),
  row('phone-open', 'En V', 0.27, { turn: roll(-10) }, { turn: roll(10) }),
  row('phone-open-steps', 'En V, escalonados', 0.09, { y: -0.15, turn: roll(-10) }, { y: 0.15, turn: roll(10) }),
  row('phone-behind', 'Uno detrás del otro', 0.1, { scale: 0.75, y: -0.07, turn: roll(-10) }, { turn: roll(7) }),
  row('phone-lean', 'Inclinados a la par', 0.08, { y: -0.13, turn: roll(-16) }, { y: 0.13, turn: roll(-16) }),
  row('phone-trio', 'En fila', 0.5, {}, {}, {}),
  row('phone-trio-steps', 'Escalera', 0.5, { y: 0.12 }, {}, { y: -0.12 }),
  row('phone-fan', 'Abanico', -0.04, { scale: 0.9, y: 0.03, turn: roll(-8), z: 0 }, { z: 2 }, { scale: 0.9, y: 0.03, turn: roll(8), z: 1 }),
  row('phone-growing', 'De menor a mayor', -0.02, { scale: 0.84, y: 0.05, turn: roll(-12) }, { scale: 0.92, turn: roll(-4) }, { turn: roll(4) }),
  row('phone-rising', 'Hacia arriba', -0.1, { y: 0.18, turn: roll(4) }, { turn: roll(-4) }, { y: -0.22, turn: roll(-12) }),
  row('phone-approach', 'Acercándose', [-0.19, -0.08], { scale: 0.66, y: -0.12, turn: roll(-10) }, { scale: 0.9, y: -0.15, turn: roll(6) }, { y: 0.1, turn: roll(-6) }),
  row('phone-quad', 'En fila', 0.25, {}, {}, {}, {}),
  row('phone-quad-steps', 'Escalonados', 0.25, { y: -0.08 }, { y: 0.08 }, { y: -0.08 }, { y: 0.08 }),
]

const TABLET_ROWS = [
  row('tablet-pair', 'Lado a lado', 0.3, {}, {}),
  row('tablet-steps', 'Escalonadas', 0.31, { y: 0.145 }, { y: -0.145 }),
  row('tablet-close', 'Juntas y escalonadas', -0.14, { y: 0.145 }, { y: -0.145 }),
  row('tablet-lean', 'Inclinadas a la par', -0.02, { y: -0.05, turn: roll(-12) }, { y: 0.05, turn: roll(-12) }),
  row('tablet-open', 'En V', 0.16, { turn: roll(-10) }, { turn: roll(10) }),
  row('tablet-trio', 'En fila', 0.2, {}, {}, {}),
  row('tablet-fan', 'Abanico', -0.14, { scale: 0.88, turn: roll(-8), z: 0 }, { z: 2 }, { scale: 0.88, turn: roll(8), z: 1 }),
  row('tablet-stair', 'Escalera', -0.2, { y: 0.16 }, {}, { y: -0.16 }),
]

const WIDE_ROWS = [
  row('wide-pair', 'Lado a lado', 0.26, {}, {}),
  row('wide-cascade', 'En cascada', -0.41, { y: -0.39 }, { y: 0.39 }),
  row('wide-steps', 'Uno sobre otro', -0.37, { y: -0.62 }, { y: 0.62 }),
  row('wide-trio', 'En fila', 0.12, {}, {}, {}),
  row('wide-stair', 'En cascada', -0.45, { y: -0.5 }, {}, { y: 0.5 }),
]

const WATCH_ROWS = [
  row('watch-pair', 'Lado a lado', 0.54, {}, {}),
  row('watch-steps', 'Escalonados', 0.52, { y: -0.11 }, { y: 0.11 }),
  row('watch-open', 'En V', 0.5, { turn: roll(-10) }, { turn: roll(10) }),
  row('watch-lean', 'Inclinados a la par', 0.54, { y: -0.13, turn: roll(-16) }, { y: 0.13, turn: roll(-16) }),
  row('watch-trio', 'En fila', 0.47, {}, {}, {}),
  row('watch-fan', 'Abanico', 0.4, { y: 0.05, turn: roll(-10) }, { y: -0.11 }, { y: 0.05, turn: roll(10) }),
  row('watch-smile', 'Abanico invertido', 0.4, { y: -0.05, turn: roll(10) }, { y: 0.11 }, { y: -0.05, turn: roll(-10) }),
  row('watch-rising', 'Hacia arriba', 0.28, { y: 0.3, turn: roll(4) }, { turn: roll(-4) }, { y: -0.33, turn: roll(-12) }),
]

const RESTING_PAIRS: Arrangement[] = [
  { id: 'resting-left', label: 'Una detrás, a la izquierda', type: 'resting', count: 2, spots: [{ x: -10, y: 2, width: 55 }, { x: 10, y: 12, width: 55 }] },
  { id: 'resting-right', label: 'Una detrás, a la derecha', type: 'resting', count: 2, spots: [{ x: 10, y: 2, width: 55 }, { x: -10, y: 12, width: 55 }] },
  { id: 'resting-turned', label: 'Giradas hacia la derecha', type: 'resting', count: 2, spots: [{ x: 27, y: -8, width: 75, turn: roll(12) }, { x: -11, y: 12, width: 67.5, turn: roll(12) }] },
  { id: 'resting-turned-left', label: 'Giradas hacia la izquierda', type: 'resting', count: 2, spots: [{ x: -27, y: -8, width: 75, turn: roll(-12) }, { x: 11, y: 12, width: 67.5, turn: roll(-12) }] },
]

const MIXES: Arrangement[] = [
  { id: 'mix-stacked', label: 'Juntos, a su tamaño real', type: 'mix', place: 'stacked' },
  { id: 'mix-apart', label: 'En fila, a su tamaño real', type: 'mix', place: 'apart' },
  { id: 'mix-mirrored', label: 'Juntos, al revés', type: 'mix', place: 'mirrored' },
  { id: 'mix-level', label: 'En fila, todos igual de altos', type: 'mix', place: 'level' },
]

const ROWS_BY_FAMILY: Partial<Record<Family, Arrangement[]>> = {
  resting: RESTING_PAIRS,
  phone: [...PHONE_ROWS, ...DEEP_ROWS],
  tablet: [...TABLET_ROWS, ...DEEP_ROWS],
  wide: [...WIDE_ROWS, ...DEEP_ROWS],
  watch: WATCH_ROWS,
}

/** Compositions offered to a group of devices; the first is the one it starts with. */
export function arrangementsFor(families: Family[]): Arrangement[] {
  if (families.length < 2) return []
  if (families.some((f) => f !== families[0])) return MIXES
  const fits = (list: Arrangement[]) => list.filter((a) => a.type === 'mix' || a.count === families.length)
  const own = fits(ROWS_BY_FAMILY[families[0]] ?? [])
  return own.length > 0 ? own : fits(ROWS)
}

// ─── Packing ────────────────────────────────────────────────────────────────

/** What there is to know about a device to place it. */
export type Subject = { kind: DeviceKind; /** Width / height. */ aspect: number }

/** A device in its place, in % of the canvas width; x and y join its middle to that of the group. */
export type PlacedDevice = { x: number; y: number; width: number; rotateX: number; rotateY: number; rotateZ: number; z: number }

export type Group = { devices: PlacedDevice[]; width: number; height: number }

type Box = { x: number; y: number; width: number; height: number; turn: Turn; z: number }

/** Part of a laptop's width taken by its lid. */
export const LAPTOP_LID = 0.84

/**
 * Sizes next to each other, as seen on a desk: an iMac is 100 tall. Of what can
 * be turned, the length of its longest side.
 */
const REAL_SIZE = { desktop: 100, laptop: 47, tablet: 48, phone: 32, fold: 26, watch: 14 }
/** Windows and screenshots have no size of their own: they fill this box. */
const WINDOW_BOX = { width: 56, height: 41 }
/** Space between devices in a row at real size, in mean widths. */
const REAL_GAP = 0.135

function realSize({ kind, aspect }: Subject): { width: number; height: number } {
  if (kind === 'screenshot' || kind === 'browser' || kind === 'resting') {
    const width = Math.min(WINDOW_BOX.width, WINDOW_BOX.height * aspect)
    return { width, height: width / aspect }
  }
  const height = canTurn(kind) && aspect > 1 ? REAL_SIZE[kind] / aspect : REAL_SIZE[kind]
  return { width: height * aspect, height }
}

/** Room for a group, in % of the canvas width on both axes. */
const roomOf = (canvasAspect: number) => ({ width: SAFE_BOX.width, height: SAFE_BOX.height / canvasAspect })

/** Size a device has when it is alone. */
function loneSize({ aspect }: Subject, canvasAspect: number): { width: number; height: number } {
  const room = roomOf(canvasAspect)
  const width = Math.min(room.width, room.height * aspect)
  return { width, height: width / aspect }
}

const radians = (degrees: number) => (degrees * Math.PI) / 180
const round = (value: number) => Math.round(value * 100) / 100 || 0

/** Upright box around a turned device, leaving the perspective out. */
function outline({ width, height, turn: [x, y, z] }: Box) {
  const w = width * Math.cos(radians(y))
  const h = height * Math.cos(radians(x))
  const cos = Math.abs(Math.cos(radians(z)))
  const sin = Math.abs(Math.sin(radians(z)))
  return { halfWidth: (w * cos + h * sin) / 2, halfHeight: (w * sin + h * cos) / 2 }
}

/** Centres a group in the canvas, as large as the room allows. */
function fitGroup(boxes: Box[], canvasAspect: number): Group {
  const edges = boxes.map((box) => ({ box, ...outline(box) }))
  const left = Math.min(...edges.map((e) => e.box.x - e.halfWidth))
  const right = Math.max(...edges.map((e) => e.box.x + e.halfWidth))
  const top = Math.min(...edges.map((e) => e.box.y - e.halfHeight))
  const bottom = Math.max(...edges.map((e) => e.box.y + e.halfHeight))
  const room = roomOf(canvasAspect)
  const scale = Math.min(room.width / (right - left), room.height / (bottom - top))
  return {
    width: round((right - left) * scale),
    height: round((bottom - top) * scale),
    devices: boxes.map(({ x, y, width, turn, z }) => placed((x - (left + right) / 2) * scale, (y - (top + bottom) / 2) * scale, width * scale, turn, z)),
  }
}

const placed = (x: number, y: number, width: number, [rotateX, rotateY, rotateZ]: Turn, z: number): PlacedDevice => ({ x: round(x), y: round(y), width: round(width), rotateX, rotateY, rotateZ, z })

function mixBoxes(place: 'stacked' | 'mirrored' | 'apart' | 'level', subjects: Subject[], canvasAspect: number): Box[] {
  const level = place === 'level'
  const sizes = subjects.map((s) => (level ? loneSize(s, canvasAspect) : realSize(s)))
  // From the largest at the back to the smallest in front, whatever their order.
  const order = subjects.map((_, i) => i)
  if (!level) order.sort((a, b) => sizes[b].width - sizes[a].width)
  const gap = (REAL_GAP * sizes.reduce((sum, s) => sum + s.width, 0)) / sizes.length

  const boxes: Box[] = []
  let x = 0
  order.forEach((index, at) => {
    const { width, height } = sizes[index]
    const previous = order[at - 1]
    if (previous !== undefined) {
      const before = sizes[previous].width
      // Overlapped, each device stands on the edge of the one behind it.
      const body = subjects[previous].kind === 'laptop' ? before * LAPTOP_LID : before
      x += place === 'apart' || level ? (before + width) / 2 + gap : body / 2
    }
    boxes[index] = { x: place === 'mirrored' ? -x : x, y: level ? 0 : -height / 2, width, height, turn: UPRIGHT, z: at }
  })
  return boxes
}

/** Works out where each device of a group goes. */
export function arrange(arrangement: Arrangement, subjects: Subject[], canvasAspect: number): Group {
  if (arrangement.type === 'mix') return fitGroup(mixBoxes(arrangement.place, subjects, canvasAspect), canvasAspect)

  if (arrangement.type === 'resting') {
    const devices = arrangement.spots.map(({ x, y, width, turn = UPRIGHT }, i) => placed(x, y / canvasAspect, width, turn, i))
    const left = Math.min(...devices.map((d) => d.x - d.width / 2))
    const right = Math.max(...devices.map((d) => d.x + d.width / 2))
    return { devices, width: Math.min(SAFE_BOX.width, right - left), height: round(Math.max(...devices.map((d, i) => d.width / subjects[i].aspect))) }
  }

  const { gaps, seats } = arrangement
  const natural = subjects.map((s) => loneSize(s, canvasAspect))
  const tallest = Math.max(...natural.map((s) => s.height))
  let x = 0
  return fitGroup(
    subjects.map((_, i) => {
      const { scale = 1, y = 0, turn = UPRIGHT, z = i } = seats[i]
      if (i > 0) x += ((natural[i - 1].width * (seats[i - 1].scale ?? 1) + natural[i].width * scale) / 2) * (1 + gaps[i - 1])
      return { x, y: y * tallest, width: natural[i].width * scale, height: natural[i].height * scale, turn, z }
    }),
    canvasAspect,
  )
}
