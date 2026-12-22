'use client'

// Pájaros que de vez en cuando sobrevuelan toda la escena, con su sombra en el suelo.
// No pinta nada: decide cuándo sale un vuelo, pide turno al director y lo entrega a la capa de animales.

import { useEffect } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { BIRD_FRAMES, createFlight, isFlightOver, nextFlightDelay, sampleBird, type Flight } from './bird-flight'
import { heroCritters, type Critter } from './critter-layer'
import { heroDirector } from './scene-director'

/** Primer vuelo pronto, para que se note que el cielo está vivo */
const FIRST_DELAY_MS = 2500
/** Espera si la pestaña está oculta o la escena está llena */
const RETRY_MS = 3000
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
        const { x, y, angle, frame } = pose
        return [{ src: `/images/scene/bird-${kind}.webp`, frames: BIRD_FRAMES, frame, size, x, y, angle, shadow: SHADOW_OFFSET }]
      })
    },
  }
}

export default function HeroBirds() {
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    let timer = 0
    let removeFlight: (() => void) | null = null
    let disposed = false

    const schedule = (delay: number) => {
      timer = window.setTimeout(launch, delay)
    }

    function launch() {
      const release = document.hidden ? null : heroDirector.request('birds')
      if (!release) return schedule(RETRY_MS)
      const flight = createFlight({ width: window.innerWidth, height: window.innerHeight })
      removeFlight = heroCritters.add(
        flightCritter(flight, () => {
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
    }
  }, [reducedMotion])

  return null
}
