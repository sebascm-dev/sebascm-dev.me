import type { GroundBox } from './ground'
import { isGustOver, MAX_GUSTS, nextGustDelay, planGust, type Gust } from './wind'

/** El paisaje conserva su reloj al pasar del Hero a la ficha. */
export function createWindClock(random = Math.random) {
  const listeners = new Set<(gust: Gust) => void>()
  let active: Gust[] = []
  let next: number | undefined
  return {
    get active() { return active },
    advance(view: GroundBox, now: number, announce = true) {
      next ??= now + 2.6
      active = active.filter((gust) => !isGustOver(gust, now))
      if (now >= next) {
        next = now + nextGustDelay(random)
        if (active.length < MAX_GUSTS) {
          const gust = planGust(view, now, random)
          active.push(gust)
          if (announce) listeners.forEach((listener) => listener(gust))
        }
      }
      return active
    },
    subscribe(listener: (gust: Gust) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export const windClock = createWindClock()
