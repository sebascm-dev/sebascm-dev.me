import { describe, expect, it } from 'vitest'
import { spacingGuides, textOutline, type Box, type TextPosition } from '@/lib/mockup'

const canvas = { width: 1000, height: 800 }
const margin = 96

/** A text of 200 px and a mockup of 400 px that share the canvas out evenly. */
const SCENES: Record<TextPosition, { text: Box; mockup: Box }> = {
  left: { text: { left: 96, top: 350, width: 200, height: 100 }, mockup: { left: 448, top: 250, width: 400, height: 300 } },
  right: { text: { left: 704, top: 350, width: 200, height: 100 }, mockup: { left: 152, top: 250, width: 400, height: 300 } },
  top: { text: { left: 350, top: 96, width: 300, height: 100 }, mockup: { left: 300, top: 298, width: 400, height: 400 } },
  bottom: { text: { left: 350, top: 604, width: 300, height: 100 }, mockup: { left: 300, top: 102, width: 400, height: 400 } },
}
const SIDES = Object.keys(SCENES) as TextPosition[]
const still = { x: 0, y: 0 }
const measure = (side: TextPosition, change: Partial<Parameters<typeof spacingGuides>[0]> = {}) => spacingGuides({ side, canvas, margin, ...SCENES[side], away: still, even: true, ...change })
const byId = (guides: ReturnType<typeof spacingGuides>) => Object.fromEntries(guides.map((guide) => [guide.id, guide]))

describe('textOutline', () => {
  it('goes from margin to margin when the text is over or under the mockup', () => {
    for (const side of ['top', 'bottom'] as const) {
      const { text } = SCENES[side]
      expect(textOutline(text, canvas, { side, margin, full: true })).toEqual({ left: 81, width: 838, top: text.top - 15, height: 130, radius: expect.closeTo(18) })
    }
  })

  it('takes the whole height next to the mockup only when the text is alone', () => {
    const { text } = SCENES.left
    const across = { left: 81, width: 230, radius: expect.closeTo(18) }
    expect(textOutline(text, canvas, { side: 'left', margin, full: true })).toEqual({ ...across, top: 81, height: 638 })
    expect(textOutline(text, canvas, { side: 'left', margin, full: false })).toEqual({ ...across, top: 335, height: 130 })
  })
})

describe('spacingGuides', () => {
  it.each(SIDES)('measures the gap and the edge with the text at the %s', (side) => {
    const { text, mockup } = SCENES[side]
    const beside = side === 'left' || side === 'right'
    const { gap, edge, middle } = byId(measure(side))
    const [start, size] = beside ? (['left', 'width'] as const) : (['top', 'height'] as const)
    const before = side === 'left' || side === 'top'
    const between = before ? [text[start] + text[size], mockup[start]] : [mockup[start] + mockup[size], text[start]]
    const outside = before ? [mockup[start] + mockup[size], canvas[size]] : [0, mockup[start]]
    expect(gap).toMatchObject({ tone: 'right', axis: beside ? 'x' : 'y', [start]: between[0], length: between[1] - between[0] })
    expect(edge).toMatchObject({ tone: 'right', [start]: outside[0], length: outside[1] - outside[0] })
    expect(gap.length).toBe(edge.length)
    expect(middle).toBeUndefined()
  })

  it.each(SIDES)('says that the mockup is out of place, and by how much it is off its middle, at the %s', (side) => {
    const beside = side === 'left' || side === 'right'
    const { mockup } = SCENES[side]
    const away = { x: 30, y: -5 }
    const moved = { ...mockup, left: mockup.left + away.x, top: mockup.top + away.y }
    const { gap, edge, middle } = byId(measure(side, { mockup: moved, away }))
    expect([gap.tone, edge.tone, middle.tone]).toEqual(['off', 'off', 'off'])
    expect(middle).toMatchObject({ axis: beside ? 'y' : 'x', length: beside ? 5 : 30 })
    const now = beside ? moved.top + moved.height / 2 : moved.left + moved.width / 2
    expect(middle[beside ? 'top' : 'left']).toBe(beside ? now : now - 30)
  })

  it('only tells how far its middle is while the mockup slides across', () => {
    const guides = measure('left', { mockup: { ...SCENES.left.mockup, top: 290 }, away: { x: 0, y: 40 } })
    expect(guides.map((g) => g.id)).toEqual(['middle'])
  })

  it('turns red when the mockup gets into the margin, whatever the gap', () => {
    for (const even of [true, false]) {
      const { edge } = byId(measure('left', { mockup: { ...SCENES.left.mockup, left: 560 }, away: { x: 112, y: 0 }, even }))
      expect(edge).toMatchObject({ tone: 'tight', left: 960, length: 40 })
    }
  })

  it('says nothing about a gap that was chosen by hand', () => {
    expect(measure('left', { even: false })).toEqual([])
  })

  it('leaves out what does not fit between the text and the mockup', () => {
    const guides = measure('left', { mockup: { ...SCENES.left.mockup, left: 250 }, away: { x: -198, y: 0 } })
    expect(guides.map((g) => g.id)).toEqual(['edge'])
  })
})
