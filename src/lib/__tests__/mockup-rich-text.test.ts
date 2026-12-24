import { describe, it, expect } from 'vitest'
import {
  HIGHLIGHTS,
  HIGHLIGHT_COLORS,
  ICON_CHAR,
  clearStyles,
  contrast,
  coversText,
  createText,
  fromRuns,
  highlightLook,
  insertIcon,
  labelOf,
  rangeStyle,
  readableOver,
  rewrite,
  styleRange,
  textRuns,
  trimRange,
  wholeWords,
  type TextItem,
} from '../mockup'

const line = (content = 'Tu título aquí'): TextItem => createText(content)
const star = { kind: 'symbol', name: 'Star' } as const
/** What the line shows: each run with the names of the styles it carries. */
const drawn = (item: TextItem) => textRuns(item).map(({ text, style }) => [text, Object.keys(style).sort().join()])

describe('styles inside a line', () => {
  it('splits a plain line into a single run', () => {
    expect(textRuns(line())).toEqual([{ text: 'Tu título aquí', style: {} }])
    expect(textRuns(line(''))).toEqual([{ text: '', style: {} }])
  })

  it('styles a range and leaves the rest of the line alone', () => {
    const item = styleRange(line(), 3, 9, { fill: '#ff0000' })
    expect(item.content).toBe('Tu título aquí')
    expect(drawn(item)).toEqual([['Tu ', ''], ['título', 'fill'], [' aquí', '']])
  })

  it('adds styles up where ranges overlap', () => {
    const item = styleRange(styleRange(line('uno dos tres'), 0, 7, { weight: 300 }), 4, 12, { italic: true })
    expect(drawn(item)).toEqual([['uno ', 'weight'], ['dos', 'italic,weight'], [' tres', 'italic']])
  })

  it('joins neighbours that end up looking the same', () => {
    const item = styleRange(styleRange(line('abcd'), 0, 2, { italic: true }), 2, 4, { italic: true })
    expect(item.marks).toEqual([{ from: 0, to: 4, style: { italic: true } }])
  })

  it('takes a style away when it is patched with undefined', () => {
    const item = styleRange(line(), 3, 9, { italic: true })
    expect(styleRange(item, 0, 14, { italic: undefined }).marks).toEqual([])
  })

  it('clears some properties of the whole line and keeps the others', () => {
    const item = styleRange(line(), 3, 9, { italic: true, fill: '#ff0000' })
    expect(clearStyles(item, ['fill']).marks).toEqual([{ from: 3, to: 9, style: { italic: true } }])
  })

  it('reports only what a whole range shares', () => {
    const item = styleRange(styleRange(line('uno dos'), 0, 7, { italic: true }), 4, 7, { fill: '#ff0000' })
    expect(rangeStyle(item, 0, 7)).toEqual({ italic: true })
    expect(rangeStyle(item, 4, 7)).toEqual({ italic: true, fill: '#ff0000' })
  })

  it('survives a round trip through its runs', () => {
    const item = insertIcon(styleRange(line(), 3, 9, { italic: true }), 14, star)
    expect(fromRuns(textRuns(item))).toEqual({ content: item.content, marks: item.marks })
  })
})

describe('icons among the words', () => {
  it('takes one character and leaves room before the next word', () => {
    const item = insertIcon(line('Hola'), 0, star)
    expect(item.content).toBe(`${ICON_CHAR} Hola`)
    expect(insertIcon(line('Hola'), 4, star).content).toBe(`Hola${ICON_CHAR}`)
  })

  it('keeps two icons in a row apart', () => {
    const item = insertIcon(insertIcon(line('Hola'), 4, star), 5, star)
    expect(item.marks).toHaveLength(2)
  })

  it('does not spread to the letters written after it', () => {
    const item = insertIcon(line('Hola'), 4, star)
    const longer = rewrite(item, `${labelOf(item.content)} ya`)
    expect(drawn(longer).at(-1)).toEqual([' ya', ''])
  })
})

describe('editing a line from the list', () => {
  const styled = () => styleRange(line(), 3, 9, { italic: true })

  it('keeps the style of the words that stay', () => {
    // A field reports one edit at a time.
    expect(drawn(rewrite(rewrite(styled(), 'Mi título aquí'), 'Mi título nuevo'))).toEqual([['Mi ', ''], ['título', 'italic'], [' nuevo', '']])
  })

  it('gives what is typed inside a word the style of the word', () => {
    expect(drawn(rewrite(styled(), 'Tu títulos aquí'))[1]).toEqual(['títulos', 'italic'])
  })

  it('keeps icons and line breaks, which the list shows in another way', () => {
    const item = insertIcon(line('Uno\ndos'), 7, star)
    expect(labelOf(item.content)).toHaveLength(item.content.length)
    expect(rewrite(item, labelOf(item.content).replace('Uno', 'Una')).content).toBe(`Una\ndos${ICON_CHAR}`)
  })

  it('empties and refills', () => {
    const empty = rewrite(styled(), '')
    expect(empty).toMatchObject({ content: '', marks: [] })
    expect(rewrite(empty, 'Hola')).toMatchObject({ content: 'Hola', marks: [] })
  })
})

describe('selected words', () => {
  it('leaves out the space a double click takes', () => {
    expect(trimRange('Tu título aquí', 3, 10)).toEqual([3, 9])
    expect(trimRange('Tu título aquí', 2, 3)).toEqual([3, 3])
    expect(trimRange('Hola', 0, 99)).toEqual([0, 4])
  })

  it('grows to whole words', () => {
    expect(wholeWords('Tu título aquí', 5, 7)).toEqual([3, 9])
    expect(wholeWords('Tu título aquí', 5, 12)).toEqual([3, 14])
    expect(wholeWords('Hola', 0, 4)).toEqual([0, 4])
  })
})

describe('highlights', () => {
  it('draws every one with the colour it is given', () => {
    for (const { id } of HIGHLIGHTS) {
      const { background, textShadow } = highlightLook(id, '#123456')
      expect(`${background}${textShadow}`, id).toMatch(/(#|%23)123456/)
    }
  })

  it('never leaves the letters unreadable over the shape', () => {
    for (const background of HIGHLIGHT_COLORS) {
      for (const ink of ['#ffffff', '#18181b', background]) expect(contrast(background, readableOver(background, ink))).toBeGreaterThanOrEqual(2.2)
    }
  })

  it('respects the colour of the letters when it can be read', () => {
    expect(readableOver('#18181b', '#22d3ee')).toBe('#22d3ee')
    expect(coversText('pill')).toBe(true)
    expect(coversText('swoosh')).toBe(false)
  })
})
