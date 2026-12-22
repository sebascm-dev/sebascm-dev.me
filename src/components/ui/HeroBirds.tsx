'use client'

// Pájaros que de vez en cuando sobrevuelan toda la escena, con su sombra en el suelo.
// La sombra, separada del cuerpo, es lo que transmite la altura en una vista cenital.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import {
  BIRD_FRAMES,
  createFlight,
  isFlightOver,
  nextFlightDelay,
  sampleBird,
  type BirdPose,
  type Flight,
} from './bird-flight'

/** Primer vuelo pronto, para que se note que el cielo está vivo */
const FIRST_DELAY_MS = 2500
/** Desplazamiento de la sombra respecto al pájaro */
const SHADOW_OFFSET = { x: 34, y: 56 }

const emptySubscribe = () => () => {}

function place(element: HTMLElement | null, pose: BirdPose | null, size: number, dx = 0, dy = 0) {
  if (!element) return
  element.style.visibility = pose ? 'visible' : 'hidden'
  if (!pose) return
  element.style.transform = `translate3d(${pose.x - size / 2 + dx}px, ${pose.y - size / 2 + dy}px, 0) rotate(${pose.angle}deg)`
  element.style.backgroundPosition = `${-pose.frame * size}px 0`
}

export default function HeroBirds() {
  const reducedMotion = useReducedMotion()
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  const [flight, setFlight] = useState<Flight | null>(null)
  const birdRefs = useRef<(HTMLDivElement | null)[]>([])
  const shadowRefs = useRef<(HTMLDivElement | null)[]>([])

  // Con el cielo vacío, programa el siguiente vuelo
  const hasFlownRef = useRef(false)
  useEffect(() => {
    if (flight || reducedMotion) return
    const delay = hasFlownRef.current ? nextFlightDelay() * 1000 : FIRST_DELAY_MS
    const launch = () => {
      // Con la pestaña oculta no se lanza nada: se reintenta más tarde
      if (document.hidden) {
        timer = window.setTimeout(launch, delay)
        return
      }
      hasFlownRef.current = true
      setFlight(createFlight({ width: window.innerWidth, height: window.innerHeight }))
    }
    let timer = window.setTimeout(launch, delay)
    return () => window.clearTimeout(timer)
  }, [flight, reducedMotion])

  useEffect(() => {
    if (!flight) return
    let rafId = 0
    let elapsed = 0
    let last = performance.now()

    const draw = (now: number) => {
      // Se acumula con tope: al volver a la pestaña el vuelo sigue donde estaba
      elapsed += Math.min(0.05, (now - last) / 1000)
      last = now
      flight.members.forEach((member, i) => {
        const pose = sampleBird(flight, member, elapsed)
        place(birdRefs.current[i], pose, flight.spec.size)
        place(shadowRefs.current[i], pose, flight.spec.size, SHADOW_OFFSET.x, SHADOW_OFFSET.y)
      })
      if (isFlightOver(flight, elapsed)) setFlight(null)
      else rafId = window.requestAnimationFrame(draw)
    }

    rafId = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(rafId)
  }, [flight])

  if (!hydrated || reducedMotion || !flight) return null

  const { size, kind } = flight.spec
  const sprite = {
    width: size,
    height: size,
    visibility: 'hidden' as const,
    backgroundImage: `url(/images/scene/bird-${kind}.webp)`,
    backgroundSize: `${size * BIRD_FRAMES}px ${size}px`,
    imageRendering: 'pixelated' as const,
  }

  return createPortal(
    <div data-testid="hero-birds" aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] overflow-hidden">
      {flight.members.map((_, i) => (
        <div key={`shadow-${i}`}>
          <div
            ref={(el) => {
              shadowRefs.current[i] = el
            }}
            className="absolute left-0 top-0 opacity-45 brightness-0"
            style={sprite}
          />
          <div
            ref={(el) => {
              birdRefs.current[i] = el
            }}
            className="absolute left-0 top-0"
            style={sprite}
          />
        </div>
      ))}
    </div>,
    document.body
  )
}
