import { describe, expect, it } from 'vitest'
import { DEFAULT_MOCKUP_STATE, createText, finderFrame, finderPatch, offsetForFrame, type Anchors, type MockupState } from '../mockup'

const middle: Anchors = { canvas: { x: 0, y: 0 }, picture: { x: 0, y: 0 } }
/** A text on the left has sent the mockup a fifth of the canvas to the right. */
const beside: Anchors = { ...middle, canvas: { x: 0.2, y: 0 } }
const place = { ...DEFAULT_MOCKUP_STATE.home }

describe('the picture of the viewfinder', () => {
  const state: MockupState = { ...DEFAULT_MOCKUP_STATE, texts: [createText('Hola')], zoom: 320, offsetX: 40, offsetY: -12 }

  it('shows the mockup whole and by itself, wherever it is on the canvas', () => {
    expect(finderPatch(state)).toEqual({ zoom: 100, offsetX: 0, offsetY: 0, hideText: true })
    expect(finderPatch({ ...state, zoom: 60 }).zoom).toBe(60)
  })

  // Without the text, the page would come down to the edge of the canvas.
  it('keeps a text that a page stands over', () => {
    const page: MockupState = { ...state, deviceId: 'minimal-desktop', variantId: 'default', textPosition: 'bottom' }
    expect(finderPatch(page).hideText).toBe(false)
    expect(finderPatch({ ...page, textPosition: 'top' }).hideText).toBe(true)
  })
})

describe('its frame', () => {
  it('covers the picture until the mockup does not fit the canvas', () => {
    expect(finderFrame(place, middle)).toEqual({ size: 1, x: 0, y: 0 })
    expect(finderFrame({ ...place, zoom: 60 }, middle).size).toBe(1)
    expect(finderFrame({ ...place, zoom: 400 }, middle).size).toBe(0.25)
  })

  it('goes the other way than the mockup', () => {
    const { x, y } = finderFrame({ ...place, zoom: 200, offsetX: 40, offsetY: -20 }, middle)
    expect([x, y]).toEqual([-0.2, 0.1])
  })

  it('counts what the text has moved the mockup', () => {
    expect(finderFrame({ ...place, zoom: 200 }, beside).x).toBeCloseTo(-0.1)
  })

  it('takes the mockup to where it is dragged', () => {
    for (const anchors of [middle, beside]) {
      for (const zoom of [70, 100, 250, 600]) {
        const offset = offsetForFrame({ x: 0.12, y: -0.07 }, zoom, anchors)
        const frame = finderFrame({ ...place, zoom, ...offset }, anchors)
        expect(frame.x).toBeCloseTo(0.12, 4)
        expect(frame.y).toBeCloseTo(-0.07, 4)
      }
    }
  })

  it('does not lose the mockup', () => {
    expect(offsetForFrame({ x: 0.5, y: -0.5 }, 600, middle)).toEqual({ offsetX: -300, offsetY: 300 })
    expect(offsetForFrame({ x: 3, y: 0 }, 100, middle).offsetX).toBe(-60)
  })
})
