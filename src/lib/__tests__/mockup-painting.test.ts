import { describe, it, expect } from 'vitest'
import { BAND_STOPS_AT, bands, glows, mesh, paintingFallback } from '../mockup/painting'

describe('painting builders', () => {
  it('keep the stops of a ramp after its shape', () => {
    const painting = bands([['#000000', 0.1], ['#ffffff', 0.9]], { bend: 0.2 })
    expect(painting.colors).toEqual(['#000000', '#ffffff'])
    expect(painting.params.slice(BAND_STOPS_AT)).toEqual([0.1, 0.9])
    expect(painting.params[1]).toBe(0.2)
  })

  it('put the flat colour of the glows first', () => {
    const painting = glows('#101010', [{ color: '#ff0000', x: 0, y: 0, rx: 1, ry: 1 }])
    expect(painting.colors).toEqual(['#101010', '#ff0000'])
    expect(painting.params).toHaveLength(6)
  })
})

// Browsers without WebGL see this instead of the painting.
describe('paintingFallback', () => {
  it('draws every program with colours of the painting only', () => {
    const colors = ['#112233', '#445566', '#778899']
    const paintings = [
      bands(colors.map((c, i) => [c, i / 2])),
      glows(colors[0], [{ color: colors[1], x: 0, y: 0, rx: 1, ry: 1 }]),
      mesh(colors.map((c) => [c, 0, 0])),
      { program: 'silk' as const, colors, params: [] },
    ]
    for (const painting of paintings) {
      const css = paintingFallback(painting)
      expect(css).toContain('gradient(')
      expect(css).not.toContain('NaN')
      expect((css.match(/#[0-9a-f]{6}/g) ?? []).every((hex) => colors.includes(hex))).toBe(true)
    }
  })

  it('is a flat colour when there is nothing to blend', () => {
    expect(paintingFallback({ program: 'silk', colors: ['#112233'], params: [] })).toBe('#112233')
  })
})
