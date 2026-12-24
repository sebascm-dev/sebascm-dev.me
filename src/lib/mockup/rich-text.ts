// Styles inside a line of text. The content stays a plain string and the marks
// say which characters look different; an icon is a single character of it.

import type { FontId, TextItem, TextWeight } from './text'

/** Stands for an icon in the content: the "object replacement" character. */
export const ICON_CHAR = '\uFFFC'

export type HighlightId = 'marker' | 'scribble' | 'pill' | 'swoosh' | 'circle' | 'glow'

/** Without a colour, the highlight takes the brand of the screenshot. */
export type Highlight = { id: HighlightId; color: string | null }

export type TextIcon = { kind: 'symbol'; name: string } | { kind: 'image'; src: string }

/** What a few characters change with respect to their line. */
export type RunStyle = {
  fontId?: FontId
  weight?: TextWeight
  italic?: boolean
  /** Always a flat colour; gradients belong to whole lines. */
  fill?: string
  highlight?: Highlight
  icon?: TextIcon
}

/** Characters [from, to) of the content. Marks are sorted and never overlap. */
export type TextMark = { from: number; to: number; style: RunStyle }
export type TextRun = { text: string; style: RunStyle }

type Marked = Pick<TextItem, 'content' | 'marks'>

const NO_STYLE: RunStyle = {}
const isPlain = (style: RunStyle) => Object.keys(style).length === 0
const sameStyle = (a: RunStyle, b: RunStyle) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
const sorted = (style: RunStyle) => Object.entries(style).sort(([a], [b]) => (a < b ? -1 : 1))

/** The content cut wherever the style changes. */
export function textRuns({ content, marks }: Marked): TextRun[] {
  const runs: TextRun[] = []
  let at = 0
  for (const { from, to, style } of marks) {
    if (from > at) runs.push({ text: content.slice(at, from), style: NO_STYLE })
    runs.push({ text: content.slice(from, to), style })
    at = to
  }
  if (at < content.length || runs.length === 0) runs.push({ text: content.slice(at), style: NO_STYLE })
  return runs
}

/** Puts runs back together, joining neighbours that look the same. */
export function fromRuns(runs: TextRun[]): Marked {
  const joined: TextRun[] = []
  for (const run of runs) {
    if (!run.text) continue
    const last = joined.at(-1)
    // Every icon is its own run, or two in a row would become one.
    if (last && !run.style.icon && !last.style.icon && sameStyle(last.style, run.style)) last.text += run.text
    else joined.push({ ...run })
  }
  let content = ''
  const marks: TextMark[] = []
  for (const { text, style } of joined) {
    if (!isPlain(style)) marks.push({ from: content.length, to: content.length + text.length, style })
    content += text
  }
  return { content, marks }
}

/** Runs before, inside and after a range. */
function cut(item: Marked, from: number, to: number): [TextRun[], TextRun[], TextRun[]] {
  const parts: [TextRun[], TextRun[], TextRun[]] = [[], [], []]
  let at = 0
  for (const { text, style } of textRuns(item)) {
    const [a, b] = [Math.max(0, from - at), Math.max(0, to - at)]
    parts[0].push({ text: text.slice(0, a), style })
    parts[1].push({ text: text.slice(a, b), style })
    parts[2].push({ text: text.slice(b), style })
    at += text.length
  }
  return parts
}

/** A style with some changes; undefined takes the property away. */
function patched(style: RunStyle, patch: RunStyle): RunStyle {
  return Object.fromEntries(Object.entries({ ...style, ...patch }).filter(([, value]) => value !== undefined))
}

/** The style letters take from their neighbour: never that of being an icon. */
export const wordStyle = (style: RunStyle): RunStyle => patched(style, { icon: undefined })

export function styleRange<T extends Marked>(item: T, from: number, to: number, patch: RunStyle): T {
  const [before, inside, after] = cut(item, from, to)
  return { ...item, ...fromRuns([...before, ...inside.map(({ text, style }) => ({ text, style: patched(style, patch) })), ...after]) }
}

/** Takes some properties away from every mark, so the line's own ones show. */
export function clearStyles<T extends Marked>(item: T, keys: (keyof RunStyle)[]): T {
  return styleRange(item, 0, item.content.length, Object.fromEntries(keys.map((key) => [key, undefined])))
}

/** The style shared by a range; a property that varies inside is left out. */
export function rangeStyle(item: Marked, from: number, to: number): RunStyle {
  const styles = cut(item, from, to)[1].filter((run) => run.text && !run.style.icon).map((run) => run.style)
  if (styles.length === 0) return NO_STYLE
  const [first, ...rest] = styles
  return Object.fromEntries(Object.entries(first).filter(([key, value]) => rest.every((s) => JSON.stringify(s[key as keyof RunStyle]) === JSON.stringify(value))))
}

/** What a field shows of a line: as many characters, with a mark for each icon. */
export const labelOf = (content: string) => content.replace(/\n/g, ' ').replaceAll(ICON_CHAR, '◇')

/**
 * Applies to a line the edit made on its label. Whatever stays keeps its
 * styles, icons and line breaks; what is new takes the style of the character
 * before it, as in any text editor.
 */
export function rewrite<T extends Marked>(item: T, label: string): T {
  const old = labelOf(item.content)
  let head = 0
  while (head < old.length && head < label.length && old[head] === label[head]) head++
  let tail = 0
  while (tail < old.length - head && tail < label.length - head && old[old.length - 1 - tail] === label[label.length - 1 - tail]) tail++
  const [before, , after] = cut(item, head, old.length - tail)
  const neighbour = before.filter((run) => run.text).at(-1) ?? after.find((run) => run.text)
  const style = wordStyle(neighbour?.style ?? NO_STYLE)
  return { ...item, ...fromRuns([...before, { text: label.slice(head, label.length - tail), style }, ...after]) }
}

export function insertIcon<T extends Marked>(item: T, at: number, icon: TextIcon): T {
  const [before, , after] = cut(item, at, at)
  const spaced = after.some((run) => run.text) && !/^\s/.test(item.content.slice(at))
  return { ...item, ...fromRuns([...before, { text: ICON_CHAR, style: { icon } }, ...(spaced ? [{ text: ' ', style: NO_STYLE }] : []), ...after]) }
}

/** Double clicks on Windows also take the space after the word. */
export function trimRange(content: string, from: number, to: number): [number, number] {
  let [a, b] = [from, Math.min(to, content.length)]
  while (a < b && /\s/.test(content[a])) a++
  while (b > a && /\s/.test(content[b - 1])) b--
  return [a, b]
}

/** Grows a range until it holds whole words: half a word is never highlighted. */
export function wholeWords(content: string, from: number, to: number): [number, number] {
  let [a, b] = [from, to]
  while (a > 0 && /\S/.test(content[a - 1]) && /\S/.test(content[a] ?? ' ')) a--
  while (b < content.length && /\S/.test(content[b]) && /\S/.test(content[b - 1] ?? ' ')) b++
  return [a, b]
}

/** What a name or a list shows: the content without its icons. */
export const plainText = (content: string) => content.replaceAll(ICON_CHAR, '').replace(/\s+/g, ' ').trim()
