import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MOCKUP_STATE,
  DEFAULT_WINDOW,
  DEVICE_COMBOS,
  TEMPLATES,
  WINDOW_RATIOS,
  addressParts,
  applyTemplate,
  browserBar,
  browserStyle,
  createDoc,
  findDevice,
  migrateWindowId,
  mockupAspect,
  restsOnEdge,
  reviveDoc,
  shadowModeFor,
  shadowModesFor,
  slotAspect,
  slotWidth,
  type MockupState,
} from '@/lib/mockup'

const browser = findDevice('browser')
const window = (patch: Partial<MockupState>): MockupState => ({ ...DEFAULT_MOCKUP_STATE, deviceId: 'browser', variantId: 'safari-light', ...patch })

describe('browser windows', () => {
  it('offers three browsers, light and dark', () => {
    expect(browser.variants.map((v) => v.id)).toEqual(['safari-light', 'chrome-light', 'arc-light', 'safari-dark', 'chrome-dark', 'arc-dark'])
    expect(browserStyle('chrome-dark')).toEqual({ browser: 'chrome', dark: true })
    expect(browserStyle('unknown')).toEqual({ browser: 'safari', dark: false })
  })

  it('adds the height of its bars to the page', () => {
    const page = 1 / mockupAspect(browser, 2, { ...DEFAULT_WINDOW, variantId: 'arc-light' })
    expect(page).toBe(0.5)
    const safari = 1 / mockupAspect(browser, 2, { ...DEFAULT_WINDOW, variantId: 'safari-light' })
    const chrome = 1 / mockupAspect(browser, 2, { ...DEFAULT_WINDOW, variantId: 'chrome-light' })
    expect(safari).toBeCloseTo(0.5 + browserBar('safari-light', 100))
    expect(chrome).toBeGreaterThan(safari)
  })

  it('grows its bars with the scale', () => {
    expect(browserBar('safari-dark', 200)).toBeCloseTo(2 * browserBar('safari-dark', 100))
    expect(slotAspect(window({ windowScale: 200 }), 0, 2)).toBeLessThan(slotAspect(window({}), 0, 2))
  })

  it('takes the shape of the page asked for, whatever the screenshot', () => {
    for (const { id, ratio } of WINDOW_RATIOS.filter((r) => r.ratio !== null)) {
      expect(slotAspect(window({ variantId: 'arc-dark', windowRatio: id }), 0, 3)).toBeCloseTo(ratio!)
    }
    expect(slotAspect(window({ variantId: 'arc-dark' }), 0, 3)).toBeCloseTo(3)
  })

  it('splits an address into what each bar shows', () => {
    expect(addressParts('https://www.sebascm-dev.com/proyectos?orden=fecha')).toEqual({ host: 'sebascm-dev.com', path: '/proyectos?orden=fecha' })
    expect(addressParts(' localhost:3000/ ')).toEqual({ host: 'localhost:3000', path: '' })
    expect(addressParts('')).toEqual({ host: '', path: '' })
  })

  it('trades the tight shadow for the one of the system, and back', () => {
    expect(shadowModesFor('browser').map((m) => m.id)).toEqual(['none', 'spread', 'realistic', 'adaptive'])
    expect(shadowModesFor('phone').map((m) => m.id)).toEqual(['none', 'spread', 'hug', 'adaptive'])
    expect(shadowModeFor('browser', 'hug')).toBe('realistic')
    expect(shadowModeFor('screenshot', 'realistic')).toBe('hug')
    expect(shadowModeFor('browser', 'adaptive')).toBe('adaptive')
  })

  it('opens the slides saved with the first two windows', () => {
    expect(migrateWindowId('light')).toBe('safari-light')
    expect(migrateWindowId('chrome-dark')).toBe('chrome-dark')
    const doc = createDoc()
    const state = window({ variantId: 'dark', slotDevices: [{ deviceId: 'browser', variantId: 'light' }, null, { deviceId: 'iphone-16', variantId: 'black' }] })
    const [slide] = reviveDoc({ ...doc, slides: [{ ...doc.slides[0], state }] }).slides
    expect(slide.state.variantId).toBe('safari-dark')
    expect(slide.state.slotDevices).toEqual([{ deviceId: 'browser', variantId: 'safari-light' }, null, { deviceId: 'iphone-16', variantId: 'black' }])
  })

  it('names variants that exist in combos and templates', () => {
    const used = [...DEVICE_COMBOS.flatMap((c) => c.devices), ...TEMPLATES.map((t) => ({ deviceId: t.patch.deviceId!, variantId: t.patch.variantId! }))]
    for (const { deviceId, variantId } of used) expect(findDevice(deviceId).variants.map((v) => v.id), deviceId).toContain(variantId)
  })

  it('keeps the address when a template is applied', () => {
    expect(applyTemplate(window({ windowUrl: 'sebascm-dev.com' }), TEMPLATES[0]).windowUrl).toBe('sebascm-dev.com')
  })
})

describe('minimal desktop', () => {
  const resting: MockupState = { ...DEFAULT_MOCKUP_STATE, deviceId: 'minimal-desktop', variantId: 'default' }
  const text = applyTemplate(resting, TEMPLATES.find((t) => t.id === 'launch-top')!).texts

  it('stands on the lower edge unless a text is already there', () => {
    expect(restsOnEdge(resting, 0)).toBe(true)
    expect(restsOnEdge(DEFAULT_MOCKUP_STATE, 0)).toBe(false)
    expect(restsOnEdge({ ...resting, texts: text, textPosition: 'top' }, 0)).toBe(true)
    expect(restsOnEdge({ ...resting, texts: text, textPosition: 'bottom' }, 0)).toBe(false)
    expect(restsOnEdge({ ...resting, texts: text, textPosition: 'bottom', hideText: true }, 0)).toBe(true)
  })

  it('keeps its width however long the page is', () => {
    expect(slotWidth(resting, 0, 0.2)).toBe(82)
    expect(slotWidth({ ...resting, zoom: 50 }, 0, 0.2)).toBe(41)
    expect(slotWidth(DEFAULT_MOCKUP_STATE, 0, 0.2)).toBeLessThan(20)
  })
})
