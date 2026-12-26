'use client'

// Lo que cambia en el paisaje de la ficha: la luz de la hora, las mariposas y el gorrión de día, y las
// luciérnagas de noche. Todo son animaciones del navegador: no hay ningún bucle propio.

import { useEffect, useMemo, useRef } from 'react'
import { sceneFilter } from '@/components/ui/ambience'
import { BEDTIME } from '@/components/ui/day-clock'
import { useNight } from '@/components/ui/use-night'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import type { GroveTheme } from '@/lib/project-plot'
import styles from './plot.module.css'

interface Critter {
  sheet: string
  cell: number
  frames: number
  /** Orden y duración de los fotogramas */
  beat: number
  x: number
  y: number
  /** Puntos por los que pasa, en píxeles de arte desde el primero */
  route: { x: number; y: number }[]
  seconds: number
  offset: number
}

/** Azar que da siempre lo mismo: el servidor y el navegador tienen que coincidir */
function dice(seed: number) {
  let state = seed
  return () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
}

const COLORS = ['amber', 'cyan', 'rose', 'violet', 'lemon', 'white']
const BUTTERFLIES: Record<GroveTheme, number> = { slab: 4, blanket: 14, raft: 3 }
const FIREFLIES = 14

/** Revolotean por el borde de la captura, sin ponerse delante de ella */
function butterflies(theme: GroveTheme): Critter[] {
  const random = dice(theme.length * 97 + 5)
  return Array.from({ length: BUTTERFLIES[theme] }, (_, i) => {
    const side = i % 4
    const along = random()
    const [x, y] = [
      [along * 200 - 4, -20 - random() * 14],
      [206 + random() * 12, along * 120],
      // A los lados del tablón: más abajo empieza el texto
      [along < 0.5 ? -14 + along * 40 : 166 + along * 40, 130 + random() * 24],
      [-20 - random() * 22, along * 120],
    ][side]
    const steps = Array.from({ length: 5 }, () => ({ x: (random() - 0.5) * (side % 2 ? 16 : 60), y: (random() - 0.5) * (side % 2 ? 60 : 20) }))
    return {
      sheet: `butterfly-${COLORS[i % COLORS.length]}`, cell: 10, frames: 4, beat: 0.34 + random() * 0.2,
      x, y, route: [{ x: 0, y: 0 }, ...steps, { x: 0, y: 0 }], seconds: 9 + random() * 7, offset: random(),
    }
  })
}

const pixels = (value: number) => `calc(${value.toFixed(1)} * var(--px))`

function Flyer({ critter: { sheet, cell, frames, beat, x, y, route, seconds, offset } }: { critter: Critter }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const element = ref.current
    const body = element?.firstElementChild
    if (!element?.animate || !body) return
    const turns = route.map((point, i) => {
      const next = route[(i + 1) % route.length]
      return (Math.atan2(next.y - point.y, next.x - point.x) * 180) / Math.PI + 90
    })
    const animations = [
      element.animate(
        route.map((point, i) => ({ transform: `translate(${pixels(point.x)}, ${pixels(point.y)}) rotate(${turns[i]}deg)`, easing: 'ease-in-out' })),
        { duration: seconds * 1000, delay: -offset * seconds * 1000, iterations: Infinity }
      ),
      body.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], { duration: beat * 1000, easing: `steps(${frames})`, iterations: Infinity }),
    ]
    return () => animations.forEach((animation) => animation.cancel())
  }, [route, seconds, offset, beat, frames])

  return (
    <span ref={ref} data-plot-art="" className="absolute block overflow-hidden" style={{ left: `calc(var(--x) + ${pixels(x)})`, top: `calc(var(--y) + ${pixels(y)})`, width: pixels(cell), height: pixels(cell) }}>
      <span className="block h-full" style={{ width: `${frames * 100}%`, backgroundImage: `url(/images/scene/${sheet}.webp)`, backgroundSize: '100% 100%', imageRendering: 'pixelated' }} />
    </span>
  )
}

function Firefly({ seed }: { seed: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const spot = useMemo(() => {
    const random = dice(seed * 7919 + 13)
    const angle = random() * Math.PI * 2
    return {
      x: 96 + Math.cos(angle) * (116 + random() * 34),
      y: 66 + Math.sin(angle) * (82 + random() * 40),
      route: Array.from({ length: 4 }, () => [(random() - 0.5) * 30, (random() - 0.5) * 26]),
      seconds: 14 + random() * 10,
      blink: 2.6 + random() * 2.4,
    }
  }, [seed])

  useEffect(() => {
    const element = ref.current
    if (!element?.animate) return
    const stops = [[0, 0], ...spot.route, [0, 0]]
    const animations = [
      element.animate(stops.map(([x, y]) => ({ transform: `translate(${pixels(x)}, ${pixels(y)})`, easing: 'ease-in-out' })), { duration: spot.seconds * 1000, iterations: Infinity }),
      // Largo rato apagada y un destello, como en el Hero
      element.animate([{ opacity: 0.08 }, { opacity: 0.08, offset: 0.35 }, { opacity: 1, offset: 0.55 }, { opacity: 0.75, offset: 0.7 }, { opacity: 0.08 }], { duration: spot.blink * 1000, delay: -seed * 700, iterations: Infinity }),
    ]
    return () => animations.forEach((animation) => animation.cancel())
  }, [spot, seed])

  return (
    <span ref={ref} className="absolute block opacity-10" style={{ left: `calc(var(--x) + ${pixels(spot.x)})`, top: `calc(var(--y) + ${pixels(spot.y)})` }}>
      <span className="absolute rounded-full" style={{ inset: pixels(-9), background: 'radial-gradient(circle, rgba(214,255,120,0.34), rgba(190,240,90,0.1) 40%, transparent 70%)' }} />
      <span className="absolute bg-[#ecffa6]" style={{ width: 'var(--px)', height: 'var(--px)' }} />
    </span>
  )
}

export default function PlotLife({ theme }: { theme: GroveTheme }) {
  const night = useNight()
  const still = useReducedMotion()
  const flyers = useMemo(() => butterflies(theme), [theme])
  const filter = sceneFilter(night, false)

  return (
    <>
      {filter && (
        <style>{`article[data-plot-theme]{--night:${night}}[data-plot-art]{filter:${filter}}[data-plot-sign]{filter:brightness(${(1 - night * 0.25).toFixed(2)})}[data-plot-cover] img,[data-plot-print] img{filter:brightness(${(1 - night * 0.26).toFixed(2)}) saturate(${(1 - night * 0.12).toFixed(2)})}`}</style>
      )}
      <div aria-hidden="true" className={styles.dusk} style={{ opacity: night * 0.5 }} />
      {!still && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[3]">
          {night < BEDTIME && flyers.map((critter, i) => <Flyer key={i} critter={critter} />)}
          {night > 0.4 && Array.from({ length: FIREFLIES }, (_, i) => <Firefly key={i} seed={i + 1} />)}
        </div>
      )}
    </>
  )
}
