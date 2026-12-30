'use client'

// Puente entre la vida del estanque (pond-life.ts, en coordenadas del documento) y el navegador:
// le cuenta quién anda cerca y dónde hay agua, y entrega sus sprites a la capa de animales.

import { useEffect } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { heroCritters, type Critter } from './critter-layer'
import type { DuckSceneObjects, PondRect } from './duck-ai'
import { createPondLife, isDiurnal, type LifeWorld, type Point } from './pond-life'
import { groves } from './grove-store'
import { heroRiver } from './river-store'
import { BEDTIME } from './day-clock'
import { heroDirector } from './scene-director'
import { scenePresence } from './scene-presence'
import { sceneSky } from './scene-sky'

/** La escena de tierra solo existe a partir de este ancho */
const WIDE_QUERY = '(min-width: 1280px)'

interface HeroPondLifeProps {
  getPondRect: () => PondRect | null
  getSpots: () => DuckSceneObjects | null
  isNavigable: (u: number, v: number) => boolean
  /** Onda en el estanque, en coordenadas 0..1 */
  onRipple: (u: number, v: number, strength?: number) => void
  /** Gotas, en coordenadas de ventana */
  onSplash: (x: number, y: number) => void
}

/** La manta, si algún proyecto la tiene */
function picnicSpot(): LifeWorld['picnic'] {
  const place = groves().find(({ kind }) => kind.theme === 'blanket')
  if (!place) return null
  // Con el rótulo dentro, que tampoco hay que taparlo
  const { pool, text } = place
  const height = text.top + text.height - pool.top
  return { x: pool.left + pool.width / 2, y: pool.top + height / 2, width: pool.width + 24, height: height + 12 }
}

export default function HeroPondLife({ getPondRect, getSpots, isNavigable, onRipple, onSplash }: HeroPondLifeProps) {
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion || typeof window.matchMedia !== 'function') return
    const wide = window.matchMedia(WIDE_QUERY)
    let pointer: Point | null = null
    let remove: (() => void) | null = null

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY }
    }
    const onLeave = () => {
      pointer = null
    }

    /** El mundo tal como está ahora, pasado a coordenadas del documento */
    const readWorld = (): LifeWorld => {
      const scroll = window.scrollY
      const lower = (p: Point): Point => ({ x: p.x, y: p.y + scroll })
      const rect = getPondRect()
      const pond = rect && { ...rect, top: rect.top + scroll }
      const spots = getSpots()
      const uvOf = (x: number, y: number) => pond && { u: (x - pond.left) / pond.width, v: (y - pond.top) / pond.height }

      return {
        screen: { left: 0, top: scroll, width: window.innerWidth, height: window.innerHeight },
        ducks: [...scenePresence.ducks, ...scenePresence.deer].map(lower),
        pointer: pointer && lower(pointer),
        pond,
        isPondWater: (x, y) => {
          const uv = uvOf(x, y)
          return Boolean(uv && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1 && isNavigable(uv.u, uv.v))
        },
        river: {
          sample: (x, y) => {
            const hit = heroRiver.sample(x, y - scroll)
            return hit && { ...hit, y: hit.y + scroll }
          },
          pickPoint: (random) => {
            const found = heroRiver.pickPoint(random() * window.innerWidth, random() * window.innerHeight, random)
            return found && lower(found)
          },
        },
        lilypads: spots?.lilypads ?? [],
        feeder: spots?.feeder ?? null,
        rock: spots?.turtleRock ?? null,
        home: spots?.home ?? null,
        picnic: picnicSpot(),
        requestTurn: (id) => heroDirector.request(id),
        splash: (x, y, strength) => {
          const uv = uvOf(x, y)
          if (uv && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) onRipple(uv.u, uv.v, strength)
          else heroRiver.ripple(x, y - scroll, strength)
          onSplash(x, y - scroll)
        },
      }
    }

    const start = () => {
      const { animals, meadowButterfly } = createPondLife()
      const life: Critter = {
        step(dt) {
          const world = readWorld()
          const scroll = window.scrollY
          const night = sceneSky.night >= BEDTIME
          const sprites = animals.flatMap((animal) => {
            if (!night || !isDiurnal(animal)) return animal.step(dt, world)
            // Si le pilla la noche a medio llegar, suelta el turno que tuviera
            animal.dispose()
            return []
          })
          const butterfly = night ? null : meadowButterfly.position
          scenePresence.butterfly = butterfly && { x: butterfly.x, y: butterfly.y - scroll }
          return sprites.map((sprite) => ({ ...sprite, y: sprite.y - scroll }))
        },
        onDone: () => {
          animals.forEach((animal) => animal.dispose())
          scenePresence.butterfly = null
        },
      }
      return heroCritters.add(life)
    }

    const sync = () => {
      if (wide.matches && !remove) remove = start()
      else if (!wide.matches && remove) {
        remove()
        remove = null
      }
    }

    sync()
    wide.addEventListener('change', sync)
    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    return () => {
      wide.removeEventListener('change', sync)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      remove?.()
    }
  }, [reducedMotion, getPondRect, getSpots, isNavigable, onRipple, onSplash])

  return null
}
