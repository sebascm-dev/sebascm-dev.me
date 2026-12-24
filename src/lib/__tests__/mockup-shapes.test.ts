import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_MOCKUP_STATE, SHAPE_COMPOSITIONS, SHAPE_SETS, composeShapes, createRandom, placeShapes, putShape, shapeBlur, shapePicture, shapeReach, shapeSpread, shapeView, shapesFor, shuffleShapes, type MockupState } from '../mockup'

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
  it('gives every set twelve different pieces', () => {
    for (const { pieces } of SHAPE_SETS) expect(new Set(pieces.map((p) => p.id)).size).toBe(12)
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

describe('choosing a piece', () => {
  it('changes only the one that was tapped, for any of the set', () => {
    const old = names(state())
    SHAPE_SETS[0].pieces.forEach((piece, i) => {
      const now = names(state(putShape(state(), 2, i)))
      expect(now[2]).toBe(piece.id)
      expect(now.filter((_, slot) => slot !== 2)).toEqual(old.filter((_, slot) => slot !== 2))
    })
  })

  it('keeps the same places when the set changes', () => {
    const swapped = state(putShape(state(), 1, 4))
    const index = (s: MockupState) => names(s).map((id) => SHAPE_SETS.find((set) => set.id === s.shapesSet)!.pieces.findIndex((p) => p.id === id))
    expect(index({ ...swapped, shapesSet: 'chrome' })).toEqual(index(swapped))
  })
})

describe('composeShapes', () => {
  it('shows every composition with its own pieces until one is chosen', () => {
    SHAPE_COMPOSITIONS.forEach((composition, i) => {
      expect(names(state(composeShapes(state(), i)))).toEqual(composition.map((p) => SHAPE_SETS[0].pieces[p.piece].id))
    })
  })

  it('keeps the chosen pieces and fills the new places without repeating any', () => {
    const chosen = state({ shapesPieces: [5, 0, 4, 2] })
    const larger = state(composeShapes(chosen, 1))
    expect(names(larger)).toHaveLength(5)
    expect(names(larger).slice(0, 4)).toEqual(names(chosen))
    expect(new Set(names(larger)).size).toBe(5)
    expect(names(state(composeShapes(larger, 0)))).toEqual(names(chosen))
  })

  it('wraps around past the last one', () => {
    expect(composeShapes(state(), SHAPE_COMPOSITIONS.length).shapesComposition).toBe(0)
    expect(composeShapes(state(), -1).shapesComposition).toBe(SHAPE_COMPOSITIONS.length - 1)
  })
})

describe('shuffleShapes', () => {
  it('changes every piece, never repeats one and leaves the composition alone', () => {
    const random = createRandom(3)
    SHAPE_COMPOSITIONS.forEach((_, shapesComposition) => {
      let current = state({ shapesComposition })
      for (let i = 0; i < 60; i++) {
        const next = { ...current, ...shuffleShapes(current, random) }
        expect(next.shapesComposition).toBe(shapesComposition)
        const [old, now] = [names(current), names(next)]
        expect(new Set(now).size).toBe(now.length)
        now.forEach((piece, slot) => expect(piece).not.toBe(old[slot]))
        current = next
      }
    })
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

describe('around the mockup', () => {
  it('closes in on a narrow one, and goes to the edges without any', () => {
    const shown = { hasMockup: true, hideMockup: false }
    expect(shapeSpread(shown, 18)).toBeLessThan(shapeSpread(shown, 45))
    expect(shapeSpread(shown, 82)).toBe(1)
    expect(shapeSpread({ ...shown, hideMockup: true }, 18)).toBe(1)
  })

  it('is as composed until the camera moves', () => {
    for (const depth of [-0.8, 0, 0.8]) expect(shapeView(depth, 1)).toMatchObject({ scale: 1, opacity: 1 })
  })

  it('goes by faster the nearer it is', () => {
    const [far, near] = [shapeView(-0.6, 2), shapeView(0.6, 2)]
    expect(near.scale).toBeGreaterThan(far.scale)
    expect(near.slide).toBeGreaterThan(far.slide)
    expect(far.scale).toBeGreaterThan(1)
  })

  it('leaves the scene before its picture is seen too close', () => {
    const steps = [1, 2, 3, 4, 6].map((closer) => shapeView(0.4, closer).opacity)
    expect(steps).toEqual([...steps].sort((a, b) => b - a))
    expect(steps[0]).toBe(1)
    expect(steps.at(-1)).toBe(0)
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
