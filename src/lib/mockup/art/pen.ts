// Small vocabulary to draw devices as SVG: shapes, metal and the light on edges.

import { luminance, mixHex } from '../palette'

export type Box = { x: number; y: number; width: number; height: number }
export type Point = [x: number, y: number]
/** Offset from 0 to 1, colour and, if not solid, opacity. */
export type Stop = [offset: number, color: string, opacity?: number]

export const round = (value: number) => Math.round(value * 100) / 100 || 0
const list = (...values: number[]) => values.map(round).join(' ')

/** Moves a colour towards white (up to 1) or towards black (down to -1). */
export const shade = (color: string, amount: number) => mixHex(color, amount < 0 ? '#000000' : '#ffffff', Math.min(1, Math.abs(amount)))

/** A light body still needs room above it for its shine. */
export const bodyTone = (color: string) => shade(color, -0.22 * luminance(color))

export const inset = (box: Box, by: number): Box => ({ x: box.x + by, y: box.y + by, width: box.width - 2 * by, height: box.height - 2 * by })

// ─── Shapes ─────────────────────────────────────────────────────────────────

/** How far a smooth corner reaches along the sides, in radii. */
const REACH = 1.6

/**
 * Bends of the top right corner, from the top side to the right one, in radii
 * from the corner itself: it eases in, turns 36° as a circle and eases out.
 */
const BENDS: Point[][] = [
  [[-1.03995, 0], [-0.75992, 0], [-0.54601, 0.10899]],
  [[-0.35785, 0.20487], [-0.20487, 0.35785], [-0.10899, 0.54601]],
  [[0, 0.75992], [0, 1.03995], [0, REACH]],
]

/**
 * Rectangle whose corners ease into its sides, like the ones of most devices.
 *
 * @param top Extra commands for the top side, drawn from left to right.
 */
export function smoothRect({ x, y, width, height }: Box, radius: number, top = ''): string {
  const r = Math.min(radius, Math.min(width, height) / 2 / REACH)
  const corners: [Point, (p: Point) => Point][] = [
    [[x + width, y], ([dx, dy]) => [dx, dy]],
    [[x + width, y + height], ([dx, dy]) => [-dy, dx]],
    [[x, y + height], ([dx, dy]) => [-dx, -dy]],
    [[x, y], ([dx, dy]) => [dy, -dx]],
  ]
  const bends = corners.map(([[cx, cy], turn]) => {
    const at = (p: Point) => {
      const [dx, dy] = turn(p)
      return list(cx + dx * r, cy + dy * r)
    }
    return `L${at([-REACH, 0])}${BENDS.map((bend) => `C${bend.map(at).join(' ')}`).join('')}`
  })
  return `M${list(x + REACH * r, y)}${top}${bends.join('')}Z`
}

/** The same rectangle again and again, each one further inside. */
export const smoothRects = (box: Box, radius: number) => (inwards: number) => smoothRect(inset(box, inwards), radius - inwards)

/** Rectangle with a radius of its own at each corner: top left, top right, bottom right and bottom left. */
export function roundRect({ x, y, width, height }: Box, radius: number | [number, number, number, number]): string {
  const [a, b, c, d] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius
  const arc = (r: number, toX: number, toY: number) => (r ? `A${list(r, r)} 0 0 1 ${list(toX, toY)}` : '')
  return `M${list(x + a, y)}H${round(x + width - b)}${arc(b, x + width, y + b)}V${round(y + height - c)}${arc(c, x + width - c, y + height)}H${round(x + d)}${arc(d, x, y + height - d)}V${round(y + a)}${arc(a, x + a, y)}Z`
}

export const circle = (cx: number, cy: number, r: number, ry = r) => `M${list(cx - r, cy)}A${list(r, ry)} 0 1 1 ${list(cx + r, cy)}A${list(r, ry)} 0 1 1 ${list(cx - r, cy)}Z`

/** Path through a template: numbers are rounded, everything else is kept. */
export const path = (parts: TemplateStringsArray, ...values: (number | string)[]) => parts.reduce((all, part, i) => all + (typeof values[i - 1] === 'number' ? round(values[i - 1] as number) : values[i - 1]) + part)

// ─── Pen ────────────────────────────────────────────────────────────────────

export type Look = {
  fill?: string
  stroke?: string
  width?: number
  opacity?: number
  /** Outline the drawing is kept inside of. */
  clip?: string
  blur?: number
}

export type Pen = ReturnType<typeof createPen>

/** Larger than any drawing, to turn an outline inside out. */
const EVERYTHING = { from: -3000, size: 9000 }

/** Gathers the drawing of one device, with its gradients and outlines. */
export function createPen() {
  const defs: string[] = []
  const body: string[] = []
  const known = new Map<string, string>()

  /** Registers a definition once and returns its id. */
  const define = (markup: (id: string) => string): string => {
    const key = markup('')
    const old = known.get(key)
    if (old) return old
    const id = `d${known.size}`
    known.set(key, id)
    defs.push(markup(id))
    return id
  }
  const ref = (id: string) => `url(#${id})`
  const stops = (all: Stop[]) => all.map(([at, color, opacity]) => `<stop offset="${round(at * 100) / 100}" stop-color="${color}"${opacity === undefined ? '' : ` stop-opacity="${round(opacity)}"`}/>`).join('')

  const pen = {
    linear: ([x1, y1]: Point, [x2, y2]: Point, all: Stop[]) =>
      ref(define((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}">${stops(all)}</linearGradient>`)),
    radial: ([cx, cy]: Point, r: number, all: Stop[], squash = 1) =>
      ref(define((id) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}"${squash === 1 ? '' : ` gradientTransform="matrix(1 0 0 ${round(squash)} 0 ${round(cy * (1 - squash))})"`}>${stops(all)}</radialGradient>`)),
    draw(d: string, { fill = 'none', stroke, width, opacity, clip, blur }: Look) {
      const shape = `#${define((id) => `<path id="${id}" d="${d}"/>`)}`
      const paint = [
        ` fill="${fill}"`,
        stroke && ` stroke="${stroke}" stroke-width="${round(width ?? 1)}"`,
        opacity !== undefined && ` opacity="${round(opacity)}"`,
        blur && ` filter="${ref(define((id) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${round(blur)}"/></filter>`))}"`,
      ]
      const mark = `<use href="${shape}"${paint.filter(Boolean).join('')}/>`
      body.push(clip ? `<g clip-path="${ref(define((id) => `<clipPath id="${id}"><path d="${clip}"/></clipPath>`))}">${mark}</g>` : mark)
      return pen
    },
    /** Opens a hole in everything drawn so far, as a whole: cutting each shape on its own would let the ones below show at the edge. */
    cut(hole: string) {
      const { from, size } = EVERYTHING
      const id = define((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="${from}" y="${from}" width="${size}" height="${size}"><path fill="#fff" fill-rule="evenodd" d="M${from} ${from}h${size}v${size}h${-size}Z${hole}"/></mask>`)
      body.splice(0, body.length, `<g mask="${ref(id)}">${body.join('')}</g>`)
      return pen
    },
    toSvg: ({ x, y, width, height }: Box) => `<svg xmlns="http://www.w3.org/2000/svg" width="${round(width)}" height="${round(height)}" viewBox="${list(x, y, width, height)}"><defs>${defs.join('')}</defs>${body.join('')}</svg>`,
  }
  return pen
}

// ─── Light on edges ─────────────────────────────────────────────────────────

/** How much lighter or darker a rounded edge is, from its outer side (0) to its inner one (1). */
export type Profile = [at: number, light: number][]

const lightAt = (profile: Profile, t: number) => {
  const next = profile.findIndex(([at]) => at >= t)
  if (next <= 0) return profile[next === 0 ? 0 : profile.length - 1][1]
  const [a, from] = profile[next - 1]
  const [b, to] = profile[next]
  return from + ((to - from) * (t - a)) / (b - a)
}

/**
 * Metal that bends around an outline: thin bands that follow it inwards, each
 * with its own light. What looks up shines and what looks down is in the shade.
 *
 * @param shape The outline at a distance from the outer one.
 * @param span Vertical limits of the outline. @param corner Height its corners take.
 */
export function bevel(pen: Pen, { shape, depth, color, profile, span: [top, bottom], corner, steps = 16, lift = 0.24, drop = 0.3 }: { shape: (inwards: number) => string; depth: number; color: string; profile: Profile; span: [number, number]; corner: number; steps?: number; lift?: number; drop?: number }) {
  const edge = Math.min(0.49, corner / (bottom - top))
  const tone = bodyTone(color)
  // One on top of the other, so that the outer edge is only drawn once.
  for (let i = 0; i < steps; i++) {
    const light = lightAt(profile, (i + 0.5) / steps)
    const fill = pen.linear([0, top], [0, bottom], [
      [0, shade(tone, light + lift * (1 - Math.abs(light)))],
      [edge, shade(tone, light)],
      [1 - edge, shade(tone, light)],
      [1, shade(tone, light > 0 ? light * 0.6 - drop / 2 : light - drop * (1 + light))],
    ])
    pen.draw(shape((depth * i) / steps), { fill })
  }
}

/** Lens of a front camera: dark glass with a blue reflection above and a violet one below. */
export function lens(pen: Pen, cx: number, cy: number, r: number) {
  pen
    .draw(circle(cx, cy, r), { fill: pen.radial([cx, cy], r, [[0, '#0b0d26'], [0.45, '#0d1030'], [0.62, '#07070f'], [0.8, '#12121c'], [1, '#050507']]) })
    .draw(circle(cx, cy - r * 0.26, r * 0.34, r * 0.2), { fill: '#3f6dff', opacity: 0.55, blur: r * 0.1 })
    .draw(circle(cx, cy + r * 0.32, r * 0.4, r * 0.2), { fill: '#6a35e6', opacity: 0.6, blur: r * 0.12 })
    .draw(circle(cx - r * 0.14, cy - r * 0.2, r * 0.1), { fill: '#a9c4ff', opacity: 0.8, blur: r * 0.03 })
}
