import { describe, it, expect } from 'vitest'
import {
  DEFAULT_MOCKUP_STATE,
  INK_GRADIENTS,
  PAINT_LIMITS,
  TEXT_FONTS,
  TEXT_TEMPLATES,
  applyTextTemplate,
  buildMagicInks,
  createText,
  fontFamily,
  fontWeight,
  inkRun,
  isInk,
  layoutsFor,
  lineHeightOf,
  lonePatch,
  resizePatch,
  reviveText,
  styleRange,
  takenSides,
  textReferenceWidth,
  textRuns,
  textSide,
  textTemplatesFor,
  toggledBold,
  trackingOf,
  type TextPosition,
} from '../mockup'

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

  it('dresses the accented word whatever the user wrote', () => {
    const template = TEXT_TEMPLATES.find((t) => t.accents[0]?.word === 'last')!
    const [item] = applyTextTemplate([createText('Mi propia frase')], template)
    expect(textRuns(item).map((run) => [run.text, Boolean(run.style.highlight)])).toEqual([['Mi propia ', false], ['frase', true]])
  })

  it('drops the accent of the previous template', () => {
    const plain = TEXT_TEMPLATES.find((t) => t.count === 1 && !t.accents[0])!
    const item = styleRange(createText('Mi propia frase'), 3, 9, { highlight: { id: 'pill', color: null } })
    expect(applyTextTemplate([item], plain)[0].marks).toEqual([])
  })

  it('gives every new line its own id', () => {
    expect(createText().id).not.toBe(createText().id)
  })

  it('falls back to the interface font for an unknown one', () => {
    expect(fontFamily('nope' as never)).toBe(fontFamily('inter'))
  })
})

describe('fonts', () => {
  it('only asks a family for weights it has', () => {
    expect(fontWeight('anton', 700)).toBe(400)
    expect(fontWeight('playfair', 300)).toBe(400)
    expect(fontWeight('inter', 300)).toBe(300)
  })

  it('offers bold only when there is one', () => {
    expect(toggledBold('inter', 400)).toBe(700)
    expect(toggledBold('inter', 700)).toBe(400)
    expect(toggledBold('anton', 400)).toBeNull()
  })

  it('sets titles tight and small print loose unless told otherwise', () => {
    const [title, note] = [createText('', { size: 6 }), createText('', { size: 2 })]
    expect(lineHeightOf(title)).toBeLessThan(lineHeightOf(note))
    expect(trackingOf(title)).toBeLessThan(trackingOf(note))
    expect(lineHeightOf({ ...title, lineHeight: 1.5 })).toBe(1.5)
  })
})

describe('Magic inks', () => {
  it('paints with the screenshot, or with colours of its own without one', () => {
    for (const palette of [[], ['#ff6432', '#1a1a1a', '#ffffff']]) {
      const inks = buildMagicInks(palette)
      expect(inks.length).toBeGreaterThan(INK_GRADIENTS)
      expect(new Set(inks.map((ink) => ink.id)).size).toBe(inks.length)
      for (const { id, painting } of inks) {
        expect(isInk(id)).toBe(true)
        expect(painting!.colors.length).toBeLessThanOrEqual(PAINT_LIMITS.colors)
        expect(painting!.params.length).toBeLessThanOrEqual(PAINT_LIMITS.params)
      }
    }
  })

  it('runs them over the letters in a film, colours faster than drawings', () => {
    const inks = buildMagicInks([])
    for (const ink of inks) {
      expect(inkRun(ink, 0)).toEqual({ x: 0, y: 0 })
      const { x, y } = inkRun(ink, 1)
      expect(y, ink.label).toBeGreaterThan(0)
      // Parts of the picture: past the end of it, it starts again.
      for (const time of [3, 60, 599]) expect(inkRun(ink, time).y, ink.label).toBeLessThan(1)
      expect(Number.isInteger(x / y), ink.label).toBe(true)
    }
    const speed = (label: string) => inkRun(inks.find((ink) => ink.label === label)!, 1).y
    expect(speed('Mezcla')).toBeGreaterThan(speed('Cromo'))
    expect(speed('Cromo')).toBeGreaterThan(speed('Camuflaje'))
  })

  it('only uses inks that exist in the templates', () => {
    const ids = buildMagicInks([]).map((ink) => ink.id)
    for (const style of TEXT_TEMPLATES.flatMap((t) => t.styles)) if (isInk(style.fill)) expect(ids).toContain(style.fill)
  })
})

describe('lines saved by an earlier version', () => {
  it('turns bold into a weight and completes what is missing', () => {
    const old = { id: 'a', content: 'Hola', fontId: 'inter', size: 5, italic: false, uppercase: false, fill: '#ffffff', opacity: 100 }
    expect(reviveText({ ...old, bold: true } as never)).toMatchObject({ weight: 700, marks: [], depth: 50, lineHeight: null })
    expect(reviveText({ ...old, bold: false } as never)).toMatchObject({ weight: 400 })
    expect(reviveText({ ...old, bold: true } as never)).not.toHaveProperty('bold')
  })
})

describe('side of the text', () => {
  const place = { ...DEFAULT_MOCKUP_STATE.home }

  it('leaves alone the sides that the layout runs off', () => {
    expect(takenSides(place)).toEqual([])
    expect(takenSides({ ...place, offsetX: 3, offsetY: -4 })).toEqual([])
    expect(takenSides({ ...place, offsetY: 28 })).toEqual(['bottom'])
    expect(takenSides({ ...place, offsetX: -20, offsetY: -30 })).toEqual(['left', 'top'])
  })

  it('goes to the other side of a layout that takes its own, and comes back', () => {
    const at = (textPosition: TextPosition, offsetX: number, offsetY: number) => textSide({ textPosition, home: { ...place, offsetX, offsetY } })
    expect(at('bottom', 0, 28)).toBe('top')
    expect(at('left', -20, 0)).toBe('right')
    expect(at('left', 0, 28)).toBe('left')
    expect(at('bottom', 0, 0)).toBe('bottom')
  })

  it('always has somewhere to go', () => {
    for (const family of ['phone', 'tablet', 'laptop', 'desktop', 'watch', 'capture'] as const) {
      for (const layout of layoutsFor(family)) {
        const { home } = { ...DEFAULT_MOCKUP_STATE, ...lonePatch(layout) }
        for (const textPosition of ['left', 'top', 'right', 'bottom'] as const) {
          expect(takenSides(home), `${family} ${layout.id}`).not.toContain(textSide({ textPosition, home }))
        }
      }
    }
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
