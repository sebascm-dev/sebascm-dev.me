// The gradient made by hand: a few colours placed on a wheel, where the angle
// is the hue and the distance to the middle the saturation. It is painted like
// the rest of the backgrounds, so it exports without steps.

import type { BackgroundPreset } from './catalog'
import { bands, glows, mesh, type PaintProgram, type Painting } from './painting'
import type { Hsl } from './palette'

export type GradientKind = 'linear' | 'radial' | 'spot' | 'blend'

export type CustomGradient = {
  kind: GradientKind
  /** Degrees; 0 runs from top to bottom and 90 from left to right. */
  angle: number
  colors: string[]
}

export const GRADIENT_KINDS: { id: GradientKind; label: string }[] = [
  { id: 'linear', label: 'Lineal' },
  { id: 'radial', label: 'Radial' },
  { id: 'spot', label: 'Foco' },
  { id: 'blend', label: 'Difuso' },
]

export const CUSTOM_GRADIENT_ID = 'custom-gradient'
export const GRADIENT_COLORS = { min: 2, max: 4 } as const

const GRAIN = 0.05
const mod = (value: number, by: number) => ((value % by) + by) % by

type Size = { width: number; height: number }

export function gradientPainting({ kind, angle, colors }: CustomGradient, { width, height }: Size): Painting {
  const last = Math.max(1, colors.length - 1)
  const short = Math.min(width, height)
  const [sin, cos] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)]

  if (kind === 'linear') {
    // From corner to corner whichever way it runs, as CSS does.
    const length = (Math.abs(width * sin) + Math.abs(height * cos)) / short
    return bands(colors.map((color, i) => [color, i / last]), { angle, length }, GRAIN)
  }

  if (kind === 'blend') {
    // Two colours alone would make a plain ramp: they take turns around.
    const ring = colors.length < 3 ? [...colors, ...colors] : colors
    return mesh(
      ring.map((color, i) => {
        const at = ((angle + (i * 360) / ring.length) * Math.PI) / 180
        return [color, -0.42 * Math.sin(at), -0.42 * Math.cos(at)]
      }),
      2,
      GRAIN,
    )
  }

  // Rings of light around the first colour: in the middle, or on the edge that
  // the angle points at.
  const edge = kind === 'spot' ? 0.5 / Math.max(Math.abs(sin), Math.abs(cos)) : 0
  const [x, y] = [-edge * sin, -edge * cos]
  const reach = Math.hypot((0.5 + Math.abs(x)) * width, (0.5 + Math.abs(y)) * height) * (kind === 'spot' ? 0.86 : 1.05)
  return glows(
    colors[colors.length - 1],
    colors
      .slice(0, -1)
      .map((color, i) => ({ color, x, y, rx: (reach * (i + 1)) / last / width, ry: (reach * (i + 1)) / last / height }))
      .reverse(),
    GRAIN,
  )
}

/** Kind that resembles the most what each program paints. */
const KIND_OF: Partial<Record<PaintProgram, GradientKind>> = { glows: 'spot', mesh: 'blend', silk: 'blend', ink: 'blend' }

/** A gradient to start from that looks like another background, if it has colours enough. */
export function gradientFrom({ css, painting }: Pick<BackgroundPreset, 'css' | 'painting'>): CustomGradient | null {
  const all = [...new Set(painting ? painting.colors : (css.toLowerCase().match(/#[0-9a-f]{6}\b/g) ?? []))]
  if (all.length < GRADIENT_COLORS.min) return null
  const count = Math.min(all.length, GRADIENT_COLORS.max)
  const colors = Array.from({ length: count }, (_, i) => all[Math.round((i * (all.length - 1)) / (count - 1))])
  if (painting) return { kind: KIND_OF[painting.program] ?? 'linear', angle: painting.program === 'bands' ? mod(Math.round((painting.params[0] * 180) / Math.PI), 360) : 45, colors }
  const linear = /^linear-gradient\((-?[\d.]+)deg/.exec(css)
  return { kind: linear ? 'linear' : 'spot', angle: linear ? mod(180 - Number(linear[1]), 360) : 45, colors }
}

/** The next of the eight directions, clockwise. */
export const nextAngle = (angle: number) => mod((Math.ceil(angle / 45) - 1) * 45, 360)

// ─── Wheel ──────────────────────────────────────────────────────────────────

/** Distance from the middle to a pure colour, as a share of the wheel. */
const REACH = 0.41

type Tint = Pick<Hsl, 'h' | 's'>

/** Place of a colour on the wheel, from 0 to 1 from its top left corner. */
export function wheelPoint({ h, s }: Tint): { x: number; y: number } {
  const angle = (h * Math.PI) / 180
  return { x: 0.5 + REACH * s * Math.sin(angle), y: 0.5 - REACH * s * Math.cos(angle) }
}

export function wheelTint(x: number, y: number): Tint {
  const [dx, dy] = [x - 0.5, 0.5 - y]
  return { h: mod((Math.atan2(dx, dy) * 180) / Math.PI, 360), s: Math.min(1, Math.hypot(dx, dy) / REACH) }
}

/**
 * Moves one of the colours.
 *
 * @param from Colours when the gesture began: measured against them, going
 *   back undoes the way, even after running into the edge.
 * @param together The rest turn along, so they keep their harmony.
 */
export function moveColor(from: Hsl[], index: number, to: Tint, together: boolean): Hsl[] {
  const [turn, push] = [to.h - from[index].h, to.s - from[index].s]
  return from.map((color, i) => {
    if (i === index) return { ...color, ...to }
    return together ? { ...color, h: mod(color.h + turn, 360), s: Math.min(1, Math.max(0, color.s + push)) } : color
  })
}

/** One more colour after the given one, a step further along the wheel. */
export function growColors(colors: Hsl[], index: number): Hsl[] {
  const next = colors[index + 1]
  const from = colors[index]
  // Halfway to its neighbour, or on past the last one.
  const turn = next ? (mod(next.h - from.h + 180, 360) - 180) / 2 : 40
  const added = next ? { h: mod(from.h + turn, 360), s: (from.s + next.s) / 2, l: (from.l + next.l) / 2 } : { ...from, h: mod(from.h + turn, 360) }
  return [...colors.slice(0, index + 1), added, ...colors.slice(index + 1)]
}
