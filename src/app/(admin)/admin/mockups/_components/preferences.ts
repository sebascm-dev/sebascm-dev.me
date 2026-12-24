'use client'

// What is remembered of the studio from one visit to the next, in this browser.

import { useCallback, useState } from 'react'

const keyOf = (name: string) => `mockup-studio:${name}`

/** @param revive Puts right what was kept, by whichever version of the studio, or gives what there is at first. */
export function usePreference<T extends object>(name: string, revive: (kept: unknown) => T): [T, (patch: Partial<T>) => void] {
  const [value, store] = useState(() => {
    try {
      return revive(JSON.parse(localStorage.getItem(keyOf(name)) ?? 'null'))
    } catch {
      return revive(null)
    }
  })
  const change = useCallback(
    (patch: Partial<T>) =>
      store((now) => {
        const next = { ...now, ...patch }
        try {
          localStorage.setItem(keyOf(name), JSON.stringify(next))
        } catch {
          // It is only a preference.
        }
        return next
      }),
    [name],
  )
  return [value, change]
}
