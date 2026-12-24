// What the canvas points out around a text: the room it has, and how far the
// mockup next to it is from its place and from the edge. All in px.

import type { TextPosition } from './text'

export type Box = { left: number; top: number; width: number; height: number }
type Size = { width: number; height: number }

/** From the text to the line around it, and the corners of that line, in % of the width of the canvas. */
const OUTLINE = { gap: 1.5, radius: 1.8 }

const isBeside = (side: TextPosition) => side === 'left' || side === 'right'

/**
 * The room a text has: from margin to margin over or under the mockup, and from
 * top to bottom next to it.
 *
 * @param full Whether the text is all there is on its side.
 */
export function textOutline(text: Box, canvas: Size, { side, margin, full }: { side: TextPosition; margin: number; full: boolean }): Box & { radius: number } {
  const gap = (OUTLINE.gap / 100) * canvas.width
  const across = { left: margin - gap, width: canvas.width - 2 * (margin - gap) }
  const along = { top: margin - gap, height: canvas.height - 2 * (margin - gap) }
  const own = { left: text.left - gap, top: text.top - gap, width: text.width + 2 * gap, height: text.height + 2 * gap }
  return { ...own, ...(isBeside(side) ? (full ? along : null) : across), radius: (OUTLINE.radius / 100) * canvas.width }
}

/** `off` is out of place, `right` in it, and `tight` too close to the edge. */
export type GuideTone = 'off' | 'right' | 'tight'
export type Guide = { id: string; tone: GuideTone; axis: 'x' | 'y'; left: number; top: number; length: number }

/** From the mockup to the line that tells how far it is from its middle. */
const APART = 14

/**
 * Lines that measure what is around a mockup next to a text.
 *
 * @param away How far the mockup is from its place.
 * @param even Whether its place shares the canvas out evenly.
 */
export function spacingGuides({ side, canvas, margin, text, mockup, away, even }: { side: TextPosition; canvas: Size; margin: number; text: Box; mockup: Box; away: { x: number; y: number }; even: boolean }): Guide[] {
  const beside = isBeside(side)
  // Seen as if the text were on the left of the mockup, or over it.
  const flip = side === 'right' || side === 'bottom'
  const length = beside ? canvas.width : canvas.height
  const span = ({ left, top, width, height }: Box) => {
    const [from, size] = beside ? [left, width] : [top, height]
    return flip ? { from: length - from - size, to: length - from } : { from, to: from + size }
  }
  const middle = ({ left, top, width, height }: Box) => (beside ? top + height / 2 : left + width / 2)
  const [written, shown] = [span(text), span(mockup)]
  const [along, across] = beside ? [away.x, away.y] : [away.y, away.x]

  const guides: Guide[] = []
  /** Part of the line that the text and the mockup share. */
  const add = (id: string, tone: GuideTone, from: number, to: number) => {
    if (to - from < 2) return
    const start = flip ? length - to : from
    const at = middle(text)
    guides.push({ id, tone, axis: beside ? 'x' : 'y', left: beside ? start : at, top: beside ? at : start, length: to - from })
  }
  const tone = along === 0 ? 'right' : 'off'
  const tight = shown.to < length && length - shown.to < margin - 1
  if (even && (along !== 0 || across === 0)) add('gap', tone, written.to, shown.from)
  if (tight) add('edge', 'tight', shown.to, length)
  else if (even && (along !== 0 || across === 0)) add('edge', tone, shown.to, length)

  if (Math.abs(across) >= 1) {
    const now = middle(mockup)
    const start = Math.min(now, now - across)
    const at = flip ? length - shown.from + APART : shown.from - APART
    guides.push({ id: 'middle', tone: 'off', axis: beside ? 'y' : 'x', left: beside ? at : start, top: beside ? start : at, length: Math.abs(across) })
  }
  return guides
}
