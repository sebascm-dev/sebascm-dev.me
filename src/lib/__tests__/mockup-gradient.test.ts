import { describe, it, expect } from 'vitest'
import { BACKGROUND_CATEGORIES, findBackground } from '../mockup/catalog'
import { CUSTOM_GRADIENT_ID, GRADIENT_KINDS, gradientFrom, gradientPainting, growColors, moveColor, nextAngle, wheelPoint, wheelTint } from '../mockup/gradient'
import { PAINT_LIMITS, paintingFallback } from '../mockup/painting'
import { hexToHsl, hslToHex } from '../mockup/palette'
import { backgroundSort, currentBackground } from '../mockup/render'
import { DEFAULT_MOCKUP_STATE } from '../mockup/state'

const SIZE = { width: 1600, height: 900 }
const COLORS = ['#ff6432', '#ff0065', '#7b2eff', '#22d3ee']

describe('gradientPainting', () => {
  it('fits every kind and number of colours in what a program receives', () => {
    for (const { id } of GRADIENT_KINDS) {
      for (const count of [2, 3, 4]) {
        const { colors, params } = gradientPainting({ kind: id, angle: 40, colors: COLORS.slice(0, count) }, SIZE)
        expect(colors.length).toBeLessThanOrEqual(PAINT_LIMITS.colors)
        expect(params.length).toBeLessThanOrEqual(PAINT_LIMITS.params)
        expect(params.every(Number.isFinite), `${id} ${count}`).toBe(true)
        for (const color of COLORS.slice(0, count)) expect(colors).toContain(color)
      }
    }
  })

  // The first colour has to be where the angle says whatever the program.
  it('starts from the same side in every kind that has one', () => {
    const [x, y] = gradientPainting({ kind: 'spot', angle: 45, colors: COLORS.slice(0, 2) }, SIZE).params
    expect([x, y]).toEqual([expect.closeTo(-0.5), expect.closeTo(-0.5)])
    const blend = gradientPainting({ kind: 'blend', angle: 45, colors: COLORS.slice(0, 3) }, SIZE).params
    expect(Math.sign(blend[0])).toBe(-1)
    expect(Math.sign(blend[1])).toBe(-1)
  })

  it('has a stand-in in CSS', () => {
    expect(paintingFallback(gradientPainting({ kind: 'linear', angle: 40, colors: COLORS.slice(0, 2) }, SIZE))).toMatch(/^linear-gradient\(140deg/)
  })
})

describe('gradientFrom', () => {
  it('reads the colours and the angle of the default background', () => {
    expect(gradientFrom(findBackground('gradient-sunset')!)).toEqual(DEFAULT_MOCKUP_STATE.customGradient)
  })

  it('opens every gradient of the catalogue', () => {
    for (const preset of BACKGROUND_CATEGORIES.find((c) => c.id === 'gradient')!.presets) {
      const gradient = gradientFrom(preset)!
      expect(gradient.colors.length, preset.label).toBeGreaterThanOrEqual(2)
      expect(gradient.colors.length, preset.label).toBeLessThanOrEqual(4)
    }
  })

  it('has nothing to say of a single colour or a picture', () => {
    expect(gradientFrom({ css: '#ffffff' })).toBeNull()
    expect(gradientFrom(findBackground('glass-1')!)).toBeNull()
  })
})

describe('nextAngle', () => {
  it('goes through the eight directions from wherever it is', () => {
    expect(nextAngle(40)).toBe(0)
    expect(nextAngle(0)).toBe(315)
    expect(nextAngle(45)).toBe(0)
    let angle = 45
    for (let i = 0; i < 8; i++) angle = nextAngle(angle)
    expect(angle).toBe(45)
  })
})

describe('the wheel', () => {
  it('takes a colour to a place and back', () => {
    for (const hex of COLORS) {
      const color = hexToHsl(hex)
      const tint = wheelTint(wheelPoint(color).x, wheelPoint(color).y)
      expect(hslToHex({ ...color, ...tint })).toBe(hex)
    }
  })

  it('keeps black, white and greys', () => {
    for (const hex of ['#000000', '#ffffff', '#808080', '#0a0a0a']) expect(hslToHex(hexToHsl(hex))).toBe(hex)
  })

  it('stays on the edge outside of it', () => {
    expect(wheelTint(1, 0).s).toBe(1)
  })
})

describe('moveColor', () => {
  const from = COLORS.map(hexToHsl)

  it('turns the rest along, or leaves them alone', () => {
    const to = { h: from[0].h + 30, s: from[0].s }
    expect(moveColor(from, 0, to, true)[1].h).toBeCloseTo((from[1].h + 30) % 360)
    expect(moveColor(from, 0, to, false).slice(1)).toEqual(from.slice(1))
  })

  // Every step is measured from where the gesture began.
  it('undoes the way back even after running into the edge', () => {
    const there = moveColor(from, 0, { h: 200, s: 0 }, true)
    expect(there.every((c) => c.s <= 1 && c.s >= 0)).toBe(true)
    const back = moveColor(from, 0, from[0], true)
    back.forEach((color, i) => expect(color.h).toBeCloseTo(from[i].h))
  })
})

describe('growColors', () => {
  it('adds one between two neighbours, or past the last', () => {
    const from = ['#ff0000', '#ffff00'].map(hexToHsl)
    expect(growColors(from, 0).map((c) => Math.round(c.h))).toEqual([0, 30, 60])
    expect(growColors(from, 1).map((c) => Math.round(c.h))).toEqual([0, 60, 100])
  })

  it('goes the short way round the wheel', () => {
    expect(growColors([hexToHsl('#ff0055'), hexToHsl('#ff5500')], 0)[1].h).toBeCloseTo(0, 0)
  })
})

describe('currentBackground', () => {
  it('knows the gradient made by hand', () => {
    const preset = currentBackground({ ...DEFAULT_MOCKUP_STATE, backgroundId: CUSTOM_GRADIENT_ID }, [])!
    expect(preset.painting?.colors).toEqual(DEFAULT_MOCKUP_STATE.customGradient.colors)
  })

  it('tells colours from pictures', () => {
    expect(['transparent', 'color', CUSTOM_GRADIENT_ID, 'gradient-sunset', 'magic-bands-1', 'glass-1', 'image'].map(backgroundSort)).toEqual(['none', 'color', 'color', 'color', 'color', 'image', 'image'])
  })
})
