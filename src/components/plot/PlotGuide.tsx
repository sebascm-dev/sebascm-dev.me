'use client'

// Quien enseña el camino: un patito de la familia del Hero baja por la senda al ritmo del scroll y se sienta a
// esperar. De noche la familia duerme y va delante una luciérnaga. Solo hay bucle mientras se mueve. Donde empieza
// el vuelo le toma el relevo el de FlightCamera.

import { useEffect, useRef } from 'react'
import { BEDTIME } from '@/components/ui/day-clock'
import { useNight } from '@/components/ui/use-night'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { COVER } from '@/lib/project-plot'
import { DUCK_CELL, heading, SITTING, turnTowards, WALK_FRAMES } from './guide-steps'
import styles from './plot.module.css'

/** A qué altura de la pantalla va */
const EYE_LINE = 0.62
/** Lo que tarda en sentarse, en milisegundos */
const REST = 900

export default function PlotGuide() {
  const ref = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()
  const isAsleep = useNight() >= BEDTIME

  useEffect(() => {
    const guide = ref.current
    const page = guide?.closest('article')
    const cover = page?.querySelector('[data-plot-cover]')
    if (!guide || !page || !cover) return
    let [px, path, first, last] = [0, 0, 0, 0]
    let flights: { from: number; to: number }[] = []
    let y: number | null = null
    let [turn, walked, before, restedAt, frame] = [0, 0, 0, 0, 0]

    const measure = () => {
      const { top, left } = page.getBoundingClientRect()
      const box = cover.getBoundingClientRect()
      px = box.width / COVER.width
      path = box.left - left + box.width / 2
      first = box.bottom - top + 74 * px
      last = page.offsetHeight - 40 * px
      flights = [...page.querySelectorAll('[data-plot-flight]')].map((flight) => {
        const side = flight.getBoundingClientRect()
        return { from: side.top - top, to: side.bottom - top }
      })
      wake()
    }

    const tick = (now: number) => {
      frame = 0
      const seconds = Math.min(0.05, before ? (now - before) / 1000 : 0.016)
      before = now
      const view = window.innerHeight
      const goal = Math.min(last, Math.max(first, view * EYE_LINE - page.getBoundingClientRect().top))
      // Si el salto es grande, sale ya desde el borde de la pantalla
      if (y === null) y = goal
      else if (Math.abs(goal - y) > view) y = goal - Math.sign(goal - y) * view
      const gap = goal - y
      const isMoving = Math.abs(gap) > px
      let pose = 0
      if (isMoving) {
        const step = Math.sign(gap) * Math.min(Math.abs(gap), Math.max(34 * px, Math.abs(gap) * 4.2) * seconds)
        y += step
        walked += Math.abs(step)
        turn = turnTowards(turn, heading(0, step))
        pose = Math.floor(walked / (2.6 * px)) % WALK_FRAMES
        restedAt = 0
      } else {
        restedAt ||= now
        turn = turnTowards(turn, 0)
        if (now - restedAt > REST) pose = SITTING
      }
      const at = y
      guide.style.visibility = flights.some(({ from, to }) => at > from && at < to) ? 'hidden' : ''
      guide.style.transform = `translate3d(${Math.round(path)}px, ${Math.round(y)}px, 0)`
      const duck = guide.querySelector<HTMLElement>('[data-plot-art]')
      if (duck) duck.style.backgroundPosition = `${-turn * DUCK_CELL * px}px ${-pose * DUCK_CELL * px}px`
      if (isMoving || now - restedAt <= REST) frame = requestAnimationFrame(tick)
      else before = 0
    }
    const wake = () => {
      frame ||= requestAnimationFrame(tick)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(page)
    // En captura: lo que se desplaza es la página o la ficha abierta encima del Hero
    document.addEventListener('scroll', wake, { capture: true, passive: true })
    return () => {
      observer.disconnect()
      document.removeEventListener('scroll', wake, { capture: true })
      cancelAnimationFrame(frame)
    }
  }, [still, isAsleep])

  if (still) return null
  return (
    <div ref={ref} aria-hidden="true" className={styles.guide}>
      {isAsleep ? <span key="lantern" className={styles.lantern} /> : <span key="duck" data-plot-art="" className={styles.duck} />}
    </div>
  )
}
