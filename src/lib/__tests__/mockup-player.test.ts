import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClock } from '@/app/(admin)/admin/mockups/_components/player'
import { createDoc } from '@/lib/mockup'

/** A screen that asks for its frames when told to. */
let now = 0
let next: FrameRequestCallback | null = null
beforeEach(() => {
  now = 0
  next = null
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    next = callback
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = null
  })
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** Lets some ms go by, with a frame every so often, and counts the moments that are shown. */
function watch(clock: ReturnType<typeof createClock>, ms: number, every: number) {
  const seen: number[] = []
  const leave = clock.subscribe(() => {
    if (clock.get().moment.at !== seen.at(-1)) seen.push(clock.get().moment.at)
  })
  for (const end = now + ms; now + every <= end; ) {
    now += every
    next?.(now)
  }
  leave()
  return seen
}

const film = () => {
  const doc = createDoc()
  const [slide] = doc.slides
  return { ...doc, animated: true, slides: [{ ...slide, animation: { ...slide.animation, duration: 60_000 } }] }
}

describe('the clock of the film', () => {
  it('shows as many moments as the screen has frames', () => {
    const clock = createClock(film())
    clock.play()
    expect(watch(clock, 1_000, 1_000 / 60).length).toBeGreaterThanOrEqual(59)
  })

  it.each([60, 90, 120, 144, 240])('shows thirty a second in the light mode on a screen of %d Hz, without losing time', (rate) => {
    const clock = createClock(film())
    clock.lighten(true)
    clock.play()
    const seen = watch(clock, 4_000, 1_000 / rate)
    expect(seen.length / 4).toBeGreaterThan(28.5)
    expect(seen.length / 4).toBeLessThan(31)
    // The last one may still be waiting for its turn.
    expect(clock.get().moment.at).toBeGreaterThan(4_000 - 1_000 / 25)
    expect(clock.get().moment.at).toBeLessThanOrEqual(4_000)
  })

  it('goes back to every frame once the light mode is off', () => {
    const clock = createClock(film())
    clock.lighten(true)
    clock.play()
    watch(clock, 500, 1_000 / 60)
    clock.lighten(false)
    expect(watch(clock, 1_000, 1_000 / 60).length).toBeGreaterThanOrEqual(58)
  })

  it('knows when the film is seen in jerks', () => {
    const clock = createClock(film())
    clock.play()
    watch(clock, 5_000, 1_000 / 30)
    expect(clock.get().jerky).toBe(false)
    watch(clock, 3_000, 1_000 / 15)
    expect(clock.get().jerky).toBe(true)
  })

  it('takes neither a slow start nor a window that was hidden for that', () => {
    const clock = createClock(film())
    clock.play()
    watch(clock, 1_000, 200)
    watch(clock, 3_000, 1_000 / 60)
    now += 60_000
    watch(clock, 3_000, 1_000 / 60)
    clock.pause()
    now += 10_000
    clock.play()
    watch(clock, 3_000, 1_000 / 60)
    expect(clock.get().jerky).toBe(false)
  })
})
