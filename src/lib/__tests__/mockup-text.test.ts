import { describe, it, expect } from 'vitest'
import { DEFAULT_MOCKUP_STATE, TEXT_FONTS, TEXT_TEMPLATES, applyTextTemplate, createText, fontFamily, resizePatch, textReferenceWidth, textTemplatesFor } from '../mockup'

describe('text templates', () => {
  it('styles as many lines as it declares', () => {
    for (const template of TEXT_TEMPLATES) {
      expect(template.styles, template.id).toHaveLength(template.count)
      expect(template.samples, template.id).toHaveLength(template.count)
      expect(template.styles.every((s) => TEXT_FONTS.some((f) => f.id === s.fontId))).toBe(true)
    }
  })

  it('offers several templates for one, two and three lines', () => {
    for (const count of [1, 2, 3] as const) expect(textTemplatesFor(count).length).toBeGreaterThanOrEqual(4)
  })

  it('keeps what was already written and completes the missing lines', () => {
    const mine = createText('Mi título')
    const [template] = textTemplatesFor(2)
    const [first, second] = applyTextTemplate([mine], template)
    expect(first).toMatchObject({ id: mine.id, content: 'Mi título', fontId: template.styles[0].fontId })
    expect(second.content).toBe(template.samples[1])
  })

  it('gives every new line its own id', () => {
    expect(createText().id).not.toBe(createText().id)
  })

  it('falls back to the interface font for an unknown one', () => {
    expect(fontFamily('nope' as never)).toBe(fontFamily('inter'))
  })
})

describe('text on tall canvases', () => {
  it('keeps the canvas width as reference on landscape sizes', () => {
    expect(textReferenceWidth(1920, 1440)).toBeCloseTo(1920)
    expect(textReferenceWidth(1920, 1080)).toBe(1920)
  })

  it('grows with the height, up to one and a half times', () => {
    expect(textReferenceWidth(1080, 1350)).toBeGreaterThan(1080)
    expect(textReferenceWidth(1080, 4000)).toBe(1620)
  })

  it('moves side text above the mockup when the canvas turns portrait', () => {
    const state = { ...DEFAULT_MOCKUP_STATE, textPosition: 'left' as const }
    const portrait = { sizeId: 'custom', width: 1080, height: 1920 }
    const landscape = { sizeId: 'custom', width: 1920, height: 1080 }
    expect(resizePatch(state, portrait).textPosition).toBe('top')
    expect(resizePatch(state, landscape)).toEqual(landscape)
    expect(resizePatch({ ...state, textPosition: 'bottom' }, portrait)).toEqual(portrait)
  })
})
