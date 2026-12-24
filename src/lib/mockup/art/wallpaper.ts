// Wallpapers for the devices of the catalogue, in the tones of each finish, so
// that finishes can be told apart at the size of a button.

import type { DevicePreset, DeviceVariant } from '../catalog'
import { lightnessAndChroma, shade, turnHue } from '../color'
import { createRandom } from '../effects'
import { svgDataUrl } from '../svg'
import { circle, createPen, path, type Pen, type Point, type Stop } from './pen'

/** Colour of a finish between its darkest tone (0) and its lightest one (1), with its hue a few degrees away if asked. */
type Tone = (light: number, turn?: number) => string

function tonesOf(color: string): Tone {
  const { lightness, chroma } = lightnessAndChroma(color)
  const colorful = chroma > 0.012
  // Metals have little colour of their own: enough for their name, not for a picture.
  const boost = colorful ? Math.min(0.17, Math.max(0.07, chroma * 1.7)) / chroma : 0
  const [low, high] = [0.05 + 0.4 * lightness ** 2, 0.52 + 0.47 * lightness]
  return (light, turn = 0) => shade(colorful && turn ? turnHue(color, turn) : color, low + (high - low) * Math.min(1, Math.max(0, light)), boost)
}

/** Each one fills a square 100 units wide, whose middle is what shows. */
type Pattern = (pen: Pen, tone: Tone, random: () => number) => void

const SQUARE = 'M0 0H100V100H0Z'
const fade = (tone: Tone, ...stops: [at: number, light: number, turn?: number][]): Stop[] => stops.map(([at, light, turn]) => [at, tone(light, turn)])

/** Hills one in front of the other, darker the closer they are. */
const waves: Pattern = (pen, tone, random) => {
  pen.draw(SQUARE, { fill: pen.linear([0, 0], [20, 50], fade(tone, [0, 1, 12], [1, 0.8])) })
  for (let i = 0; i < 6; i++) {
    const y = 24 + i * 12.5
    const [a, b] = [(random() - 0.5) * 36, (random() - 0.5) * 30]
    const near = i / 5
    pen.draw(path`M0 ${y + a * 0.5}C22 ${y - a} 34 ${y + a} 52 ${y + b * 0.4}S82 ${y - b} 100 ${y + b * 0.6}V100H0Z`, {
      fill: pen.linear([0, y - 12], [12, y + 24], fade(tone, [0, 1 - near * 0.4, 12 - i * 5], [1, 0.5 - near * 0.48, -i * 5])),
    })
  }
}

/** Bands that turn around a point, each one with its own light from its inner side (0) to its outer one (1). */
function turning(pen: Pen, [cx, cy]: Point, from: number, to: number, stops: Stop[]) {
  const wide = to - from
  pen.draw(circle(cx, cy, from + wide / 2), { width: wide + 0.6, stroke: pen.radial([cx, cy], to, stops.map(([at, color]) => [(from + at * wide) / to, color])) })
}

/** Cloth that hangs in folds. */
const folds: Pattern = (pen, tone, random) => {
  const center: Point = [-150 - random() * 30, 96 + random() * 40]
  for (let r = 110; r < 330; ) {
    const wide = 9 + random() * 12
    const lit = 0.66 + random() * 0.34
    turning(pen, center, r, r + wide, fade(tone, [0, 0.05, -10], [0.3, lit * 0.5], [0.66, lit, 12], [0.86, lit * 0.74], [1, 0.3, -8]))
    r += wide
  }
}

/** Petals that open from below. */
const bloom: Pattern = (pen, tone, random) => {
  pen.draw(SQUARE, { fill: pen.radial([50, 104], 110, fade(tone, [0, 0.55], [0.5, 0.22, -8], [1, 0.05, -12])) })
  const count = 15
  for (let i = 0; i < count; i++) {
    // From both sides to the middle, so that the one in front is there.
    const order = i % 2 ? i : -i
    const angle = ((order / (count - 1)) * 96 * Math.PI) / 180
    const long = 88 - Math.abs(order) * 1.1 + random() * 6
    const [ux, uy] = [Math.sin(angle), -Math.cos(angle)]
    const at = (along: number, across: number): [number, number] => [50 + ux * along - uy * across, 104 + uy * along + ux * across]
    const [tip, left, right, low, up] = [at(long, 0), at(long * 0.62, -15), at(long * 0.62, 15), at(long * 0.25, -8), at(long * 0.25, 8)]
    pen.draw(path`M50 104C${low[0]} ${low[1]} ${left[0]} ${left[1]} ${tip[0]} ${tip[1]}C${right[0]} ${right[1]} ${up[0]} ${up[1]} 50 104Z`, {
      fill: pen.linear(at(long * 0.6, -9), at(long * 0.6, 10), fade(tone, [0, 0.98, 14], [0.4, 0.66], [1, 0.12, -12])),
    })
  }
}

/** Tubes around a corner. */
const rings: Pattern = (pen, tone, random) => {
  const center: Point = [66 + random() * 20, 84 + random() * 14]
  pen.draw(SQUARE, { fill: tone(0.1) })
  for (let r = 6; r < 126; r += 17) turning(pen, center, r, r + 15, fade(tone, [0, 0.04, -12], [0.4, 0.5], [0.72, 0.98, 12], [0.88, 0.6], [1, 0.08, -10]))
}

const PATTERNS: Pattern[] = [waves, folds, bloom, rings]

const pictures = new Map<string, string>()

/** Address of the wallpaper of a device in one of its finishes. */
export function wallpaperUrl({ id }: Pick<DevicePreset, 'id'>, { color, band = color }: Pick<DeviceVariant, 'color' | 'band'>): string {
  const key = `${id}/${band}`
  const old = pictures.get(key)
  if (old) return old
  const seed = [...id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7)
  const pen = createPen()
  PATTERNS[seed % PATTERNS.length](pen, tonesOf(band), createRandom(seed))
  const url = svgDataUrl(pen.toSvg({ x: 0, y: 0, width: 100, height: 100 }))
  pictures.set(key, url)
  return url
}
