'use client'

// Text that moves by pieces: letters, words, lines or all of it. The browser
// sets the line as always; it is then measured and drawn again piece by piece,
// each one exactly where it was. So the text breaks and is spaced the same
// whether it moves or not, and does not jump when it stops.

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { PLAIN, uncovering, type MockupState, type TextLook, type TextPose, type TextUnit } from '@/lib/mockup'

type Box = { x: number; y: number; width: number; height: number }

/** What a piece is made of: some characters of one run, on one line. */
export type Fragment = Box & { run: number; text: string }
type Letter = Box & { fragment: Fragment }
type Word = Box & { fragments: Fragment[]; letters: Letter[] }
/** A line as the browser breaks it. */
type Row = Box & { words: Word[] }
/** A line of the panel, measured: boxes go from its corner, in px. */
export type Cut = { width: number; height: number; rows: Row[] }

const bounds = (boxes: Box[]): Box => {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, width: Math.max(...boxes.map((b) => b.x + b.width)) - x, height: Math.max(...boxes.map((b) => b.y + b.height)) - y }
}

/** Characters as they are read: an accent or a skin tone stays with its letter. */
const graphemes = (text: string) => Array.from(new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text), ({ segment, index }) => ({ text: segment, index }))

/**
 * Measures the pieces of a line that is on the page: of the words themselves,
 * and not of the pieces already drawn over them.
 *
 * @param whole Only how large it is.
 */
function cutLine(node: HTMLElement, whole: boolean): Cut {
  const frame = node.getBoundingClientRect()
  // The page may show it larger or smaller than it is laid out. `offsetWidth`
  // would do, were it not rounded: a tenth of a px moves a line a whole one.
  const ratio = parseFloat(getComputedStyle(node).width) / (frame.width || 1)
  const scale = Math.abs(ratio - 1) < 1e-4 ? 1 : ratio
  const boxOf = (rect: DOMRect): Box => ({ x: (rect.left - frame.left) * scale, y: (rect.top - frame.top) * scale, width: rect.width * scale, height: rect.height * scale })
  if (whole) return { width: frame.width * scale, height: frame.height * scale, rows: [] }

  const rows: { top: number; height: number; words: { fragments: Fragment[]; letters: Letter[] }[] }[] = []
  let open = false
  const place = (box: Box, run: number, text: string, whole: boolean) => {
    let row = rows[rows.length - 1]
    // A new line starts once something falls below the middle of the last one.
    if (!row || box.y - row.top > row.height / 2) {
      rows.push((row = { top: box.y, height: box.height, words: [] }))
      open = false
    }
    if (!open) row.words.push({ fragments: [], letters: [] })
    const word = row.words[row.words.length - 1]
    const last = word.fragments[word.fragments.length - 1]
    if (last?.run === run && !whole) {
      last.text += text
      last.width = box.x + box.width - last.x
    } else word.fragments.push({ ...box, run, text })
    word.letters.push({ ...box, fragment: { ...box, run, text } })
    open = true
  }

  const range = document.createRange()
  for (const span of node.querySelectorAll<HTMLElement>(':scope > [data-words] > [data-run]')) {
    const run = Number(span.dataset.run)
    if (span.dataset.icon !== undefined) {
      place(boxOf(span.getBoundingClientRect()), run, '', true)
      continue
    }
    const { firstChild } = span
    if (!(firstChild instanceof Text)) continue
    // A highlight is a single shape: its words go together, line by line.
    const whole = span.dataset.whole !== undefined
    const parts = whole ? Array.from(firstChild.data.matchAll(/\S+\s*/g), ({ 0: text, index }) => ({ text, index })) : graphemes(firstChild.data)
    if (whole) open = false
    let shape: { box: Box; text: string } | null = null
    const close = () => {
      if (shape) place(shape.box, run, shape.text.trimEnd(), true)
      open = false
      shape = null
    }
    for (const { text, index } of parts) {
      if (!text.trim()) {
        open = false
        continue
      }
      range.setStart(firstChild, index)
      range.setEnd(firstChild, index + text.trimEnd().length)
      const rects = range.getClientRects()
      if (rects.length === 0) continue
      const box = boxOf(rects[0])
      if (!whole) {
        place(box, run, text, false)
      } else if (shape && Math.abs((shape as { box: Box }).box.y - box.y) < box.height / 2) {
        const before: { box: Box; text: string } = shape
        shape = { box: { ...before.box, width: box.x + box.width - before.box.x }, text: before.text + text }
      } else {
        close()
        shape = { box, text }
      }
    }
    if (whole) close()
  }

  return {
    width: frame.width * scale,
    height: frame.height * scale,
    rows: rows.map(({ words }) => {
      const cut = words.map((word) => ({ ...bounds(word.fragments), ...word }))
      return { ...bounds(cut), words: cut }
    }),
  }
}

/**
 * Measures the lines of a block, and again whenever what they say, or how they look, changes.
 *
 * @param wanted Their pieces, or only their size.
 */
export function useCuts(wanted: 'pieces' | 'size' | null, state: MockupState, width: number): { block: RefObject<HTMLDivElement | null>; cuts: Cut[] | null } {
  const block = useRef<HTMLDivElement>(null)
  const [cuts, setCuts] = useState<Cut[] | null>(null)
  const [loaded, setLoaded] = useState(0)

  useLayoutEffect(() => {
    const onLoad = () => setLoaded((n) => n + 1)
    document.fonts?.addEventListener('loadingdone', onLoad)
    return () => document.fonts?.removeEventListener('loadingdone', onLoad)
  }, [])

  useLayoutEffect(() => {
    const node = block.current
    if (!node || !wanted) return
    // Turned or shrunk by its own animation, it would be measured wrong.
    const { transform } = node.style
    node.style.transform = 'none'
    const next = Array.from(node.querySelectorAll<HTMLElement>('[data-text-line]'), (line) => cutLine(line, wanted === 'size'))
    node.style.transform = transform
    setCuts(next)
  }, [wanted, state, width, loaded])
  return { block, cuts: wanted ? cuts : null }
}

// ─── Drawing ────────────────────────────────────────────────────────────────

/** Room around a piece while it is uncovered, in ems: more than any highlight or shadow sticks out of it. */
export const WIPE_ROOM = 0.6

/** Uncovers a piece, with an edge that takes a fifth of it. */
export const wipeOf = ({ wipe }: TextLook, from: string, length: string): CSSProperties => ({ maskImage: uncovering(wipe, 0.2, from, length) })

/** CSS of what is being done to a piece, other than uncovering it. Its lengths are in ems, and so follow the size of the letters. */
export function pieceStyle({ opacity, x, y, scale, rotate, blur }: TextLook, em = 'em', factor = 1): CSSProperties {
  const length = (value: number) => `${Math.round(value * factor * 1000) / 1000}${em}`
  const transform = [x || y ? `translate(${length(x)}, ${length(y)})` : null, rotate ? `rotate(${rotate}deg)` : null, scale === 1 ? null : `scale(${scale})`].filter(Boolean).join(' ')
  return {
    opacity: opacity < 1 ? opacity : undefined,
    transform: transform || undefined,
    filter: blur > 0 ? `blur(${length(blur)})` : undefined,
  }
}

/** Pieces of each kind there are in some lines. */
export function countPieces(cuts: Cut[]): Record<TextUnit, number>[] {
  const totals = { block: 1, line: 0, word: 0, letter: 0 }
  // What there is before each line, and then all of it.
  const before = cuts.map(({ rows }) => {
    const start = { ...totals }
    for (const { words } of rows) {
      totals.line += 1
      totals.word += words.length
      totals.letter += words.reduce((sum, { letters }) => sum + letters.length, 0)
    }
    return start
  })
  return [...before, totals]
}

const at = ({ x, y, width, height }: Box, from: { x: number; y: number }): CSSProperties => ({ position: 'absolute', left: x - from.x, top: y - from.y, width, height })
const ORIGIN = { x: 0, y: 0 }

/** What is being done to a piece, and its box: with some room around it while it is uncovered, for what sticks out to be masked too. */
function seen(look: TextLook, box: Box): { box: Box; style?: CSSProperties } {
  if (look === PLAIN) return { box }
  if (look.wipe === 1) return { box, style: pieceStyle(look) }
  // A box of letters is as tall as an em, at the least.
  const room = box.height * WIPE_ROOM
  return {
    box: { x: box.x - room, y: box.y - room, width: box.width + 2 * room, height: box.height + 2 * room },
    style: { ...pieceStyle(look), ...wipeOf(look, `${room}px`, `${box.width}px`) },
  }
}

/**
 * A measured line, piece by piece.
 *
 * @param before Pieces there are before this line, and @param total in all of them.
 * @param draw Draws some characters, already in their place.
 */
export function Pieces({ cut, pose, before, total, draw }: { cut: Cut; pose: TextPose; before: Record<TextUnit, number>; total: Record<TextUnit, number>; draw: (fragment: Fragment) => ReactNode }) {
  const uses = (unit: TextUnit) => pose.units.includes(unit)
  const [byLine, byWord, byLetter] = [uses('line'), uses('word'), uses('letter')]
  let [word, letter] = [before.word, before.letter]
  const view = (unit: TextUnit, index: number, box: Box) => seen(pose.look(unit, index, total[unit]), box)
  const drawn = (fragments: Fragment[], from: Box | typeof ORIGIN) =>
    fragments.map((fragment, i) => (
      <span key={i} style={at(fragment, from)}>
        {draw(fragment)}
      </span>
    ))

  return cut.rows.map((row, r) => {
    const own = byLine ? view('line', before.line + r, row) : null
    const rowFrom = own?.box ?? ORIGIN
    const words = row.words.map((piece, w) => {
      const own = byWord ? view('word', word, piece) : null
      const wordFrom = own?.box ?? rowFrom
      word += 1
      const inside = byLetter
        ? piece.letters.map((l, i) => {
            const { box, style } = view('letter', letter++, l)
            return (
              <span key={i} style={{ ...at(box, wordFrom), ...style }}>
                <span style={at(l.fragment, box)}>{draw(l.fragment)}</span>
              </span>
            )
          })
        : drawn(piece.fragments, wordFrom)
      return own ? (
        <span key={w} style={{ ...at(own.box, rowFrom), ...own.style }}>
          {inside}
        </span>
      ) : (
        inside
      )
    })
    return own ? (
      <span key={r} style={{ ...at(own.box, ORIGIN), ...own.style }}>
        {words}
      </span>
    ) : (
      words
    )
  })
}
