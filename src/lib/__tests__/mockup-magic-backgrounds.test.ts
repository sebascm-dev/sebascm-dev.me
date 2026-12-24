import { describe, it, expect } from 'vitest'
import { MAGIC_FAMILIES, averageColor, buildMagicBackgrounds, migrateMagicId } from '../mockup/magic-backgrounds'
import { hexToOklab, lightnessAndChroma } from '../mockup/color'
import { PAINT_LIMITS } from '../mockup/painting'
import { saturation } from '../mockup/palette'

const UI = ['#ffffff', '#f1f1f1', '#6d28d9', '#22c1a4']
const hue = (hex: string) => {
  const [, a, b] = hexToOklab(hex)
  return (Math.atan2(b, a) * 180) / Math.PI
}

describe('buildMagicBackgrounds', () => {
  it('returns nothing without a palette', () => {
    expect(buildMagicBackgrounds([])).toEqual([])
  })

  it('offers every colour of the screenshot and as many recipes as shots.so', () => {
    const count = (id: string) => buildMagicBackgrounds(UI).filter((b) => b.group === id).length
    expect(count('color')).toBe(UI.length)
    expect(count('aurora')).toBeGreaterThanOrEqual(22)
    expect(count('mesh')).toBeGreaterThanOrEqual(16)
    expect(count('texture')).toBeGreaterThanOrEqual(18)
  })

  it('numbers the backgrounds within their family', () => {
    for (const { id } of MAGIC_FAMILIES) {
      const family = buildMagicBackgrounds(UI).filter((b) => b.group === id)
      expect(family.every((b, i) => b.id === `magic-${id}-${i}`)).toBe(true)
    }
  })

  // The vivid colours are the point of Magic: they go before the white surface.
  it('starts the colours with the brand', () => {
    const colors = buildMagicBackgrounds(UI).filter((b) => b.group === 'color')
    expect(colors[0].css).toBe('#6d28d9')
    expect(colors.at(-1)!.css).toBe('#f1f1f1')
  })

  // With few colours to choose from, close neighbours keep them company.
  it('stays near the hues of the screenshot', () => {
    for (const { painting } of buildMagicBackgrounds(['#ffffff', '#6d28d9', '#7c3aed']).filter((b) => b.group === 'aurora')) {
      for (const hex of painting!.colors.filter((c) => lightnessAndChroma(c).chroma > 0.05)) {
        expect(Math.abs(hue(hex) - hue('#6d28d9'))).toBeLessThan(40)
      }
    }
  })

  // Regression: a black-and-white screenshot used to get an invented cyan.
  it('keeps a greyscale screenshot strictly greyscale', () => {
    for (const background of buildMagicBackgrounds(['#ffffff', '#1f1f1f', '#8a8a8a'])) {
      expect((background.painting?.colors ?? [background.css]).every((hex) => saturation(hex) < 0.05)).toBe(true)
    }
  })

  it('never asks a program for more than it can take', () => {
    for (let seed = 0; seed < 4; seed++) {
      for (const { painting } of buildMagicBackgrounds(UI, seed)) {
        if (!painting) continue
        expect(painting.colors.length).toBeLessThanOrEqual(PAINT_LIMITS.colors)
        expect(painting.params.length).toBeLessThanOrEqual(PAINT_LIMITS.params)
        expect(painting.params.every(Number.isFinite)).toBe(true)
      }
    }
  })

  // The looks need a contrasting option whatever the screenshot looks like.
  it('always offers both a dark and a light background', () => {
    for (const palette of [['#fafafa', '#e5e7eb'], ['#0a0a0a', '#1c1c1c'], ['#6d28d9']]) {
      const tones = buildMagicBackgrounds(palette).map((b) => b.tone)
      expect(tones).toContain('dark')
      expect(tones).toContain('light')
    }
  })

  it('gives another version of the same backgrounds for each seed', () => {
    const [first, second, again] = [0, 1, 1].map((seed) => buildMagicBackgrounds(UI, seed))
    expect(second.map((b) => b.id)).toEqual(first.map((b) => b.id))
    expect(second).toEqual(again)
    const changed = second.filter((b, i) => b.group !== 'color' && JSON.stringify(b.painting) !== JSON.stringify(first[i].painting))
    expect(changed).toHaveLength(second.filter((b) => b.group !== 'color').length)
  })
})

describe('averageColor', () => {
  it('sums a background up in one colour', () => {
    const [flat] = buildMagicBackgrounds(['#6d28d9'])
    expect(averageColor(flat)).toBe('#6d28d9')
    expect(averageColor({ id: 'x', label: 'x', css: 'linear-gradient(#000000, #ffffff)' })).toMatch(/^#[0-9a-f]{6}$/)
  })
})

describe('migrateMagicId', () => {
  it('turns the ids of the first version into ones that exist', () => {
    const known = buildMagicBackgrounds(['#ffffff', '#6d28d9', '#22c1a4', '#ff5a36']).map((b) => b.id)
    for (let i = 0; i < 21; i++) expect(known).toContain(migrateMagicId(`magic-${i}`))
  })

  it('leaves every other id alone', () => {
    for (const id of ['magic-aurora-3', 'gradient-sunset', 'image', 'color']) expect(migrateMagicId(id)).toBe(id)
  })
})
