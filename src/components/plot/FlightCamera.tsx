'use client'

// La cámara que recorre el valle con el scroll. Va un poco por detrás del dedo, como una de verdad, y solo hay
// bucle mientras le queda camino. Todo lo que mueve son transformaciones y opacidades: nada obliga a repintar salvo
// los brochazos de la captura, que van a saltos.

import { useEffect, useRef } from 'react'
import { BEDTIME } from '@/components/ui/day-clock'
import { useNight } from '@/components/ui/use-night'
import { COVER, type GroveTheme } from '@/lib/project-plot'
import type { StopShape } from '@/lib/project-stops'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { camera, clamp, flightKeys, guidePath, PERIOD, planFlight, presence, ramp } from './flight-path'
import { drawEarth } from './flight-earth'
import { DUCK_CELL, WALK_FRAMES, heading, SITTING, turnTowards } from './guide-steps'
import plot from './plot.module.css'

/** Fotogramas de la hoja con la que se pinta una captura */
const STROKES = 15
/** Segundos que tarda la cámara en recuperar dos tercios de lo que le falta */
const LAG = 0.13
const LINE_DELAY = 0.11
/** Pantallas de antelación con las que se prepara: si no, subir el suelo a la tarjeta gráfica se notaría al llegar */
const MARGIN = 3

export default function FlightCamera({ plan, theme }: { plan: { shapes: StopShape[]; hasWords: boolean }[]; theme: GroveTheme }) {
  const ref = useRef<HTMLSpanElement>(null)
  const still = useReducedMotion()
  const isAsleep = useNight() >= BEDTIME
  const shape = JSON.stringify(plan)

  useEffect(() => {
    const section = ref.current?.parentElement
    const cover = section?.closest('article')?.querySelector('[data-plot-cover]')
    if (still || !section || !cover) return
    const find = <T extends HTMLElement>(name: string) => [...section.querySelectorAll<T>(`[data-flight-${name}]`)]
    const [stage] = find('stage')
    const [world] = find('world')
    const [land] = find('land')
    const [fog] = find('fog')
    const [bars] = find('bars')
    const [guide] = find('guide')
    const [flock] = find('flock')
    const shots = find('shot')
    const paints = shots.map((shot) => shot.querySelector<HTMLElement>('[data-plot-paint]')!)
    const pictures = paints.map((frame) => frame.querySelector('img'))
    const high = find('high').map((element) => ({ element, x: Number(element.dataset.x), y: Number(element.dataset.y), z: Number(element.dataset.flightHigh), shown: '' }))
    const words = [...section.querySelectorAll<HTMLElement>('[data-plot-words]')].map((panel) => ({ panel, lines: [...panel.children] as HTMLElement[], over: 0 }))
    const flight = planFlight(JSON.parse(shape))
    const lead = guidePath(flight)
    let pose = camera(flightKeys(flight, { width: 1600, height: 850, px: 4, path: 0.3 }))
    let [width, height, px, depth] = [0, 0, 0, 0]
    let t: number | null = null
    let [before, frame, turn, walked, isOn] = [0, 0, 0, 0, true]
    let duck = lead(-1)

    const stop = new AbortController()
    let rehearsal = 0
    const isSeen = () => {
      const { top, bottom } = section.getBoundingClientRect()
      return top < height && bottom > 0
    }
    /** La primera vez que se dibuja algo así, la tarjeta gráfica se para a prepararse. Mejor ahora, invisible y con la
     * página quieta, que a mitad del vuelo */
    const rehearse = () => {
      if (stop.signal.aborted || isSeen() || document.documentElement.dataset.dive) return
      const [{ from, to }, next = { from }] = flight.shots
      const takes = [-0.5, 0.2, 0.42, from, to, (to + next.from) / 2, flight.end - 0.6]
      Object.assign(stage.style, { position: 'fixed', inset: '0', width: '100vw', opacity: '0.012', pointerEvents: 'none' })
      world.style.display = ''
      const roll = () => {
        const take = takes.shift()
        if (take === undefined || isSeen()) {
          Object.assign(stage.style, { position: '', inset: '', width: '', opacity: '', pointerEvents: '' })
          isOn = true
          t = null
          wake()
          return
        }
        t = take
        paint()
        rehearsal = requestAnimationFrame(roll)
      }
      roll()
    }
    let waiting = 0
    void drawEarth(land.querySelector('canvas')!, theme, stop.signal).then(() => (waiting = window.setTimeout(rehearse, 1200)))

    const measure = () => {
      const box = cover.getBoundingClientRect()
      ;[width, height, px] = [stage.offsetWidth, stage.offsetHeight, box.width / COVER.width]
      depth = height * 1.5
      stage.style.perspective = `${depth}px`
      pose = camera(flightKeys(flight, { width, height, px, path: (box.left - section.getBoundingClientRect().left + box.width / 2) / width }))
      for (const { element, x, y, z } of high) element.style.translate = `${(x - Number(element.style.getPropertyValue('--w')) / 2) * px}px ${(y - Number(element.style.getPropertyValue('--h')) / 2) * px}px ${z * px}px`
      for (const word of words) {
        const inner = word.lines.reduce((sum, line) => sum + line.offsetHeight + parseFloat(getComputedStyle(line).marginTop), 0)
        word.over = Math.max(0, inner - word.panel.clientHeight * 0.84)
      }
      wake()
    }

    const paint = () => {
      const at = pose(t!)
      const [pitch, roll] = [(at.pitch * Math.PI) / 180, (at.roll * Math.PI) / 180]
      const push = depth * (1 - 1 / at.zoom)
      world.style.transform = `translate3d(${((at.ax - 0.5) * width) / at.zoom}px, ${((at.ay - 0.5) * height) / at.zoom}px, ${push}px) rotateX(${at.pitch}deg) rotateZ(${at.roll}deg) translate3d(${-at.x * px}px, ${-at.y * px}px, 0)`

      // El suelo y el bosque siguen a la cámara a saltos de un dibujo entero: no se nota y nunca se acaban
      const snap = Math.round(at.y / PERIOD) * PERIOD
      land.style.transform = `translate3d(0, ${snap * px}px, 0)`
      for (const item of high) {
        const [dx, dy, dz] = [(item.x - at.x) * px, (item.y + snap - at.y) * px, item.z * px]
        const turned = dx * Math.sin(roll) + dy * Math.cos(roll)
        const gap = depth - push - turned * Math.sin(pitch) - dz * Math.cos(pitch)
        // Lo que está a punto de tocar el objetivo se deshace
        const shown = gap < depth * 0.12 ? '0' : clamp((gap / depth - 0.12) / 0.3).toFixed(2)
        if (shown === item.shown) continue
        item.shown = shown
        item.element.style.opacity = shown
        item.element.style.display = shown === '0' ? 'none' : ''
      }

      let near = 0
      flight.shots.forEach(({ y, from, to }, i) => {
        near = Math.max(near, presence(t!, from, to, 0.24))
        shots[i].style.visibility = Math.abs(y - at.y) < 1250 / Math.max(0.5, at.zoom) ? 'visible' : 'hidden'
        if (from - t! < 3 && pictures[i]?.loading === 'lazy') pictures[i]!.loading = 'eager'
        const stroke = Math.round(clamp((t! - from + 0.3) / 0.4) * STROKES)
        paints[i].style.maskPosition = `0 ${((stroke / STROKES) * 100).toFixed(2)}%`
      })

      flight.scenes.forEach(({ from, to }, i) => {
        const word = words[i]
        if (!word) return
        const leaving = 1 - ramp(t!, to - 0.02, to + 0.2)
        const shown = Math.min(presence(t!, from, to), 1)
        word.panel.style.opacity = shown.toFixed(3)
        word.panel.style.pointerEvents = shown > 0.6 ? 'auto' : 'none'
        const pan = -word.over * ramp(t!, from + 0.12, to - 0.05)
        word.lines.forEach((line, n) => {
          const enter = ramp(t!, from - 0.18 + n * LINE_DELAY * 0.5, from + 0.05 + n * LINE_DELAY * 0.5)
          line.style.opacity = Math.min(enter, leaving).toFixed(3)
          line.style.translate = `0 ${((1 - enter) * 46 - (1 - leaving) * 60 + pan).toFixed(1)}px`
        })
      })

      const inside = Math.min(ramp(t!, -0.45, 0.25), 1 - ramp(t!, flight.end - 0.2, flight.end + 0.3))
      const travel = inside * (1 - near)
      bars.style.setProperty('--closed', travel.toFixed(3))
      fog.style.opacity = (inside * clamp(at.pitch / 48)).toFixed(3)
      // Al entrar y al salir, los bordes se funden con el paisaje de la página
      const edge = 1 - Math.min(ramp(t!, -0.2, 0), 1 - ramp(t!, flight.end, flight.end + 0.2))
      stage.style.maskImage = edge > 0.01 ? `linear-gradient(transparent, #000 ${edge * 22}%, #000 ${100 - edge * 22}%, transparent)` : 'none'

      const next = lead(t!)
      const [dx, dy] = [next.x - duck.x, next.y - duck.y]
      const step = Math.hypot(dx, dy)
      const shot = flight.shots.find(({ from, to }) => t! > from - 0.14 && t! < to)
      walked += step
      turn = turnTowards(turn, step > 0.15 ? heading(dx, dy) : shot ? (shot.x < 0 ? 12 : 4) : turn)
      duck = next
      guide.style.transform = `translate3d(${next.x * px}px, ${next.y * px}px, ${2 * px}px)`
      const body = guide.querySelector<HTMLElement>('[data-guide-duck]')
      if (body) body.style.backgroundPosition = `${-turn * DUCK_CELL * px}px ${-(step > 0.15 ? Math.floor(walked / 3) % WALK_FRAMES : shot ? SITTING : 0) * DUCK_CELL * px}px`

      // Las golondrinas cruzan por delante cada vez que la cámara levanta el vuelo
      const pass = ((t! * 0.62) % 1 + 1) % 1
      flock.style.opacity = travel.toFixed(2)
      flock.style.transform = `translate3d(${(at.x + (pass - 0.5) * 620) * px}px, ${(at.y + 40 - pass * 150) * px}px, ${70 * px}px) rotate(76deg)`
    }

    const tick = (now: number) => {
      frame = 0
      const goal = -section.getBoundingClientRect().top / height
      const isNear = goal > -1 - MARGIN && goal < flight.end + 1 + MARGIN
      if (isNear !== isOn) {
        isOn = isNear
        world.style.display = isNear ? '' : 'none'
      }
      if (!isNear) {
        t = goal
        before = 0
        return
      }
      const seconds = Math.min(0.05, before ? (now - before) / 1000 : 0.016)
      before = now
      // Con un salto grande no se recorre todo: aparece cerca y llega
      if (t === null) t = goal
      else if (Math.abs(goal - t) > 2.5) t = goal - Math.sign(goal - t) * 0.8
      t += (goal - t) * (1 - Math.exp(-seconds / LAG))
      const isDone = Math.abs(goal - t) < 0.0004
      if (isDone) t = goal
      paint()
      if (!isDone) frame = requestAnimationFrame(tick)
      else before = 0
    }
    const wake = () => {
      frame ||= requestAnimationFrame(tick)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    observer.observe(cover)
    document.addEventListener('scroll', wake, { capture: true, passive: true })
    return () => {
      stop.abort()
      clearTimeout(waiting)
      cancelAnimationFrame(rehearsal)
      observer.disconnect()
      document.removeEventListener('scroll', wake, { capture: true })
      cancelAnimationFrame(frame)
    }
  }, [still, shape, theme])

  // El guía se dibuja aquí, y no en el servidor, porque depende de la hora
  useEffect(() => {
    const guide = ref.current?.parentElement?.querySelector<HTMLElement>('[data-flight-guide]')
    if (!guide) return
    const body = document.createElement('span')
    body.className = isAsleep ? plot.lantern : plot.duck
    if (!isAsleep) Object.assign(body.dataset, { guideDuck: '', plotArt: '' })
    guide.replaceChildren(body)
  }, [isAsleep])

  return <span ref={ref} hidden />
}
