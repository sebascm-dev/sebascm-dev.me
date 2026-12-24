// Portrait: the scene seen through a lens. It has a focus, a circle that can
// stretch into a band, and whatever falls away from it is blurred, split into
// colours or darkened. The text is laid on top and always stays sharp.
//
// Everything here is plain numbers and SVG, so it can be tested on its own; the
// filter that puts them together lives in the editor (Lens.tsx).

import type { MockupState } from './state'
import { svgDataUrl } from './svg'

export type PortraitMode = 'none' | 'lens' | 'prism' | 'cinema' | 'spotlight' | 'stage'

/** Every amount is a percentage, 100 being a full dose of it. */
export type PortraitTuning = {
  /** Blur away from the focus. */
  depth: number
  /** Extra light and colour on what is in focus. */
  lift: number
  /** Split of the colours away from the focus, and its direction in degrees. */
  chromatic: number
  angle: number
  /** Light that the brightest parts shed around them, and how far it reaches. */
  bloom: number
  radius: number
  /** Darkness away from the focus. */
  vignette: number
  /** Darkness of the background alone, behind the mockup. */
  black: number
  /** Blur of the background alone. */
  backdrop: number
}

type PortraitPreset = {
  id: Exclude<PortraitMode, 'none'>
  label: string
  tuning: PortraitTuning
  /** Film grain that goes with it, as the intensity of the Noise VFX. */
  noise: number
}

export const PORTRAIT_PRESETS: PortraitPreset[] = [
  { id: 'lens', label: 'Portrait', noise: 0, tuning: { depth: 110, lift: 50, chromatic: 0, angle: 0, bloom: 30, radius: 60, vignette: 30, black: 0, backdrop: 70 } },
  { id: 'prism', label: 'Prism', noise: 20, tuning: { depth: 80, lift: 70, chromatic: 110, angle: 0, bloom: 120, radius: 140, vignette: 30, black: 0, backdrop: 80 } },
  { id: 'cinema', label: 'Cinema', noise: 60, tuning: { depth: 60, lift: 40, chromatic: 60, angle: 180, bloom: 70, radius: 40, vignette: 110, black: 0, backdrop: 65 } },
  { id: 'spotlight', label: 'Spotlight', noise: 0, tuning: { depth: 50, lift: 90, chromatic: 0, angle: 0, bloom: 80, radius: 60, vignette: 150, black: 25, backdrop: 50 } },
  { id: 'stage', label: 'Stage', noise: 0, tuning: { depth: 45, lift: 70, chromatic: 0, angle: 0, bloom: 60, radius: 80, vignette: 90, black: 75, backdrop: 0 } },
]

export const PORTRAIT_MODES: { id: PortraitMode; label: string }[] = [{ id: 'none', label: 'None' }, ...PORTRAIT_PRESETS.map(({ id, label }) => ({ id, label }))]

/** Fine settings of the panel, with the range that makes sense for each one. */
export const PORTRAIT_CONTROLS: { key: keyof PortraitTuning; label: string; min: number; max: number; unit: string }[] = [
  { key: 'depth', label: 'Profundidad', min: 0, max: 400, unit: ' %' },
  { key: 'lift', label: 'Luz del enfoque', min: 0, max: 200, unit: ' %' },
  { key: 'chromatic', label: 'Aberración', min: 0, max: 300, unit: ' %' },
  { key: 'angle', label: 'Dirección', min: -180, max: 180, unit: '°' },
  { key: 'bloom', label: 'Resplandor', min: 0, max: 200, unit: ' %' },
  { key: 'radius', label: 'Alcance', min: 0, max: 200, unit: ' %' },
  { key: 'vignette', label: 'Viñeta', min: 0, max: 200, unit: ' %' },
  { key: 'black', label: 'Fondo negro', min: 0, max: 100, unit: ' %' },
  { key: 'backdrop', label: 'Desenfoque del fondo', min: 0, max: 100, unit: ' %' },
]

type PortraitState = Pick<MockupState, 'portraitMode' | 'portraitAmount' | 'portraitTuning' | 'portraitX' | 'portraitY' | 'portraitSize' | 'portraitShape' | 'portraitAngle'>

const presetFor = (mode: PortraitMode) => PORTRAIT_PRESETS.find((p) => p.id === mode)

/** Settings in use: those of the mode, with whatever has been changed by hand. */
export function portraitTuning({ portraitMode, portraitTuning: own }: Pick<MockupState, 'portraitMode' | 'portraitTuning'>): PortraitTuning {
  return { ...(presetFor(portraitMode) ?? PORTRAIT_PRESETS[0]).tuning, ...own }
}

/** What choosing a mode changes. The grain comes and goes with the modes that carry it. */
export function portraitPatch(state: Pick<MockupState, 'vfx'>, mode: PortraitMode): Partial<MockupState> {
  const noise = presetFor(mode)?.noise ?? 0
  const grain: Partial<MockupState> = noise > 0 ? { vfx: 'noise', vfxIntensity: noise } : state.vfx === 'noise' ? { vfx: 'none' } : {}
  return { portraitMode: mode, portraitAmount: 100, portraitTuning: {}, ...grain }
}

// ─── Focus ──────────────────────────────────────────────────────────────────

type Size = { width: number; height: number }

/** Shape of the area in focus, in px of the canvas. */
export type Focus = {
  x: number
  y: number
  /** Unit of every distance to the focus: half the diagonal of the canvas. */
  reach: number
  /** Turn of the area, in degrees. */
  angle: number
  /** How many times longer than wide it is; a band is as good as endless. */
  stretch: number
}

const BAND = 1000
const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits
const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
const smooth = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}

export function portraitFocus(state: PortraitState, { width, height }: Size): Focus {
  const shape = clamp(state.portraitShape / 100)
  return {
    x: (state.portraitX / 100) * width,
    y: (state.portraitY / 100) * height,
    reach: Math.hypot(width, height) / 2,
    angle: state.portraitAngle,
    stretch: Math.min(BAND, 1 / Math.max(1 / BAND, 1 - shape)),
  }
}

/** Transform that turns circles around the focus into its own shape. */
const focusTransform = ({ x, y, angle, stretch }: Focus) => `translate(${round(x)} ${round(y)}) rotate(${round(angle)}) scale(1 ${round(stretch)}) translate(${round(-x)} ${round(-y)})`

/**
 * Picture that depends only on the distance to the focus, as an SVG that fills
 * the canvas.
 *
 * @param stops Opacity at each distance.
 * @param far Distance of the last stop.
 */
export function focusPicture(focus: Focus, { width, height }: Size, color: string, stops: [distance: number, alpha: number][]): string {
  const far = stops[stops.length - 1][0]
  const marks = stops.map(([distance, alpha]) => `<stop offset="${round(distance / far)}" stop-color="${color}" stop-opacity="${round(alpha)}"/>`).join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">` +
    `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="${round(focus.x)}" cy="${round(focus.y)}" r="${round(far * focus.reach)}" gradientTransform="${focusTransform(focus)}">${marks}</radialGradient>` +
    `<rect width="${width}" height="${height}" fill="url(#g)"/></svg>`
  )
}

/** Smooth ramp between two distances, as gradient stops. */
function easedStops(from: number, to: number, start: number, end: number): [number, number][] {
  const steps = 10
  const ramp = Array.from({ length: steps + 1 }, (_, i): [number, number] => [from + ((to - from) * i) / steps, start + (end - start) * smooth(i / steps)])
  return from > 0 ? [[0, start], ...ramp] : ramp
}

/** Distance at which the ramp that feeds the masks of the filter is full. */
export const RAMP_REACH = 1.6
const TABLE_SIZE = 33

/** Table for an alpha transfer: from the ramp to a mask that fills up, or empties, between two distances. */
export function rampTable(from: number, to: number, emptying = false): string {
  return Array.from({ length: TABLE_SIZE }, (_, i) => {
    const distance = (i / (TABLE_SIZE - 1)) * RAMP_REACH
    const full = smooth((distance - from) / Math.max(0.001, to - from))
    return round(emptying ? 1 - full : full)
  }).join(' ')
}

/** Radius of the area in focus and the stretch over which it is lost, in reaches. */
function focusBounds({ portraitSize }: Pick<MockupState, 'portraitSize'>) {
  const size = clamp(portraitSize / 100, 0.01)
  return { radius: 0.6 * size, fade: 0.3 + 0.35 * size }
}

const asBackground = (picture: string) => `url("${svgDataUrl(picture)}") center / 100% 100% no-repeat`

/** CSS veil over everything out of focus, for the pad that places it. */
export function focusVeil(state: PortraitState, size: Size): string {
  const { radius, fade } = focusBounds(state)
  return asBackground(focusPicture(portraitFocus(state, size), size, '#000000', easedStops(radius, radius + fade * 0.5, 0, 0.66)))
}

// ─── Effect ─────────────────────────────────────────────────────────────────

export type Lens = {
  /** From the edge of the focus outwards: blur in px of the canvas, and the distances it comes in between. */
  blurs: { sigma: number; from: number; to: number }[]
  /** Distances between which the light of the focus dies out. */
  edge: { from: number; to: number }
  brightness: number
  saturation: number
  /** Shift of the red, in px of the canvas; the blue goes the other way. */
  split: { x: number; y: number } | null
  glow: { strength: number; sigma: number } | null
}

export type Portrait = {
  focus: Focus
  lens: Lens
  /** Blur of the background, in px of the canvas. */
  backdropBlur: number
  /** CSS pictures laid over the background, and over the whole scene. */
  black: string | null
  vignette: string | null
}

/** Doses at 100 %, in canvas widths. */
const DEPTH = 0.003
const SPLIT = 0.0034
const GLOW = 0.012
const BACKDROP = 0.042

/** @param steps Levels of blur between the focus and the edges. */
export function buildPortrait(state: PortraitState, size: Size, steps = 4): Portrait | null {
  const k = state.portraitAmount / 100
  if (state.portraitMode === 'none' || k <= 0) return null
  const tuning = portraitTuning(state)
  const focus = portraitFocus(state, size)

  const { radius, fade } = focusBounds(state)
  const edge = { from: radius, to: radius + fade * 0.6 }

  const sigma = (tuning.depth / 100) * k * DEPTH * size.width
  const stride = fade / (steps + 0.6)
  const blurs =
    sigma < 0.05
      ? []
      : Array.from({ length: steps }, (_, i) => ({
          // Grows faster than the distance, as it does through a real lens.
          sigma: round(sigma * ((i + 1) / steps) ** 1.5),
          from: round(radius + i * stride),
          to: round(radius + (i + 1.6) * stride),
        }))

  const lift = (tuning.lift / 100) * k
  const shift = (tuning.chromatic / 100) * k * SPLIT * size.width
  const direction = (tuning.angle * Math.PI) / 180
  const strength = Math.min(1, (tuning.bloom / 100) * k * 0.34)

  const darkness = 1 - Math.exp(-(tuning.vignette / 100) * k * 0.62)
  const black = 1 - (1 - clamp((tuning.black / 100) * k)) ** 1.7
  const picture = (stops: [number, number][]) => asBackground(focusPicture(focus, size, '#000000', stops))

  return {
    focus,
    lens: {
      blurs,
      edge,
      brightness: round(1 + 0.12 * lift),
      saturation: round(1 + 0.08 * lift),
      split: shift < 0.05 ? null : { x: round(Math.cos(direction) * shift), y: round(Math.sin(direction) * shift) },
      glow: strength < 0.005 ? null : { strength: round(strength), sigma: round((0.1 + (tuning.radius / 100) * 0.9) * GLOW * size.width) },
    },
    backdropBlur: round((tuning.backdrop / 100) * Math.min(1.5, k) * BACKDROP * size.width),
    black: black < 0.01 ? null : picture(easedStops(radius * 0.4, radius + 0.55, black * 0.72, black)),
    vignette: darkness < 0.01 ? null : picture(easedStops(radius * 0.8, radius + 0.85, 0, darkness)),
  }
}
