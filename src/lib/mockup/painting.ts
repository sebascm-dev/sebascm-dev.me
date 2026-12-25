// Backgrounds painted by the GPU. A painting is plain data — which program,
// with which colours and numbers — so it can be tested, compared and cached
// without a browser. The programs live in the editor, in shaders.ts.

export type PaintProgram =
  | 'bands'
  | 'glows'
  | 'mesh'
  | 'fold'
  | 'grain'
  | 'ink'
  | 'silk'
  | 'rays'
  | 'dither'
  | 'web'
  | 'cells'
  | 'water'
  | 'panels'
  | 'fluted'
  | 'contour'
  | 'halftone'
  | 'globs'
  | 'spiral'

export type Painting = {
  program: PaintProgram
  /** Hex colours, in the order the program expects them. */
  colors: string[]
  /** What each number means belongs to the program. */
  params: number[]
  /** Moves the pattern: same seed, same picture. */
  seed?: number
  /** Film grain, 0-1. */
  grain?: number
}

/** Most colours and numbers a program receives. */
export const PAINT_LIMITS = { colors: 8, params: 40 } as const

/** Where the ramp of a `bands` painting keeps the position of its colours. */
export const BAND_STOPS_AT = 8

export type BandShape = {
  /** Degrees; 0 runs from top to bottom and 90 from left to right. */
  angle?: number
  /** Height, frequency and phase of the S the bands draw. */
  bend?: number
  waves?: number
  phase?: number
  /** Curves the bands like a horizon. */
  arc?: number
  /** Length of the ramp, in short sides of the canvas. */
  length?: number
  offset?: number
  /** Opens the bands towards one side, like a fan. */
  fan?: number
}

/** Bands of light: a ramp of colours that can lean, bend and open. */
export function bands(stops: [color: string, at: number][], shape: BandShape = {}, grain = 0.12): Painting {
  const { angle = 0, bend = 0, waves = 3, phase = 0, arc = 0, length = 1, offset = 0, fan = 0 } = shape
  return {
    program: 'bands',
    colors: stops.map(([color]) => color),
    params: [(angle * Math.PI) / 180, bend, waves, phase, arc, length, offset, fan, ...stops.map(([, at]) => at)],
    grain,
  }
}

/** A light on the canvas: centre and radii in canvas sides, from the middle. */
export type Glow = { color: string; x: number; y: number; rx: number; ry: number; angle?: number; strength?: number }

/** Soft lights over a flat colour; later ones fall on top. */
export function glows(base: string, lights: Glow[], grain = 0.12): Painting {
  return {
    program: 'glows',
    colors: [base, ...lights.map((l) => l.color)],
    params: lights.flatMap(({ x, y, rx, ry, angle = 0, strength = 1 }) => [x, y, rx, ry, (angle * Math.PI) / 180, strength]),
    grain,
  }
}

/** Colours that melt into each other around their points. */
export function mesh(points: [color: string, x: number, y: number, weight?: number][], seed = 0, grain = 0.08): Painting {
  return {
    program: 'mesh',
    colors: points.map(([color]) => color),
    params: points.flatMap(([, x, y, weight = 1]) => [x, y, weight]),
    seed,
    grain,
  }
}

const percent = (value: number) => `${Math.round(value * 1000) / 10}%`

/**
 * The closest CSS to a painting, for browsers without WebGL and for the
 * instant before it is painted.
 */
export function paintingFallback({ program, colors, params }: Painting): string {
  if (program === 'bands') {
    const [angle, , , , , length, offset] = params
    const stops = colors.map((color, i) => `${color} ${percent(0.5 + (params[BAND_STOPS_AT + i] - 0.5 - offset) * length)}`)
    return `linear-gradient(${Math.round(180 - (angle * 180) / Math.PI)}deg, ${stops.join(', ')})`
  }
  if (program === 'glows') {
    const lights = colors.slice(1).map((color, i) => {
      const [x, y, rx, ry] = params.slice(i * 6)
      return `radial-gradient(${percent(rx * 1.3)} ${percent(ry * 1.3)} at ${percent(x + 0.5)} ${percent(y + 0.5)}, ${color}, ${color}00)`
    })
    return [...lights.reverse(), colors[0]].join(', ')
  }
  if (program === 'mesh') {
    const spots = colors.slice(1).map((color, i) => {
      const [x, y] = params.slice((i + 1) * 3)
      return `radial-gradient(60% 60% at ${percent(x + 0.5)} ${percent(y + 0.5)}, ${color}, ${color}00)`
    })
    return [...spots, colors[0]].join(', ')
  }
  return colors.length > 1 ? `linear-gradient(135deg, ${colors.join(', ')})` : colors[0]
}
