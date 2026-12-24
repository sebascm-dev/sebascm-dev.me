import { describe, expect, it } from 'vitest'
import { BARE_FINISH, DEVICES, castsShadow, deviceArt, deviceArtUrl, findDevice, mockupAspect, wallpaperUrl, type DevicePreset } from '../mockup'
import { bevel, createPen, inset, smoothRect, smoothRects } from '../mockup/art/pen'

const DRAWN = DEVICES.filter((d) => d.screen)
const screenAspect = ({ screen }: DevicePreset) => screen!.width / screen!.height

/** Parses a drawing and checks that everything it points at exists. */
function readDrawing(markup: string): Document {
  expect(markup).not.toMatch(/NaN|undefined|Infinity/)
  const drawing = new DOMParser().parseFromString(markup, 'image/svg+xml')
  expect(drawing.querySelector('parsererror')).toBeNull()
  const ids = new Set([...drawing.querySelectorAll('[id]')].map((node) => node.id))
  const used = [...markup.matchAll(/(?:url\(#|href="#)([\w-]+)/g)].map((match) => match[1])
  expect(used.filter((id) => !ids.has(id))).toEqual([])
  return drawing
}

describe('device drawings', () => {
  it('covers every device with a screen of its own, and only those', () => {
    expect(DEVICES.filter((d) => !deviceArt(d)).map((d) => d.id)).toEqual(['screenshot', 'browser', 'minimal-desktop'])
  })

  it.each(DRAWN.map((d) => [d.id, d] as const))('draws every finish of %s', (_, device) => {
    for (const variant of device.variants) {
      const markup = deviceArt(device, variant.id)!.draw(variant)
      if (variant.id === BARE_FINISH && !markup) continue
      readDrawing(markup)
    }
  })

  it('gives the screenshot the shape of the screen, a little under the body', () => {
    for (const device of DRAWN) {
      const { height, picture } = deviceArt(device)!
      const seen = inset(picture, 1.5)
      expect(seen.width / seen.height, device.id).toBeCloseTo(screenAspect(device), 5)
      expect(seen.x, device.id).toBeGreaterThan(1.5)
      expect(seen.x * 2 + seen.width, device.id).toBeCloseTo(1000, 5)
      expect(seen.y + seen.height, device.id).toBeLessThan(height)
      expect(mockupAspect(device, 2), device.id).toBeCloseTo(1000 / height, 5)
    }
  })

  it('opens a hole where the screen is, before drawing the camera over it', () => {
    const phone = findDevice('iphone-18-pro')
    const drawing = readDrawing(deviceArt(phone)!.draw(phone.variants[0]))
    const cut = drawing.querySelector('mask path')!
    expect(cut.getAttribute('fill-rule')).toBe('evenodd')
    const body = drawing.querySelector('g[mask]')!
    expect(body.childElementCount).toBeGreaterThan(20)
    expect(body.nextElementSibling).not.toBeNull()
  })

  it('leaves the screen alone in the bare finish', () => {
    for (const device of DRAWN) {
      const art = deviceArt(device, BARE_FINISH)!
      expect(1000 / art.height, device.id).toBeCloseTo(screenAspect(device), 5)
      expect(art.picture, device.id).toEqual({ x: 0, y: 0, width: 1000, height: art.height })
    }
    const bare = (id: string) => deviceArt(findDevice(id), BARE_FINISH)!.draw(findDevice(id).variants[0])
    // What covers part of the screen stays: islands, notches and holes.
    for (const id of ['iphone-18-pro', 'iphone-14', 'pixel-11-pro', 'galaxy-z-fold-8', 'macbook-pro-14']) expect(bare(id), id).not.toBe('')
    for (const id of ['imac-24', 'ipad-pro-11', 'dell-xps-14', 'watch-ultra']) expect(bare(id), id).toBe('')
  })

  it('colours the band of a watch apart from its case', () => {
    const watch = findDevice('galaxy-watch-9')
    const silver = watch.variants.find((v) => v.id === 'silver')!
    const { draw } = deviceArt(watch)!
    expect(draw(silver)).not.toBe(draw({ ...silver, band: '#ff0000' }))
    expect(draw({ ...silver, band: undefined })).toBe(draw({ ...silver, band: silver.color }))
  })

  it('serves each drawing as an address, and nothing when there is nothing to draw', () => {
    const phone = findDevice('iphone-18-pro')
    const [glacier, burgundy] = phone.variants
    expect(deviceArtUrl(phone, glacier)).toMatch(/^data:image\/svg\+xml,/)
    expect(deviceArtUrl(phone, glacier)).toBe(deviceArtUrl(phone, glacier))
    expect(deviceArtUrl(phone, glacier)).not.toBe(deviceArtUrl(phone, burgundy))
    expect(deviceArtUrl(findDevice('imac-24'), { id: BARE_FINISH, label: 'Display', color: '#000000' })).toBe('')
    expect(deviceArtUrl(findDevice('screenshot'), findDevice('screenshot').variants[0])).toBe('')
  })
})

describe('wallpaperUrl', () => {
  const markup = (url: string) => decodeURIComponent(url.slice(url.indexOf(',') + 1))

  it('draws one for every finish, that tells it apart from the rest', () => {
    for (const device of DRAWN) {
      const finishes = device.variants.filter((v) => v.id !== BARE_FINISH)
      const urls = finishes.map((variant) => wallpaperUrl(device, variant))
      expect(new Set(urls).size, device.id).toBe(finishes.length)
      // Nothing the exporter may mistake for an address of its own.
      for (const url of urls) expect(url, device.id).not.toMatch(/['"\s]/)
      readDrawing(markup(urls[0]))
    }
  })

  it('goes from light to dark in the tones of the finish', () => {
    const phone = findDevice('iphone-18-pro')
    const shown = (id: string) => new Set(markup(wallpaperUrl(phone, phone.variants.find((v) => v.id === id)!)).match(/#[0-9a-f]{6}/g))
    const grey = (hex: string) => hex.slice(1, 3) === hex.slice(3, 5) && hex.slice(3, 5) === hex.slice(5, 7)
    expect([...shown('black')].every((hex) => parseInt(hex.slice(1, 3), 16) < 150)).toBe(true)
    expect([...shown('burgundy')].some(grey)).toBe(false)
    expect(shown('glacier').size).toBeGreaterThan(5)
  })
})

describe('castsShadow', () => {
  const shadowed = (id: string, variantId = 'any') => castsShadow(findDevice(id), variantId)

  it('suits slabs and windows, not what has a stand or a band', () => {
    for (const id of ['screenshot', 'browser', 'iphone-17', 'iphone-duo', 'ipad-air']) expect(shadowed(id), id).toBe(true)
    for (const id of ['macbook-air-m2', 'imac-24', 'watch-ultra', 'pixel-watch-5']) expect(shadowed(id), id).toBe(false)
  })

  it('suits any screen on its own', () => {
    for (const { id } of DRAWN) expect(shadowed(id, BARE_FINISH), id).toBe(true)
  })
})

describe('pen', () => {
  const box = { x: 0, y: 0, width: 100, height: 200 }

  it('shares what is repeated', () => {
    const pen = createPen()
    pen.draw(smoothRect(box, 10), { fill: '#fff' }).draw(smoothRect(box, 10), { fill: '#000' })
    const drawing = readDrawing(pen.toSvg(box))
    expect(drawing.querySelectorAll('defs path')).toHaveLength(1)
    expect(drawing.querySelectorAll('use')).toHaveLength(2)
  })

  it('keeps smooth corners inside the box, and never larger than it allows', () => {
    const numbers = [...smoothRect(box, 500).matchAll(/-?\d+(?:\.\d+)?/g)].map(([n]) => Number(n))
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...numbers)).toBeLessThanOrEqual(200)
  })

  it('bends metal with bands that go inwards', () => {
    const pen = createPen()
    bevel(pen, { shape: smoothRects(box, 20), depth: 8, color: '#cccccc', profile: [[0, -0.5], [1, 0.5]], span: [0, 200], corner: 20, steps: 4 })
    expect(readDrawing(pen.toSvg(box)).querySelectorAll('use')).toHaveLength(4)
  })
})
