import { expect, it, vi } from 'vitest'
import { createWindClock } from '../wind-clock'

it('mantiene el frente y su hora al pasar del Hero a la ficha', () => {
  const clock = createWindClock(() => 0.5)
  const hero = { left: 0, top: 0, width: 900, height: 600 }
  const plot = { left: 250, top: 340, width: 950, height: 650 }
  const notify = vi.fn()
  clock.subscribe(notify)
  expect(clock.advance(hero, 1)).toEqual([])
  const [gust] = clock.advance(hero, 4)
  expect(notify).toHaveBeenCalledOnce()
  expect(clock.advance(plot, 4.1, false)[0]).toBe(gust)
  expect(clock.advance(plot, 9, false).at(-1)?.born).toBe(9)
  expect(notify).toHaveBeenCalledOnce()
})
