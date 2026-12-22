'use client'

// Barquitos de papel que bajan por el río. Son adorno: ni enlazan ni cuentan nada.
// Van en el mismo contenedor que el río, así que comparten coordenadas y scroll con él.

import { useEffect, useRef } from 'react'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { advanceBoat, BOAT_COUNT, boatPose, initialDistances } from './river-boats'
import type { RiverPath } from './river-geometry'

const SPRITE = '/images/scene/boat.webp'
const SIZE = 32
const FRAMES = 4

export default function RiverBoats({ path }: { path: RiverPath }) {
  const reducedMotion = useReducedMotion()
  const boatRefs = useRef<(HTMLSpanElement | null)[]>([])
  const distancesRef = useRef<number[]>([])

  useEffect(() => {
    const distances = distancesRef.current
    // Si el río se ha acortado al cambiar de tamaño, se vuelven a repartir
    if (!distances.length || distances.some((distance) => distance >= path.total)) {
      distancesRef.current = initialDistances(BOAT_COUNT, path.total)
    }
    let rafId = 0
    let last = performance.now()
    let clock = 0

    const place = (i: number) => {
      const boat = boatRefs.current[i]
      const pose = boatPose(path, distancesRef.current[i], clock + i * 1.7)
      if (!boat || !pose) return
      boat.style.transform = `translate3d(${pose.x}px, ${pose.y}px, 0) rotate(${pose.angle}deg)`
      boat.style.backgroundPositionX = `${-(Math.floor(clock * 5 + i) % FRAMES) * SIZE}px`
    }

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      clock += dt
      for (let i = 0; i < BOAT_COUNT; i++) {
        distancesRef.current[i] = advanceBoat(distancesRef.current[i], dt, path.total)
        place(i)
      }
    }

    for (let i = 0; i < BOAT_COUNT; i++) place(i)
    if (!reducedMotion) rafId = window.requestAnimationFrame(frame)
    return () => window.cancelAnimationFrame(rafId)
  }, [path, reducedMotion])

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden xl:block">
      {Array.from({ length: BOAT_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(node) => {
            boatRefs.current[i] = node
          }}
          data-testid="river-boat"
          className="absolute left-0 top-0 -ml-4 -mt-4 block h-8 w-8"
          style={{
            backgroundImage: `url(${SPRITE})`,
            backgroundSize: `${SIZE * FRAMES}px ${SIZE}px`,
            imageRendering: 'pixelated',
          }}
        />
      ))}
    </div>
  )
}
