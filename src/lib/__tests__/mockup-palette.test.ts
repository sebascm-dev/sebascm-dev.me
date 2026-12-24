import { describe, it, expect } from 'vitest'
import {
  analysePalette,
  extractPalette,
  luminance,
  pickBrandColors,
  rgbToHex,
  saturation,
  hexToHsv,
  hsvToHex,
} from '../mockup/palette'

/** Builds an RGBA pixel buffer from [r, g, b, a, count] runs. */
function pixels(runs: [number, number, number, number, number][]): Uint8ClampedArray {
  const values: number[] = []
  for (const [r, g, b, a, count] of runs) {
    for (let i = 0; i < count; i++) values.push(r, g, b, a)
  }
  return new Uint8ClampedArray(values)
}

describe('rgbToHex', () => {
  it('formats channels as a lowercase hex colour', () => {
    expect(rgbToHex(34, 211, 238)).toBe('#22d3ee')
    expect(rgbToHex(0, 0, 0)).toBe('#000000')
  })
})

describe('luminance', () => {
  it('spans from black to white', () => {
    expect(luminance('#000000')).toBe(0)
    expect(luminance('#ffffff')).toBe(1)
  })

  // Perceived brightness: green reads far brighter than blue at equal values.
  it('weighs channels the way the eye does', () => {
    expect(luminance('#00ff00')).toBeGreaterThan(luminance('#0000ff'))
  })
})

describe('saturation', () => {
  it('is zero for greys and one for pure hues', () => {
    expect(saturation('#808080')).toBe(0)
    expect(saturation('#ff0000')).toBe(1)
  })
})

describe('extractPalette', () => {
  it('returns the dominant colours ordered by how much of the image they cover', () => {
    const palette = extractPalette(
      pixels([
        [240, 20, 20, 255, 60],
        [20, 20, 240, 255, 30],
        [20, 220, 20, 255, 10],
      ]),
      3,
    )
    expect(palette).toHaveLength(3)
    // Buckets average their pixels, so compare by dominant channel, not exact hex.
    expect(parseInt(palette[0].slice(1, 3), 16)).toBeGreaterThan(200)
    expect(parseInt(palette[1].slice(5, 7), 16)).toBeGreaterThan(200)
  })

  // Transparent pixels carry no visible colour; counting them would make the
  // palette of a PNG with a transparent border come out black.
  it('ignores transparent pixels', () => {
    const palette = extractPalette(pixels([[0, 0, 0, 0, 90], [240, 20, 20, 255, 10]]), 3)
    expect(palette).toHaveLength(1)
  })

  it('merges near-identical shades into a single colour', () => {
    expect(extractPalette(pixels([[240, 20, 20, 255, 50], [236, 24, 18, 255, 50]]), 3)).toHaveLength(1)
  })

  it('never returns more colours than requested', () => {
    const palette = extractPalette(
      pixels([
        [255, 0, 0, 255, 10],
        [0, 255, 0, 255, 10],
        [0, 0, 255, 255, 10],
        [255, 255, 0, 255, 10],
      ]),
      2,
    )
    expect(palette).toHaveLength(2)
  })

  // A call to action covers a hundredth of the screenshot and is what gives the
  // brand away: it must not lose its place to the fifth shade of grey.
  it('keeps a seat for a small but lively colour', () => {
    const greys = [255, 200, 150, 100, 50].map((v): [number, number, number, number, number] => [v, v, v, 255, 1000])
    const palette = extractPalette(pixels([...greys, [109, 40, 217, 255, 30], [0, 0, 0, 255, 900]]), 6)
    expect(palette).toHaveLength(6)
    expect(pickBrandColors(palette)).toEqual(['#6d28d9'])
    // Still ordered by presence, so the accent goes last.
    expect(palette.at(-1)).toBe('#6d28d9')
  })

  it('ignores the stray pixels of a blurred edge', () => {
    expect(extractPalette(pixels([[255, 255, 255, 255, 9990], [109, 40, 217, 255, 5], [0, 0, 0, 255, 500]]), 2)).toEqual(['#ffffff', '#000000'])
  })

  it('returns an empty palette for an empty or fully transparent image', () => {
    expect(extractPalette(new Uint8ClampedArray(), 3)).toEqual([])
    expect(extractPalette(pixels([[0, 0, 0, 0, 20]]), 3)).toEqual([])
  })
})

describe('pickBrandColors', () => {
  // A screenshot is mostly UI chrome; the brand lives in the few vivid pixels.
  // Ranked by chroma, not HSL saturation, which overrates pastels: a pale lilac
  // scores higher saturation than an intense red, yet the red reads more vivid.
  it('drops neutrals and keeps the vivid colours, most vivid first', () => {
    expect(pickBrandColors(['#ffffff', '#1f2937', '#a78bfa', '#ef4444'])).toEqual(['#ef4444', '#a78bfa'])
  })

  it('returns nothing for a greyscale screenshot', () => {
    expect(pickBrandColors(['#ffffff', '#111111', '#808080'])).toEqual([])
  })

  // Near-black navy is technically saturated but reads as a neutral backdrop.
  it('ignores colours too dark or too light to carry a hue', () => {
    expect(pickBrandColors(['#050814', '#fdfcff'])).toEqual([])
  })
})

describe('analysePalette', () => {
  it('reads a dark interface as dark', () => {
    const analysis = analysePalette(['#0f0f10', '#22d3ee'])
    expect(analysis.tone).toBe('dark')
    expect(analysis.brand).toEqual(['#22d3ee'])
  })

  it('reads a light interface as light', () => {
    expect(analysePalette(['#fafafa', '#6d28d9']).tone).toBe('light')
  })

  it('flags a screenshot with no brand colour as muted', () => {
    expect(analysePalette(['#ffffff', '#e5e7eb']).vivid).toBe(false)
    expect(analysePalette(['#ffffff', '#6d28d9']).vivid).toBe(true)
  })
})

describe('colour picker conversions', () => {
  it('goes from hex to HSV and back without losing the colour', () => {
    for (const hex of ['#000000', '#ffffff', '#ff0000', '#22d3ee', '#7b2eff', '#facc15', '#18181b', '#7f7f7f']) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex)
    }
  })

  it('places the primary hues where they belong', () => {
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 })
    expect(hexToHsv('#00ff00').h).toBe(120)
    expect(hexToHsv('#0000ff').h).toBe(240)
  })
})
