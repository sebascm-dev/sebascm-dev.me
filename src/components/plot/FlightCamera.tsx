'use client'

// La cámara que recorre el valle con el scroll. Va un poco por detrás del dedo, como una de verdad, y solo hay
// bucle mientras le queda camino.

import { useEffect, useRef } from 'react'
import { BEDTIME } from '@/components/ui/day-clock'
import { useNight } from '@/components/ui/use-night'
import { COVER, type GroveTheme } from '@/lib/project-plot'
import { useReducedMotion } from '@/lib/use-reduced-motion'
import { camera, clamp, fitZoom, flightKeys, guidePath, HOME_Y, PERIOD, planFlight, presence, ramp, type ScenePlan } from './flight-path'
import { drawEarth } from './flight-earth'
import { DUCK_CELL, WALK_FRAMES, heading, SITTING, turnTowards } from './guide-steps'
import plot from './plot.module.css'

/** Segundos que tarda la cámara en recuperar dos tercios de lo que le falta */
const LAG = 0.085
const LINE_DELAY = 0.11
/** A partir de aquí ya son nubes: se deshacen antes, que de cerca solo empañan */
const SKY = 300
/** Lo que tarda en asomar el bosque de alrededor al llegar del Hero, en milisegundos */
const BLOOM = 700
/** Donde manda el claro de la portada no sale el bosque que se repite */
const CLEARING = { half: 250, top: HOME_Y - 190, bottom: HOME_Y + 330 }

export default function FlightCamera({ plan, theme }: { plan: ScenePlan[]; theme: GroveTheme }) {
  const ref = useRef<HTMLSpanElement>(null)
  const still = useReducedMotion()
  const isAsleep = useNight() >= BEDTIME
  const shape = JSON.stringify(plan)

  useEffect(() => {
    const section = ref.current?.parentElement
    if (still || !section) return
    const find = <T extends HTMLElement>(name: string) => [...section.querySelectorAll<T>(`[data-flight-${name}]`)]
    const [[stage], [mark], [world], [land], [home], [dusk], [fog], [guide], [flock]] = ['stage', 'mark', 'world', 'land', 'home', 'dusk', 'fog', 'guide', 'flock'].map((name) => find(name))
    const [canvas, trail] = land.querySelectorAll('canvas')
    let updateTrail: ((snap: number) => void) | undefined
    const shots = find('shot')
    const figures = shots.map((shot) => shot.querySelector<HTMLElement>('figure')!)
    const paints = shots.map((shot) => shot.querySelector<HTMLElement>('[data-plot-paint]')!)
    const alphas = paints.map(() => -1)
    const pictures = paints.map((frame) => frame.querySelector('img'))
    const high = find('high').map((element) => ({
      element, x: Number(element.dataset.x), y: Number(element.dataset.y), z: Number(element.dataset.flightHigh), rises: 'rises' in element.dataset, shown: '',
    }))
    const words = [...section.querySelectorAll<HTMLElement>('[data-plot-words]')].map((panel) => ({ panel, lines: [...panel.children] as HTMLElement[], over: 0 }))
    const scenes: ScenePlan[] = JSON.parse(shape)
    let flight = planFlight(scenes)
    let lead = guidePath(flight)
    let pose = camera(flightKeys(flight, { width: 1600, height: 850, px: 4, home: { ax: 0.3, ay: 0.4 } }))
    let [width, height, px, depth] = [0, 0, 0, 0]
    let t: number | null = null
    let target: number | null = null
    let [before, frame, turn, walked, risen, bloomed] = [0, 0, 0, 0, -1, 0]
    let duck = lead(-1)

    const stop = new AbortController()
    let waiting = 0
    // Pintar el suelo cuesta: se espera a que la cámara que baja del Hero se haya posado
    const settle = () => {
      if (document.documentElement.dataset.dive) waiting = window.setTimeout(settle, 80)
      else
        void drawEarth(canvas, trail, theme, stop.signal).then((update) => {
          updateTrail = update
          if (stop.signal.aborted) return
          bloomed = performance.now()
          wake()
        })
    }

    const measure = () => {
      const [frameBox, box] = [stage.getBoundingClientRect(), mark.getBoundingClientRect()]
      ;[width, height, px] = [stage.offsetWidth, stage.offsetHeight, box.width / COVER.width]
      if (!width || !height || !px) return
      // Se amplifica el lienzo ya pintado, sin crear una superficie del tamaño del valle a escala de pantalla.
      canvas.style.transform = trail.style.transform = `scale(${px})`
      depth = height * 1.5
      stage.style.perspective = `${depth}px`
      for (const word of words) {
        const { paddingTop, paddingBottom } = getComputedStyle(word.panel)
        const inner = word.lines.reduce((sum, line) => sum + line.offsetHeight + (parseFloat(getComputedStyle(line).marginTop) || 0), 0)
        word.over = Math.max(0, inner - word.panel.clientHeight + (parseFloat(paddingTop) || 0) + (parseFloat(paddingBottom) || 0))
        word.panel.toggleAttribute('data-long', word.over > 0)
      }
      // Un texto que no cabe pasa al ritmo del scroll: el vuelo le hace sitio
      flight = planFlight(scenes, words.map(({ over }) => over / height))
      lead = guidePath(flight)
      section.style.setProperty('--length', (flight.end + 1).toFixed(3))
      const view = { width, height, px, home: { ax: (box.left - frameBox.left + box.width / 2) / width, ay: (box.top - frameBox.top + box.height / 2) / height } }
      pose = camera(flightKeys(flight, view))
      // Cada captura se dibuja ya al tamaño con el que se va a leer: ampliada después, saldría borrosa
      figures.forEach((figure, i) => {
        const dense = Math.max(1, fitZoom(flight.shots[i], view))
        figure.style.setProperty('--px', `${(px * dense).toFixed(3)}px`)
        figure.style.setProperty('--shrink', (1 / dense).toFixed(5))
      })
      wake()
    }

    const paint = (now: number) => {
      const at = pose(t!)
      const [pitch, roll] = [(at.pitch * Math.PI) / 180, (at.roll * Math.PI) / 180]
      const push = depth * (1 - 1 / at.zoom)
      world.style.transform = `translate3d(${((at.ax - 0.5) * width) / at.zoom}px, ${((at.ay - 0.5) * height) / at.zoom}px, ${push}px) rotateX(${at.pitch}deg) rotateZ(${at.roll}deg) translate3d(${-at.x * px}px, ${-at.y * px}px, 0)`

      // El suelo y el bosque siguen a la cámara a saltos de un dibujo entero: no se nota y nunca se acaban
      const snap = Math.round(at.y / PERIOD) * PERIOD
      updateTrail?.(snap)
      land.style.transform = `translate3d(0, ${snap * px}px, 0)`
      const rise = Number(ramp(t!, 0, 0.5).toFixed(3))
      const bloom = bloomed ? clamp((now - bloomed) / BLOOM) : 0
      for (const item of high) {
        const y = item.rises ? item.y : item.y + snap
        const isCleared = !item.rises && Math.abs(item.x) < CLEARING.half && y > CLEARING.top && y < CLEARING.bottom
        if (item.rises && rise !== risen) item.element.style.setProperty('--rise', String(rise))
        const [dx, dy, dz] = [(item.x - at.x) * px, (y - at.y) * px, item.z * px * (item.rises ? rise : 1)]
        const turned = dx * Math.sin(roll) + dy * Math.cos(roll)
        const gap = depth - push - turned * Math.sin(pitch) - dz * Math.cos(pitch)
        // Lo que está a punto de tocar el objetivo se deshace
        const nearest = item.z > SKY ? 0.4 : 0.12
        const shown = isCleared || gap < depth * nearest ? '0' : (clamp((gap / depth - nearest) / 0.3) * (item.rises ? 1 : bloom * (1 - ramp(Math.abs(y - at.y), 490, 630)))).toFixed(2)
        if (shown === item.shown) continue
        item.shown = shown
        item.element.style.opacity = shown
        item.element.style.display = Number(shown) === 0 ? 'none' : ''
      }
      risen = rise
      const sight = 1250 / Math.max(0.5, at.zoom)
      home.style.visibility = Math.abs(HOME_Y - at.y) < sight ? 'visible' : 'hidden'

      let near = 0
      flight.shots.forEach(({ y, from }, i) => {
        const visible = Math.abs(y - at.y) < Math.min(sight, 900)
        const display = visible ? 'block' : 'none'
        if (shots[i].style.display !== display) shots[i].style.display = display
        if (!visible) return
        if (Math.abs(from - t!) < 2 && pictures[i]?.loading === 'lazy') pictures[i]!.loading = 'eager'
        const opacity = ramp(t!, from - 0.96, from - 0.34)
        if (alphas[i] !== opacity) {
          alphas[i] = opacity
          paints[i].style.opacity = opacity.toFixed(3)
        }
      })

      flight.scenes.forEach(({ from, to }, i) => {
        // La primera ya está puesta al llegar, y la última se queda
        const [start, finish] = [i === 0 ? -9 : from, i === flight.scenes.length - 1 ? 1e4 : to]
        // Rodeando la portada no se sale de ella
        const isHome = flight.scenes[i + 1]?.kind === 'home'
        near = Math.max(near, presence(t!, start, isHome ? flight.scenes[i + 1].from + 0.1 : finish, 0.24))
        const word = words[i]
        if (!word) return
        const leaving = 1 - ramp(t!, finish - 0.02, finish + 0.2)
        const shown = presence(t!, start, finish)
        word.panel.style.willChange = t! > start - 0.8 && t! < finish + 0.4 ? 'opacity' : ''
        if (shown === 0 && word.panel.style.visibility === 'hidden') return
        word.panel.style.opacity = shown.toFixed(3)
        word.panel.style.visibility = shown > 0 ? 'visible' : 'hidden'
        word.panel.style.pointerEvents = shown > 0.6 ? 'auto' : 'none'
        const pan = -clamp((t! - from - 0.14) * height, 0, word.over)
        word.lines.forEach((line, n) => {
          const enter = ramp(t!, start - 0.18 + n * LINE_DELAY * 0.5, start + 0.05 + n * LINE_DELAY * 0.5)
          line.style.opacity = Math.min(enter, leaving).toFixed(3)
          line.style.translate = `0 ${((1 - enter) * 46 - (1 - leaving) * 60 + pan).toFixed(1)}px`
        })
      })

      fog.style.opacity = clamp(0.035 + at.pitch / 65).toFixed(3)
      // De noche, lo que se está leyendo queda alumbrado
      dusk.style.opacity = (0.4 - near * 0.12).toFixed(3)

      const next = lead(t!)
      const [dx, dy] = [next.x - duck.x, next.y - duck.y]
      const step = Math.hypot(dx, dy)
      const shot = flight.shots.find(({ from, to }) => t! > from - 0.14 && t! < to)
      const isResting = shot || t! < 0.2
      walked += step
      turn = turnTowards(turn, step > 0.15 ? heading(dx, dy) : shot ? (shot.x < 0 ? 12 : 4) : turn)
      duck = next
      guide.style.transform = `translate3d(${next.x * px}px, ${next.y * px}px, ${2 * px}px)`
      const body = guide.querySelector<HTMLElement>('[data-guide-duck]')
      if (body) body.style.backgroundPosition = `${-turn * DUCK_CELL * px}px ${-(step > 0.15 ? Math.floor(walked / 3) % WALK_FRAMES : isResting ? SITTING : 0) * DUCK_CELL * px}px`

      // Las golondrinas cruzan por delante cada vez que la cámara levanta el vuelo
      const pass = ((t! * 0.42) % 1 + 1) % 1
      flock.style.opacity = ((1 - near) * ramp(pass, 0, 0.22) * (1 - ramp(pass, 0.78, 1))).toFixed(2)
      flock.style.transform = `translate3d(${(at.x + (pass - 0.5) * 620) * px}px, ${(at.y + 40 - pass * 150) * px}px, ${70 * px}px) rotate(76deg)`
      return bloomed > 0 && bloom < 1
    }

    const tick = (now: number) => {
      frame = 0
      // Sin medir todavía no se sabe por dónde va
      if (!width || !height || !px) return
      const goal = clamp(-section.getBoundingClientRect().top / height, 0, flight.end + 0.6)
      const seconds = Math.min(0.05, before ? (now - before) / 1000 : 0.016)
      before = now
      // Dos filtros en serie suavizan la aceleración de la rueda y el frenado del gesto táctil.
      if (t === null || target === null) t = target = goal
      const blend = 1 - Math.exp(-seconds / LAG)
      target += (goal - target) * blend
      const limit = seconds * (2.1 + Math.max(0, Math.abs(goal - t) - 3) * 1.6)
      t += clamp((target - t) * blend, -limit, limit)
      const isDone = Math.abs(goal - t) < 0.0002 && Math.abs(goal - target) < 0.0002
      if (isDone) t = target = goal
      const isBlooming = paint(now)
      if (!isDone || isBlooming) frame = requestAnimationFrame(tick)
      else before = 0
    }
    const wake = () => {
      frame ||= requestAnimationFrame(tick)
    }

    /** Con el teclado se puede llegar a un enlace de una escena que no se ve: la cámara va hasta ella */
    const follow = ({ target }: FocusEvent) => {
      const i = words.findIndex(({ panel }) => panel.contains(target as Node))
      const scene = flight.scenes[i]
      if (!scene || t === null || (t > scene.from - 0.05 && (t < scene.to || i === words.length - 1))) return
      const scroller = section.closest('[data-plot-overlay]') ?? document.scrollingElement
      scroller?.scrollBy({ top: section.getBoundingClientRect().top + (scene.from + 0.1) * height, behavior: 'instant' })
    }

    const observer = new ResizeObserver(measure)
    // También los textos: el apartado técnico se despliega
    for (const element of [stage, mark, ...words.flatMap(({ lines }) => lines)]) observer.observe(element)
    document.addEventListener('scroll', wake, { capture: true, passive: true })
    section.addEventListener('focusin', follow)
    settle()
    return () => {
      stop.abort()
      delete canvas.dataset.ready
      canvas.width = trail.width = 0
      for (const shot of shots) {
        shot.style.display = ''
      }
      home.style.visibility = ''
      for (const figure of figures) {
        figure.style.removeProperty('--px')
        figure.style.removeProperty('--shrink')
      }
      for (const { panel, lines } of words) {
        for (const property of ['opacity', 'visibility', 'pointer-events', 'will-change']) panel.style.removeProperty(property)
        for (const line of lines) {
          line.style.opacity = ''
          line.style.translate = ''
        }
      }
      for (const paint of paints) paint.style.opacity = ''
      clearTimeout(waiting)
      observer.disconnect()
      document.removeEventListener('scroll', wake, { capture: true })
      section.removeEventListener('focusin', follow)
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
