// Colour arithmetic in OKLab, a space where equal steps look equal. Mixing in
// it keeps gradients luminous; mixing in RGB turns them muddy halfway.

export type Lab = [lightness: number, a: number, b: number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

export function hexToOklab(hex: string): Lab {
  const value = parseInt(hex.slice(1), 16)
  const r = toLinear(((value >> 16) & 255) / 255)
  const g = toLinear(((value >> 8) & 255) / 255)
  const b = toLinear((value & 255) / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToRgb([lightness, a, b]: Lab): [number, number, number] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const inGamut = (rgb: number[]) => rgb.every((c) => c >= -0.0005 && c <= 1.0005)

export function oklabToHex(lab: Lab): string {
  const channel = (c: number) =>
    Math.round(255 * toGamma(Math.min(1, Math.max(0, c))))
      .toString(16)
      .padStart(2, '0')
  return `#${oklabToRgb(lab).map(channel).join('')}`
}

/**
 * The same hue at another lightness. The chroma gives way as much as needed
 * for the colour to exist on a screen, so the hue never drifts.
 *
 * @param lightness 0 (black) to 1 (white), as the eye perceives it.
 * @param chroma Multiplies the colourfulness of the original.
 */
export function shade(hex: string, lightness: number, chroma = 1): string {
  const [, a, b] = hexToOklab(hex)
  for (let factor = chroma; factor > 0.01; factor *= 0.92) {
    const lab: Lab = [lightness, a * factor, b * factor]
    if (inGamut(oklabToRgb(lab))) return oklabToHex(lab)
  }
  return oklabToHex([lightness, 0, 0])
}

/** Turns the hue by some degrees, keeping lightness and colourfulness. */
export function turnHue(hex: string, degrees: number): string {
  const [l, a, b] = hexToOklab(hex)
  const angle = (degrees * Math.PI) / 180
  const turned: Lab = [l, a * Math.cos(angle) - b * Math.sin(angle), a * Math.sin(angle) + b * Math.cos(angle)]
  return shade(oklabToHex(turned), l)
}

export function blend(from: string, to: string, amount: number): string {
  const x = hexToOklab(from)
  const y = hexToOklab(to)
  return oklabToHex([x[0] + (y[0] - x[0]) * amount, x[1] + (y[1] - x[1]) * amount, x[2] + (y[2] - x[2]) * amount])
}

/** Perceived lightness and colourfulness; chroma stays below 0.33 or so. */
export function lightnessAndChroma(hex: string): { lightness: number; chroma: number } {
  const [lightness, a, b] = hexToOklab(hex)
  return { lightness, chroma: Math.hypot(a, b) }
}
