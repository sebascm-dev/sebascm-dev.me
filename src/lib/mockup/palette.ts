// Reads the colours of a screenshot: a histogram plus a few perceptual rules
// tell the surface of the interface from the colours of the brand.

/** Pixels with less alpha than this are treated as empty space. */
const MIN_ALPHA = 128
/** Colours closer than this (RGB euclidean distance) count as the same colour. */
const MIN_DISTANCE = 48
/** Minimum chroma (0-1) for a colour to count as a brand colour, not a neutral. */
const BRAND_MIN_CHROMA = 0.25
/** HSL lightness band where a colour still visibly carries its hue. */
const BRAND_LIGHTNESS = [0.18, 0.9] as const
/** Seats of a large palette kept for lively colours that cover very little. */
const ACCENT_SEATS = 3
/** Share of the picture below which a colour is just a blurred edge. */
const ACCENT_MIN_SHARE = 0.0008

type Rgb = [number, number, number]

export function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

function hexToRgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export type Hsv = { h: number; s: number; v: number }

/** Hue in degrees; saturation and value from 0 to 1. */
export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255)
  const v = Math.max(r, g, b)
  const c = v - Math.min(r, g, b)
  if (c === 0) return { h: 0, s: 0, v }
  const h = v === r ? (g - b) / c : v === g ? (b - r) / c + 2 : (r - g) / c + 4
  return { h: (h * 60 + 360) % 360, s: c / v, v }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6
    return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))
  }
  return rgbToHex(channel(5), channel(3), channel(1))
}

/** Hue in degrees; saturation and lightness from 0 to 1. */
export type Hsl = { h: number; s: number; l: number }

export function hexToHsl(hex: string): Hsl {
  const { h, s, v } = hexToHsv(hex)
  const l = v * (1 - s / 2)
  const room = Math.min(l, 1 - l)
  return { h, s: room === 0 ? 0 : (v - l) / room, l }
}

export function hslToHex({ h, s, l }: Hsl): string {
  const v = l + s * Math.min(l, 1 - l)
  return hsvToHex({ h, s: v === 0 ? 0 : 2 * (1 - l / v), v })
}

function distance(a: Rgb, b: Rgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

/** Mixes a colour towards another; amount 0 keeps `hex`, 1 returns `target`. */
export function mixHex(hex: string, target: string, amount: number): string {
  const [r1, g1, b1] = hexToRgb(hex)
  const [r2, g2, b2] = hexToRgb(target)
  return rgbToHex(r1 + (r2 - r1) * amount, g1 + (g2 - g1) * amount, b1 + (b2 - b1) * amount)
}

/** WCAG relative luminance, 0 (black) to 1 (white): perceived brightness. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return Math.round((0.2126 * r + 0.7152 * g + 0.0722 * b) * 10000) / 10000
}

/** max - min of the channels, and the HSL lightness, both 0-1. */
function chromaAndLightness(hex: string): { chroma: number; lightness: number } {
  const channels = hexToRgb(hex).map((c) => c / 255)
  const max = Math.max(...channels)
  const min = Math.min(...channels)
  return { chroma: max - min, lightness: (max + min) / 2 }
}

/** HSL saturation, 0 (grey) to 1 (pure hue). */
export function saturation(hex: string): number {
  const { chroma, lightness } = chromaAndLightness(hex)
  if (chroma === 0) return 0
  return Math.round((chroma / (1 - Math.abs(2 * lightness - 1))) * 10000) / 10000
}

type Bucket = { rgb: Rgb; count: number }

/** Colours of the picture in a 16-level-per-channel grid, most common first. */
function rankColors(pixels: Uint8ClampedArray): Bucket[] {
  const buckets = new Map<number, { r: number; g: number; b: number; count: number }>()

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < MIN_ALPHA) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.r += r
      bucket.g += g
      bucket.b += b
      bucket.count++
    } else {
      buckets.set(key, { r, g, b, count: 1 })
    }
  }

  return [...buckets.values()].map(({ r, g, b, count }): Bucket => ({ rgb: [r / count, g / count, b / count], count })).sort((a, b) => b.count - a.count)
}

const isBrand = ({ chroma, lightness }: { chroma: number; lightness: number }) => chroma >= BRAND_MIN_CHROMA && lightness >= BRAND_LIGHTNESS[0] && lightness <= BRAND_LIGHTNESS[1]

/**
 * The colours that make up a picture, most common first and never two alike.
 *
 * A button covers a hundredth of a screenshot and is what people remember of
 * it, so large palettes keep some seats for lively colours, however small.
 *
 * @param pixels RGBA bytes, as returned by `CanvasRenderingContext2D.getImageData`.
 */
export function extractPalette(pixels: Uint8ClampedArray, maxColors: number): string[] {
  const ranked = rankColors(pixels)
  const total = ranked.reduce((sum, { count }) => sum + count, 0)
  const picked: Bucket[] = []
  const add = (bucket: Bucket) => {
    if (picked.length < maxColors && picked.every((p) => distance(p.rgb, bucket.rgb) >= MIN_DISTANCE)) picked.push(bucket)
  }

  // The surfaces first, leaving the kept seats empty…
  const seats = maxColors > ACCENT_SEATS + 1 ? maxColors - ACCENT_SEATS : maxColors
  for (const bucket of ranked) {
    if (picked.length >= seats) break
    add(bucket)
  }
  // …then the liveliest of the rest, size counting for less than colour…
  const accents = ranked
    .map((bucket) => ({ bucket, ...chromaAndLightness(rgbToHex(...bucket.rgb)) }))
    .filter((c) => isBrand(c) && c.bucket.count / total >= ACCENT_MIN_SHARE)
    .sort((x, y) => y.chroma * y.bucket.count ** 0.25 - x.chroma * x.bucket.count ** 0.25)
  for (const { bucket } of accents) add(bucket)
  // …and whatever is common if there were not enough of them.
  for (const bucket of ranked) add(bucket)

  return picked.sort((a, b) => b.count - a.count).map(({ rgb }) => rgbToHex(...rgb))
}

/**
 * The colours that identify the product. A screenshot is mostly neutral UI —
 * white or dark surfaces, grey text — so the dominant colour is almost never
 * the brand. Keeps the visibly coloured entries, most vivid first.
 */
export function pickBrandColors(palette: string[]): string[] {
  return palette
    .map((hex) => ({ hex, ...chromaAndLightness(hex) }))
    .filter(isBrand)
    .sort((a, b) => b.chroma - a.chroma)
    .map((c) => c.hex)
}

export type PaletteAnalysis = {
  /** Most common colour — in practice, the interface's surface. */
  dominant: string
  /** Brightness of the interface, used to pick contrasting backgrounds. */
  tone: 'dark' | 'light' | 'mid'
  brand: string[]
  /** Whether the screenshot has any brand colour at all. */
  vivid: boolean
}

export function analysePalette(palette: string[]): PaletteAnalysis {
  const dominant = palette[0] ?? '#808080'
  const brightness = luminance(dominant)
  const brand = pickBrandColors(palette)
  return {
    dominant,
    tone: brightness < 0.2 ? 'dark' : brightness > 0.6 ? 'light' : 'mid',
    brand,
    vivid: brand.length > 0,
  }
}
