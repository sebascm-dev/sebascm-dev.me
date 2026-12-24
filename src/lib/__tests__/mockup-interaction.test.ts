import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MOCKUP_STATE,
  TEMPLATES,
  ZOOM_RANGE,
  applyCombo,
  applyDrag,
  applyLook,
  applyPinch,
  applyTemplate,
  applyWheel,
  createDoc,
  createSlide,
  DEVICE_COMBOS,
  groupPatch,
  isMoved,
  layoutsFor,
  lonePatch,
  placementOf,
  removeSlotDevice,
  reviveDoc,
  roundPlacement,
  setSlotDevice,
  strayOf,
  tidyPatch,
  zoomTo,
  type MockupState,
  type Placed,
  type Placement,
} from '../mockup'

const size = { width: 1000, height: 500 }
const flat: Placement = { zoom: 100, offsetX: 0, offsetY: 0, rotateX: 0, rotateY: 0, rotateZ: 0 }
const still: Placed = { ...flat, home: flat }
const wheel = (dx: number, dy: number, zooming = false) => ({ dx, dy, zooming })

describe('dragging', () => {
  // On a canvas a thousand px wide, whole percentages were steps of 10 px.
  it('follows the pointer closely', () => {
    expect(applyDrag('zoom', still, 3, 2, size)).toEqual({ offsetX: 0.3, offsetY: 0.4 })
    expect(applyDrag('tilt', still, 3, 0, size)).toEqual({ rotateX: 0, rotateY: 0.36 })
  })

  it('has no negative zeros, which the state would take for a change', () => {
    expect(Object.is(applyDrag('zoom', still, -0.01, 0, size).offsetX, 0)).toBe(true)
  })
})

describe('coming closer', () => {
  const place = { ...flat, zoom: 150, offsetX: 4, offsetY: 30 }
  const low: Placed = { ...place, home: place }

  it('keeps what is in the middle of the canvas there', () => {
    expect(zoomTo(low, 300)).toEqual({ zoom: 300, offsetX: 8, offsetY: 60 })
    expect(zoomTo({ ...still, offsetX: 10 }, 200)).toEqual({ zoom: 200, offsetX: 20, offsetY: 0 })
  })

  it('does not take a mockup out of its place, however many steps it takes', () => {
    let at = low
    for (const zoom of [163, 212.4, 371, 590, 97, 41, 150]) at = { ...at, ...roundPlacement(zoomTo(at, zoom)) }
    expect(isMoved(at)).toBe(false)
    expect(placementOf(at)).toEqual(place)
  })

  it('remembers how far it was from it', () => {
    const moved = { ...low, offsetX: 14 }
    expect(strayOf(moved)).toEqual({ offsetX: 10, offsetY: 0 })
    expect(strayOf({ ...moved, ...zoomTo(moved, 75) })).toEqual({ offsetX: 5, offsetY: 0 })
  })
})

describe('the wheel', () => {
  it('scrolls the mockup the way it would scroll a page', () => {
    expect(applyWheel('zoom', still, wheel(10, 5), size)).toEqual({ ...still, offsetX: -1, offsetY: -1 })
  })

  it('goes no further with a notch of a mouse than with a quick swipe', () => {
    expect(applyWheel('zoom', still, wheel(0, 100), size)).toEqual(applyWheel('zoom', still, wheel(0, 24), size))
  })

  it('adds up turns too slow to be seen one by one', () => {
    let at = still
    for (let i = 0; i < 10; i++) at = applyWheel('zoom', at, wheel(0.3, 0), size)
    expect(roundPlacement(at).offsetX).toBe(-0.3)
  })

  it('tilts instead of moving while that is what dragging does', () => {
    expect(applyWheel('tilt', still, wheel(0, -10), size)).toEqual({ ...still, rotateX: -2.4 })
    expect(applyWheel('tilt', still, wheel(-10, 0), size).rotateY).toBeCloseTo(1.2)
  })

  it('zooms with Ctrl or a pinch, and undoes it by turning back', () => {
    const near = applyWheel('zoom', still, wheel(0, -8, true), size)
    expect(near.zoom).toBeCloseTo(108.33, 1)
    expect(applyWheel('zoom', near, wheel(0, 8, true), size).zoom).toBeCloseTo(100)
    // In either mode: the angle is not what is being changed.
    expect(applyWheel('tilt', still, wheel(0, -8, true), size)).toEqual(near)
  })

  it('stops at the edges of the range, and leaves them at once', () => {
    let at = { ...still, zoom: 580 }
    for (let i = 0; i < 20; i++) at = applyWheel('zoom', at, wheel(0, -100, true), size)
    expect(at.zoom).toBe(ZOOM_RANGE.max)
    expect(applyWheel('zoom', at, wheel(0, 5, true), size).zoom).toBeLessThan(ZOOM_RANGE.max)
    // The closer, the longer the way to the ends of the mockup.
    for (let i = 0; i < 90; i++) at = applyWheel('zoom', at, wheel(0, 200), size)
    expect(at.offsetY).toBe(-360)
    let far = still
    for (let i = 0; i < 90; i++) far = applyWheel('zoom', far, wheel(0, 200), size)
    expect(far.offsetY).toBe(-60)
  })
})

describe('two fingers', () => {
  it('zoom as much as they part, and carry the mockup along', () => {
    expect(applyPinch({ ...still, zoom: 80 }, 1.5, 100, -50, size)).toEqual({ zoom: 120, offsetX: 10, offsetY: -10 })
  })

  it('stay in range', () => {
    expect(applyPinch(still, 40, 0, 0, size).zoom).toBe(ZOOM_RANGE.max)
    expect(applyPinch(still, 0.01, 0, 0, size).zoom).toBe(ZOOM_RANGE.min)
  })
})

describe('tidying up', () => {
  const moved = (state: MockupState): MockupState => ({ ...state, offsetX: state.offsetX + 7 })
  const tidied = (state: MockupState): MockupState => ({ ...state, ...tidyPatch(state) })

  it('starts with everything in its place', () => {
    expect(isMoved(DEFAULT_MOCKUP_STATE)).toBe(false)
    expect(isMoved(moved(DEFAULT_MOCKUP_STATE))).toBe(true)
  })

  it('leaves the zoom and the angle as they are', () => {
    const [, second] = layoutsFor('phone')
    const phone = { ...DEFAULT_MOCKUP_STATE, deviceId: 'iphone-18-pro', variantId: 'black', ...lonePatch(second) }
    const close = { ...phone, ...zoomTo(phone, second.zoom * 2), rotateY: 30 }
    expect(isMoved(close)).toBe(false)
    expect(tidied(moved(close))).toEqual(close)
  })

  it('goes back to the layout, the composition, the look or the template chosen last', () => {
    const [, second] = layoutsFor('phone')
    const phone = { ...DEFAULT_MOCKUP_STATE, deviceId: 'iphone-18-pro', variantId: 'black' }
    const look = { id: 'x', label: 'x', patch: { zoom: 87, rotateX: 10, rotateY: -20 } }
    const chosen: MockupState[] = [
      { ...phone, ...lonePatch(second) },
      { ...moved(phone), ...groupPatch(2, 'phone-open') },
      applyLook(phone, look),
      applyCombo(moved(phone), DEVICE_COMBOS[0]),
      ...TEMPLATES.map((template) => applyTemplate(phone, template)),
    ]
    for (const state of chosen) {
      expect(isMoved(state)).toBe(false)
      expect(isMoved(moved(state))).toBe(true)
      expect(placementOf(tidied(moved(state)))).toEqual(placementOf(state))
    }
    expect(placementOf(chosen[0])).toEqual(placementOf(second))
  })

  it('follows the device to the first place of its kind', () => {
    const laptop = { deviceId: 'macbook-pro-14', variantId: 'black' }
    const start = placementOf(layoutsFor('watch')[0])
    const watch = { deviceId: 'watch-ultra', variantId: 'natural' }
    const phone = setSlotDevice(DEFAULT_MOCKUP_STATE, 0, laptop)
    expect(isMoved(phone)).toBe(false)
    expect(placementOf(setSlotDevice(phone, 0, watch))).toEqual(start)
    // Moved by hand, it stays put; tidying it up takes it to that same place.
    const dragged = setSlotDevice(moved(phone), 0, watch)
    expect(placementOf(dragged)).toEqual(placementOf(moved(phone)))
    expect(dragged.home).toEqual(start)
    expect(isMoved(tidied(dragged))).toBe(false)
  })

  it('gives its place to the device that is left alone', () => {
    const pair = applyCombo(DEFAULT_MOCKUP_STATE, DEVICE_COMBOS[1])
    expect(isMoved(removeSlotDevice(pair, 0))).toBe(false)
  })

  it('takes a slide saved without a place for one that is in it', () => {
    const doc = createDoc(createSlide({ ...moved(DEFAULT_MOCKUP_STATE), zoom: 133 }))
    const { home, ...old } = doc.slides[0].state
    expect(home).toEqual(flat)
    const revived = reviveDoc({ ...doc, slides: [{ ...doc.slides[0], state: old as MockupState }] })
    expect(isMoved(revived.slides[0].state)).toBe(false)
    expect(revived.slides[0].state.home.zoom).toBe(133)
  })
})
