// Ways to make some words stand out. Shapes are drawn for a 200 × 60 box and
// stretch to the words they sit behind, once per line of text.

import type { HighlightId } from './rich-text'
import { luminance } from './palette'

export const HIGHLIGHTS: { id: HighlightId; label: string }[] = [
  { id: 'marker', label: 'Rotulador' },
  { id: 'scribble', label: 'Garabato' },
  { id: 'pill', label: 'Píldora' },
  { id: 'swoosh', label: 'Trazo' },
  { id: 'circle', label: 'Círculo' },
  { id: 'glow', label: 'Resplandor' },
]

export const HIGHLIGHT_COLORS = ['#ff3b30', '#ff9f0a', '#facc15', '#34c759', '#22d3ee', '#3b82f6', '#8b5cf6', '#ec4899', '#ffffff', '#18181b']

/** Shape of each drawn highlight, with the colour still to be filled in. */
const SHAPES: Partial<Record<HighlightId, (color: string) => string>> = {
  marker: (c) => `<path fill="${c}" fill-opacity=".88" d="M11 25C58 20 131 21 198 18c2 9-3 24-9 33-56 5-118 2-186 6 1-11 3-23 8-32Z"/>`,
  scribble: (c) => `<path fill="none" stroke="${c}" stroke-opacity=".82" stroke-width="15" stroke-linecap="round" stroke-linejoin="round" d="M12 17C66 11 132 12 189 14 134 21 64 23 9 31c58-3 126-2 181 1-54 7-122 8-179 15 60 1 118 0 176-1"/>`,
  swoosh: (c) => `<path fill="${c}" d="M3 50c62 6 134 2 195-11 1 2 0 4-2 5C137 58 62 62 5 57c-3-1-4-6-2-7Z"/>`,
  circle: (c) => `<path fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round" d="M121 5C54 1 5 12 4 31c-1 18 48 26 100 25 55-1 93-10 92-27C195 11 141 2 78 8"/>`,
}

const picture = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 60" preserveAspectRatio="none">${body}</svg>`)}")`

export type HighlightLook = {
  /** Layer painted behind the letters, or null for none. */
  background: string | null
  /** Room the shape takes around the words, in ems; it never moves them. */
  overhang: { x: number; y: number }
  radius: number
  textShadow: string | null
}

export function highlightLook(id: HighlightId, color: string): HighlightLook {
  const look: HighlightLook = { background: null, overhang: { x: 0.13, y: 0 }, radius: 0, textShadow: null }
  if (id === 'pill') return { ...look, background: `linear-gradient(${color}, ${color})`, overhang: { x: 0.16, y: 0 }, radius: 0.24 }
  if (id === 'glow') return { ...look, overhang: { x: 0, y: 0 }, textShadow: `0 0 0.06em ${color}, 0 0 0.2em ${color}, 0 0 0.45em ${color}` }
  const overhang = id === 'circle' ? { x: 0.26, y: 0.08 } : look.overhang
  return { ...look, overhang, background: `${picture(SHAPES[id]!(color))} center / 100% 100% no-repeat` }
}

/** Whether the shape sits right behind the letters, so they must contrast. */
export const coversText = (id: HighlightId) => id === 'pill' || id === 'marker' || id === 'scribble'

/** WCAG contrast between two colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** The letters' own colour if it can be read over the shape, or ink or white. */
export function readableOver(background: string, preferred: string): string {
  if (contrast(background, preferred) >= 2.2) return preferred
  return contrast(background, '#ffffff') >= contrast(background, '#18181b') ? '#ffffff' : '#18181b'
}
