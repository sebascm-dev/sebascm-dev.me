// The file a film is exported to: what kind of file it is, how large its
// pictures are and how many of them there are in a second.

import type { MockupState } from './state'

export type FilmFormat = 'mp4' | 'webm' | 'gif'

export type Fineness = {
  /** Px of the shortest side. */
  side: number
  /** Pictures of a second. */
  rate: number
}

export const FILM_FORMATS: { id: FilmFormat; label: string; sides: number[]; rates: number[]; /** Whether it may be seen through. */ clear: boolean; rest: Fineness }[] = [
  { id: 'mp4', label: 'MP4', sides: [720, 1080, 1440, 2160], rates: [30, 60, 90], clear: false, rest: { side: 1080, rate: 60 } },
  { id: 'webm', label: 'WebM', sides: [720, 1080, 1440, 2160], rates: [30, 60, 90], clear: true, rest: { side: 1080, rate: 60 } },
  { id: 'gif', label: 'GIF', sides: [360, 540, 720, 1080], rates: [15, 24, 30], clear: true, rest: { side: 540, rate: 24 } },
]
export const findFilmFormat = (id: FilmFormat) => FILM_FORMATS.find((format) => format.id === id) ?? FILM_FORMATS[0]

/** What films are exported to: each kind of file keeps how fine it was wanted. */
export type FilmChoice = { format: FilmFormat; /** Without what there is behind the mockup, in the files that may be seen through. */ bare: boolean; fine: Record<FilmFormat, Fineness> }

export const DEFAULT_FILM_CHOICE: FilmChoice = { format: 'mp4', bare: false, fine: { mp4: FILM_FORMATS[0].rest, webm: FILM_FORMATS[1].rest, gif: FILM_FORMATS[2].rest } }

/** Puts right what was kept in the browser, whoever wrote it. */
export function reviveFilmChoice(value: unknown): FilmChoice {
  const kept = (value ?? {}) as Partial<FilmChoice>
  const fine = Object.fromEntries(
    FILM_FORMATS.map(({ id, sides, rates, rest }) => {
      const { side, rate } = kept.fine?.[id] ?? rest
      return [id, { side: sides.includes(side) ? side : rest.side, rate: rates.includes(rate) ? rate : rest.rate }]
    }),
  ) as FilmChoice['fine']
  return { format: FILM_FORMATS.some(({ id }) => id === kept.format) ? kept.format! : DEFAULT_FILM_CHOICE.format, bare: kept.bare === true, fine }
}

/** The longest side that players, and those who make them, can cope with. */
const LONGEST = 4_096

/** Px of the pictures of a film: with two of them on each side for one of colour, they are always even. */
export function filmSize({ width, height }: Pick<MockupState, 'width' | 'height'>, side: number): { width: number; height: number } {
  const scale = Math.min(side / Math.min(width, height), LONGEST / Math.max(width, height))
  const even = (length: number) => Math.max(2, 2 * Math.round((length * scale) / 2))
  return { width: even(width), height: even(height) }
}

/** How a size is known by, by its shortest side. */
export const sideName = (side: number): string => (side === 2160 ? '4K' : side === 1440 ? '2K' : `${side}p`)

/** What a file takes up: `640 KB`, `8,4 MB`. */
export function sizeName(bytes: number): string {
  if (bytes < 999_500) return `${Math.max(1, Math.round(bytes / 1_000))} KB`
  const size = bytes / 1_000_000
  return `${size < 99.95 ? size.toFixed(1).replace('.', ',').replace(',0', '') : Math.round(size)} MB`
}

/** How long something is still going to take, which is never known that well. */
export function leftName(ms: number): string {
  if (ms < 5_000) return 'Quedan unos segundos'
  if (ms <= 55_000) return `Quedan unos ${Math.ceil(ms / 5_000) * 5} s`
  const minutes = Math.max(1, Math.round(ms / 60_000))
  return minutes === 1 ? 'Queda más o menos 1 min' : `Quedan unos ${minutes} min`
}
