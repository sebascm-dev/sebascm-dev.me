import { describe, it, expect } from 'vitest'
import { blend, hexToOklab, lightnessAndChroma, oklabToHex, shade, turnHue } from '../mockup/color'

describe('OKLab conversions', () => {
  it('goes from hex to OKLab and back without losing the colour', () => {
    for (const hex of ['#000000', '#ffffff', '#ff0000', '#22d3ee', '#7b2eff', '#facc15', '#18181b']) {
      expect(oklabToHex(hexToOklab(hex))).toBe(hex)
    }
  })

  it('measures greys as colourless', () => {
    expect(lightnessAndChroma('#808080').chroma).toBeLessThan(0.001)
    expect(lightnessAndChroma('#ff5a36').chroma).toBeGreaterThan(0.15)
  })
})

describe('shade', () => {
  it('moves the lightness where it is told', () => {
    for (const lightness of [0.14, 0.5, 0.92]) {
      expect(lightnessAndChroma(shade('#6d28d9', lightness)).lightness).toBeCloseTo(lightness, 1)
    }
  })

  // Clipping each channel on its own turns a light violet into pink.
  it('keeps the hue even where the full colour does not exist', () => {
    const hue = (hex: string) => {
      const [, a, b] = hexToOklab(hex)
      return Math.atan2(b, a)
    }
    expect(Math.abs(hue(shade('#6d28d9', 0.9)) - hue('#6d28d9'))).toBeLessThan(0.08)
  })

  it('leaves greys grey', () => {
    expect(lightnessAndChroma(shade('#808080', 0.8)).chroma).toBeLessThan(0.002)
  })
})

describe('turnHue and blend', () => {
  it('turns the hue and keeps the lightness', () => {
    const turned = turnHue('#ff5a36', 120)
    expect(turned).not.toBe('#ff5a36')
    expect(lightnessAndChroma(turned).lightness).toBeCloseTo(lightnessAndChroma('#ff5a36').lightness, 1)
  })

  it('blends from one end to the other', () => {
    expect(blend('#ff0000', '#0000ff', 0)).toBe('#ff0000')
    expect(blend('#ff0000', '#0000ff', 1)).toBe('#0000ff')
  })
})
