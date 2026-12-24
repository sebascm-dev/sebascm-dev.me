import { describe, expect, it } from 'vitest'
import { DEFAULT_FRAMING, MAX_FRAMING_ZOOM, findDevice, moveFraming, picturePlace, screenAspect, visibleArea, wholeZoom, zoomFraming } from '../mockup'

/** A web page on the screen of a phone, and the other way round. */
const PAGE = 16 / 10
const PHONE = 402 / 874

describe('picturePlace', () => {
  it('fills the screen from its top by default', () => {
    const place = picturePlace(DEFAULT_FRAMING, PAGE, PHONE)
    expect(place.height).toBe(100)
    expect(place.top).toBeCloseTo(0, 5)
    // As much out of sight on one side as on the other.
    expect(place.left).toBeCloseTo((100 - place.width) / 2, 5)
    expect(place.width * PHONE).toBeCloseTo(100 * PAGE, 5)
  })

  it('keeps the shape of the picture at any zoom', () => {
    for (const zoom of [40, 100, 230]) {
      const { width, height } = picturePlace({ zoom, x: 0, y: 0 }, PAGE, PHONE)
      expect((width / height) * PHONE).toBeCloseTo(PAGE, 5)
    }
  })

  it('leaves what does not reach the edges in the middle', () => {
    const place = picturePlace({ zoom: wholeZoom(PAGE, PHONE), x: 0, y: 0 }, PAGE, PHONE)
    expect(place.width).toBeCloseTo(100, 5)
    expect(place.left).toBeCloseTo(0, 5)
    expect(place.top).toBeCloseTo((100 - place.height) / 2, 5)
    expect(place.top).toBeGreaterThan(0)
  })
})

describe('visibleArea', () => {
  it('is the whole picture when it is all in sight', () => {
    const area = visibleArea({ zoom: wholeZoom(PAGE, PHONE), x: 50, y: 0 }, PAGE, PHONE)
    for (const [value, expected] of [[area.left, 0], [area.top, 0], [area.width, 100], [area.height, 100]]) expect(value).toBeCloseTo(expected, 4)
  })

  it('has the shape of the screen while the picture fills it', () => {
    for (const framing of [DEFAULT_FRAMING, { zoom: 180, x: 20, y: 70 }]) {
      const { left, top, width, height } = visibleArea(framing, PAGE, PHONE)
      expect((width / height) * PAGE).toBeCloseTo(PHONE, 5)
      expect(Math.min(left, top)).toBeGreaterThanOrEqual(0)
      expect(Math.max(left + width, top + height)).toBeLessThanOrEqual(100.0001)
    }
  })
})

describe('moveFraming', () => {
  it('moves what shows as much as it is dragged', () => {
    const from = { zoom: 200, x: 40, y: 30 }
    const before = visibleArea(from, PAGE, PHONE)
    const after = visibleArea(moveFraming(from, 7, -5, PAGE, PHONE), PAGE, PHONE)
    expect(after.left - before.left).toBeCloseTo(7, 5)
    expect(after.top - before.top).toBeCloseTo(-5, 5)
  })

  it('stops at the edges, and stays put where there is nothing else to see', () => {
    expect(moveFraming(DEFAULT_FRAMING, 500, 40, PAGE, PHONE)).toEqual({ zoom: 100, x: 100, y: 0 })
    expect(moveFraming(DEFAULT_FRAMING, -500, 0, PAGE, PHONE).x).toBe(0)
  })
})

describe('zoomFraming', () => {
  it('goes from the whole picture to its limit', () => {
    expect(zoomFraming(DEFAULT_FRAMING, 1, PAGE, PHONE).zoom).toBeCloseTo(wholeZoom(PAGE, PHONE), 5)
    expect(zoomFraming(DEFAULT_FRAMING, 9000, PAGE, PHONE).zoom).toBe(MAX_FRAMING_ZOOM)
  })
})

describe('screenAspect', () => {
  it('is the one of the device, also on its side', () => {
    expect(screenAspect(findDevice('iphone-18-pro'))).toBeCloseTo(PHONE, 5)
    expect(screenAspect(findDevice('iphone-18-pro'), { landscape: true })).toBeCloseTo(1 / PHONE, 5)
  })

  it('is the one chosen for a window, and none for what takes the shape of the picture', () => {
    expect(screenAspect(findDevice('browser'), { ratio: '4:3' })).toBeCloseTo(4 / 3, 5)
    expect(screenAspect(findDevice('browser'), { ratio: 'auto' })).toBeNull()
    expect(screenAspect(findDevice('screenshot'))).toBeNull()
  })
})
