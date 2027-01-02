'use client'

// Pájaros que de vez en cuando sobrevuelan toda la escena, con su sombra en el suelo.
// No pinta nada: decide cuándo sale un vuelo, pide turno al director y lo entrega a la capa de animales.

import { useEffect } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
  BIRD_FRAMES,
  createFlight,
  createNestFlight,
  isFlightOver,
  nextFlightDelay,
  sampleBird,
  type Flight,
} from './bird-flight'
import { heroCritters, type Critter } from './critter-layer'
import { BEDTIME } from './day-clock'
import { heroDirector } from './scene-director'
import { isScenePaused } from './scene-clock'
import { sceneSky } from './scene-sky'
import { storkNest } from './stork-nest'

/** Primer vuelo pronto, para que se note que el cielo está vivo */
const FIRST_DELAY_MS = 2500
/** Espera si la pestaña está oculta o la escena está llena */
const RETRY_MS = 3000
/** De noche se mira de tarde en tarde si ya ha amanecido */
const NIGHT_RETRY_MS = 30_000
/** Desplazamiento de la sombra respecto al pájaro */
const SHADOW_OFFSET = { dx: 34, dy: 56 }

function flightCritter(flight: Flight, onDone: () => void): Critter {
  const { size, kind } = flight.spec
  let elapsed = 0
  return {
    onDone,
    step(dt) {
      elapsed += dt
      if (isFlightOver(flight, elapsed)) return null
      return flight.members.flatMap((member) => {
        const pose = sampleBird(flight, member, elapsed)
        if (!pose) return []
        const { x, y, angle, frame, altitude } = pose
        const shadow = { dx: SHADOW_OFFSET.dx * altitude, dy: SHADOW_OFFSET.dy * altitude }
        return [{ src: `/images/scene/bird-${kind}.webp`, frames: BIRD_FRAMES, frame, size, x, y, angle, shadow }]
      })
    },
  }
}

/**
 * Con nido a la vista, la cigüeña sale de él y el vuelo siguiente es siempre su regreso.
 * El primero es de golondrinas, para que al llegar se la vea en casa.
 */
function nextFlight(first: boolean): Flight {
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  // El nido va con la página; el pájaro vuela sobre la ventana
  const perch = storkNest.position
  const nest = perch && { x: perch.x, y: perch.y - window.scrollY }
  if (nest && !storkNest.atHome) return createNestFlight(nest, viewport, 'in')
  let flight = createFlight(viewport)
  while (first && flight.spec.kind === 'stork') flight = createFlight(viewport)
  if (!nest || flight.spec.kind !== 'stork') return flight
  storkNest.setHome(false)
  return createNestFlight(nest, viewport, 'out')
}

export default function HeroBirds() {
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    let timer = 0
    let removeFlight: (() => void) | null = null
    let disposed = false
    let first = true

    const schedule = (delay: number) => {
      timer = window.setTimeout(launch, delay)
    }

    function launch() {
      // De noche no vuela nadie; solo vuelve la cigüeña si le ha pillado fuera
      if (sceneSky.night >= BEDTIME && storkNest.atHome) return schedule(NIGHT_RETRY_MS)
      const release = document.hidden || isScenePaused() ? null : heroDirector.request('birds')
      if (!release) return schedule(RETRY_MS)
      const flight = nextFlight(first)
      first = false
      removeFlight = heroCritters.add(
        flightCritter(flight, () => {
          if (flight.perch === 'to') storkNest.setHome(true)
          release()
          removeFlight = null
          if (!disposed) schedule(nextFlightDelay() * 1000)
        })
      )
    }

    schedule(FIRST_DELAY_MS)
    return () => {
      disposed = true
      window.clearTimeout(timer)
      removeFlight?.()
      storkNest.setHome(true)
    }
  }, [reducedMotion])

  return null
}
