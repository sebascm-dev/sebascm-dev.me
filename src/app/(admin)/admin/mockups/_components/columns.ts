'use client'

// How wide the settings at each side are, and how large what is in them is
// seen. It is the style sheet that lays them out (--column and --scale); this
// is for the pictures that are drawn to fill them.

import { useSyncExternalStore } from 'react'

/** What the padding of a column takes from what is in it. */
const PADDING = 20

type Columns = {
  /** On screen, in px. */
  width: number
  /** How much larger than laid out the settings are seen. */
  scale: number
  /** Of what fills a column, in px of its own, before it is made larger. */
  inside: number
}

const columns = (width: number, scale: number): Columns => ({ width, scale, inside: width / scale - PADDING })

/** From here on there is width to spare. */
export const WIDE = '(min-width: 2200px)'
export const COLUMNS = columns(264, 1)
/** Larger by an eighth, so that what measures 8 px stays on whole ones. */
export const WIDE_COLUMNS = columns(360, 1.125)

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function useColumns(): Columns {
  const wide = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  )
  return wide ? WIDE_COLUMNS : COLUMNS
}
