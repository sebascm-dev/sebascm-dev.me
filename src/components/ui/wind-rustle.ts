'use client'

// Árboles, juncos, arbustos y nenúfares acusan la misma ráfaga que la hierba, cuando les llega el frente.

import { useEffect } from 'react'
import { gustArrival, gustReach, SETTLE, springBack, WIND, type Gust } from './wind'
import { windClock } from './wind-clock'

/** Lo que ya se mece en reposo y, con `scene-gust`, lo que solo se mueve con las ráfagas */
const PLANTS = '.scene-sway, .scene-bob, .scene-gust'
/** Por debajo de esto no se nota */
const FAINT = 0.12
const FRAMES = 22

/** Cuánto cede una planta: las grandes se desplazan más y giran menos */
export function rustleFrames(size: number, amount: number): Keyframe[] {
  const shift = Math.min(4.5, 1.5 + size / 60) * amount
  const turn = Math.max(1.6, 6 - size / 36) * amount
  return Array.from({ length: FRAMES + 1 }, (_, i) => {
    // El último fotograma, quieta del todo: si no, daría un salto al acabar
    const lean = i === FRAMES ? 0 : springBack((i / FRAMES) * SETTLE)
    return { transform: `translate(${(WIND.x * lean * shift).toFixed(2)}px, ${(WIND.y * lean * shift).toFixed(2)}px) rotate(${(lean * turn).toFixed(2)}deg)` }
  })
}

export function rustlePlants(gust: Gust, garden: HTMLElement, origin: { left: number; top: number }) {
  const now = performance.now() / 1000
  for (const plant of garden.querySelectorAll<HTMLElement>(PLANTS)) {
    const box = plant.getBoundingClientRect()
    if (!box.width) continue
    const x = box.left + box.width / 2 - origin.left
    const y = box.top + box.height / 2 - origin.top
    const amount = gustReach(gust, x, y)
    if (amount < FAINT) continue
    // Se suma a la animación que ya tenga
    plant.animate?.(rustleFrames(box.width, amount), {
      delay: (gustArrival(gust, x, y) - now) * 1000,
      duration: SETTLE * 1000,
      composite: 'add',
    })
  }
}

export function useWindRustle(active: boolean) {
  useEffect(() => {
    if (!active) return
    return windClock.subscribe((gust) => {
      const hero = document.getElementById('hero')
      if (!hero) return
      const origin = hero.getBoundingClientRect()
      rustlePlants(gust, hero, origin)
      // En escritorio, los árboles, arbustos, juncos y nenúfares se portalan a document.body con data-hero-garden.
      document.querySelectorAll<HTMLElement>('[data-hero-garden]').forEach((garden) => {
        rustlePlants(gust, garden, origin)
      })
    })
  }, [active])
}
