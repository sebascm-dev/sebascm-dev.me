import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MOCKUP_STATE, SHAPE_COMPOSITIONS, SHAPE_SETS, createRandom, placeShapes, shapeBlur, shapePicture, shapeReach, shapesFor, shuffleShapes, swapShape, type MockupState } from '../mockup'

const state = (patch: Partial<MockupState> = {}): MockupState => ({ ...DEFAULT_MOCKUP_STATE, sceneId: 'shapes', ...patch })
const names = (s: MockupState) => [...placeShapes(s)].sort((a, b) => a.slot - b.slot).map((p) => p.piece.id)

describe('shape sets', () => {
  it('has a picture and a miniature of every piece', () => {
    for (const { id, pieces } of SHAPE_SETS) {
      for (const piece of pieces) {
        for (const mini of [false, true]) expect(existsSync(join(process.cwd(), 'public', shapePicture(id, piece.id, mini))), `${id}-${piece.id}`).toBe(true)
      }
    }
  })

  // A composition holds places in the set, so all of them need the same amount.
  it('gives every set the same number of pieces', () => {
    expect(new Set(SHAPE_SETS.map((s) => s.pieces.length)).size).toBe(1)
  })
})

describe('compositions', () => {
  it('shows different pieces, some in front of the mockup and some behind', () => {
    for (const composition of SHAPE_COMPOSITIONS) {
      expect(new Set(composition.map((p) => p.piece)).size).toBe(composition.length)
      expect(composition.some((p) => p.depth > 0)).toBe(true)
      expect(composition.some((p) => p.depth < 0)).toBe(true)
    }
  })

  it('leaves the middle of the canvas free', () => {
    for (const { x, y, size } of SHAPE_COMPOSITIONS.flat()) {
      expect(Math.abs(x - 50) + size * 0.2 > 25 || Math.abs(y - 50) > 25, `${x}, ${y}`).toBe(true)
    }
  })

  it('draws them from the furthest to the nearest', () => {
    const depths = placeShapes(state()).map((p) => p.depth)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
  })

  it('wraps around, so the arrows and old documents can go past the last one', () => {
    expect(placeShapes(state({ shapesComposition: SHAPE_COMPOSITIONS.length }))).toEqual(placeShapes(state()))
    expect(placeShapes(state({ shapesComposition: -1 }))).toEqual(placeShapes(state({ shapesComposition: SHAPE_COMPOSITIONS.length - 1 })))
  })
})

describe('swapping pieces', () => {
  it('changes only the one that was tapped', () => {
    const before = state()
    const after = state(swapShape(before, 2))
    const [old, now] = [names(before), names(after)]
    expect(now[2]).not.toBe(old[2])
    expect(now.filter((_, i) => i !== 2)).toEqual(old.filter((_, i) => i !== 2))
  })

  it('goes through the whole set and back to the first', () => {
    let current = state()
    const seen = new Set<string>()
    SHAPE_SETS[0].pieces.forEach(() => {
      seen.add(names(current)[0])
      current = state(swapShape(current, 0))
    })
    expect(seen.size).toBe(SHAPE_SETS[0].pieces.length)
    expect(names(current)).toEqual(names(state()))
  })

  it('keeps the same places when the set changes', () => {
    const swapped = state(swapShape(state(), 1))
    const index = (s: MockupState) => names(s).map((id) => SHAPE_SETS.find((set) => set.id === s.shapesSet)!.pieces.findIndex((p) => p.id === id))
    expect(index({ ...swapped, shapesSet: 'chrome' })).toEqual(index(swapped))
  })
})

describe('shuffleShapes', () => {
  it('always changes the composition and never repeats a piece', () => {
    const random = createRandom(3)
    let current = state()
    for (let i = 0; i < 60; i++) {
      const patch = shuffleShapes(current, random)
      expect(patch.shapesComposition).not.toBe(current.shapesComposition)
      expect(SHAPE_COMPOSITIONS[patch.shapesComposition]).toBeDefined()
      current = state(patch)
      expect(new Set(names(current)).size).toBe(names(current).length)
    }
  })
})

describe('size and focus', () => {
  it('takes about the same part of the canvas in any format', () => {
    expect(shapeReach(1920, 1080)).toBeCloseTo(shapeReach(1080, 1920))
  })

  it('keeps sharp what is next to the mockup and blurs the rest with distance', () => {
    expect(shapeBlur(0.1)).toBe(0)
    expect(shapeBlur(-0.1)).toBe(0)
    expect(shapeBlur(0.9)).toBeGreaterThan(shapeBlur(0.5))
    expect(shapeBlur(-0.6)).toBeCloseTo(shapeBlur(0.6))
  })
})

describe('shapesFor', () => {
  it('matches the colour of the screenshot', () => {
    expect(shapesFor('#2563eb')).toEqual({ shapesSet: 'glass', shapesHue: 0 })
    expect(shapesFor('#f97316')).toEqual({ shapesSet: 'inflated', shapesHue: 0 })
    expect(shapesFor('#ec4899')).toEqual({ shapesSet: 'tubes', shapesHue: 0 })
  })

  it('turns the nearest set towards the colours that have none', () => {
    const green = shapesFor('#22c55e')
    expect(Math.abs(green.shapesHue)).toBeGreaterThan(30)
    expect(Math.abs(green.shapesHue)).toBeLessThanOrEqual(180)
  })

  it('goes for chrome without a colour to follow', () => {
    expect(shapesFor(undefined)).toEqual({ shapesSet: 'chrome', shapesHue: 0 })
    expect(shapesFor('#777777').shapesSet).toBe('chrome')
  })
})
