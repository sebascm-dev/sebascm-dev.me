import { describe, it, expect } from 'vitest'
import {
  CURVES,
  EMPHASES,
  MOCKUP_MOTIONS,
  PLAIN,
  STILL,
  TEXT_MOTIONS,
  TEXT_ORDERS,
  bezier,
  blendLooks,
  curvePath,
  ease,
  emphasisLook,
  inTurn,
  mockupLook,
  textLook,
  turnOf,
} from '../mockup'

const steps = Array.from({ length: 101 }, (_, i) => i / 100)

describe('curves', () => {
  it.each(CURVES.map((c) => c.id))('%s goes from its start to its end', (curve) => {
    expect(ease(curve, 0)).toBe(0)
    expect(ease(curve, 1)).toBe(1)
    expect(ease(curve, -1)).toBe(0)
    expect(ease(curve, 2)).toBe(1)
    // No jump as it arrives.
    expect(ease(curve, 0.9999)).toBeCloseTo(1, 2)
    expect(ease(curve, 0.0001)).toBeCloseTo(0, 2)
  })

  it('only bounces with the one that bounces', () => {
    const most = (curve: (typeof CURVES)[number]['id']) => Math.max(...steps.map((p) => ease(curve, p)))
    expect(most('spring')).toBe(1)
    expect(most('glide')).toBe(1)
    expect(most('bounce')).toBeGreaterThan(1.05)
    expect(most('bounce')).toBeLessThan(1.1)
  })

  it('solves a Bézier curve', () => {
    expect(bezier([0.25, 0.25, 0.75, 0.75], 0.3)).toBeCloseTo(0.3, 4)
    expect(bezier([0.42, 0, 0.58, 1], 0.5)).toBeCloseTo(0.5, 4)
  })

  it('draws a curve from the lower left corner to the upper right one', () => {
    const path = curvePath('spring', { width: 40, height: 20 })
    expect(path.startsWith('M0 20L')).toBe(true)
    expect(path.endsWith('L40 0')).toBe(true)
  })
})

describe('taking turns', () => {
  it('starts with the first and ends with the last', () => {
    expect([0, 1, 2].map((i) => inTurn(0, i, 3, 0.3))).toEqual([0, 0, 0])
    expect([0, 1, 2].map((i) => inTurn(1, i, 3, 0.3)).every((p) => Math.abs(p - 1) < 1e-9)).toBe(true)
    const [first, second, third] = [0, 1, 2].map((i) => inTurn(0.5, i, 3, 0.3))
    expect(first).toBeGreaterThan(second)
    expect(second).toBeGreaterThan(third)
  })

  it('goes at once without a wait', () => {
    expect(inTurn(0.4, 2, 3, 0)).toBeCloseTo(0.4)
  })

  it.each(TEXT_ORDERS.map((o) => o.id))('deals out every turn going %s', (order) => {
    const turns = Array.from({ length: 9 }, (_, i) => turnOf(order, i, 9))
    expect(Math.min(...turns)).toBe(0)
    expect(Math.max(...turns)).toBe(1)
    expect(turnOf(order, 0, 1)).toBe(0)
    // Always the same ones.
    expect(Array.from({ length: 9 }, (_, i) => turnOf(order, i, 9))).toEqual(turns)
  })

  it('goes out from the middle', () => {
    expect(turnOf('center', 4, 9)).toBe(0)
    expect(turnOf('center', 0, 9)).toBe(1)
    expect(turnOf('center', 8, 9)).toBe(1)
    expect(turnOf('backward', 8, 9)).toBe(0)
  })
})

describe('entrances of the mockup', () => {
  it.each(MOCKUP_MOTIONS.map((m) => [m.id, m.curve] as const))('%s ends with the mockup as it was', (id, curve) => {
    expect(mockupLook(id, curve, 1)).toBe(STILL)
    expect(mockupLook(id, curve, 0)).not.toEqual(STILL)
    for (const p of steps) {
      const { opacity, blur, wipe, scale } = mockupLook(id, curve, p)
      expect(opacity).toBeGreaterThanOrEqual(0)
      expect(opacity).toBeLessThanOrEqual(1)
      expect(wipe).toBeGreaterThanOrEqual(0)
      expect(wipe).toBeLessThanOrEqual(1)
      expect(blur).toBeGreaterThanOrEqual(0)
      expect(scale).toBeGreaterThan(0)
    }
  })
})

describe('text', () => {
  it.each(TEXT_MOTIONS.map((m) => m.id))('%s starts out of sight and ends as it was', (id) => {
    const start = textLook(id, 0, 3)
    expect(start.opacity === 0 || start.wipe === 0).toBe(true)
    expect(textLook(id, 1, 3)).toBe(PLAIN)
  })

  it('throws each letter its own way, always the same', () => {
    const [a, b] = [textLook('scatter', 0, 1), textLook('scatter', 0, 2)]
    expect(a).not.toEqual(b)
    expect(textLook('scatter', 0, 1)).toEqual(a)
  })

  it.each(EMPHASES.map((e) => e.id))('%s comes back to where it was after going round', (id) => {
    const at = (turns: number) => emphasisLook(id, { turns, through: 0.5, amount: 25, index: 0, unit: 'letter' })
    const { opacity, scale, y } = at(0)
    if (id !== 'twinkle') {
      expect(at(1).opacity).toBeCloseTo(opacity)
      expect(at(1).scale).toBeCloseTo(scale)
      expect(at(1).y).toBeCloseTo(y)
    }
    for (const p of steps) {
      expect(at(p).opacity).toBeGreaterThanOrEqual(0)
      expect(at(p).opacity).toBeLessThanOrEqual(1)
    }
  })

  it('does nothing with no strength', () => {
    for (const { id } of EMPHASES) {
      const look = emphasisLook(id, { turns: 0.3, through: 0.4, amount: 0, index: 2, unit: 'letter' })
      expect({ ...look, y: look.y || 0 }).toEqual(PLAIN)
    }
  })

  it('does two things at once', () => {
    const look = blendLooks({ ...PLAIN, opacity: 0.5, x: 1, scale: 2 }, { ...PLAIN, opacity: 0.5, x: 2, scale: 2, wipe: 0.3 })
    expect(look).toEqual({ ...PLAIN, opacity: 0.25, x: 3, scale: 4, wipe: 0.3 })
  })
})
