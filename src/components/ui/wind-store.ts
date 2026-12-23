// El viento es uno solo para toda la escena: aquí se decide cuándo sopla y se avisa a cada capa de hierba
// del trozo que tiene que repintar. Un único reloj a pocos fotogramas, como la animación de un sprite.

import type { GroundArea, GroundBox } from './ground'
import { createBreeze, gustLanes, isGustOver, nextGustDelay, overlap, planGust, type Breeze, type Gust } from './wind'

export interface GrassLayer {
  /** Caja de la capa, en píxeles de arte relativos al Hero */
  area: GroundArea
  /** Repinta un trozo con el viento que hace; sin viento, tal como es */
  paint: (area: GroundArea, breeze: Breeze | null) => void
}

const FRAME_MS = 1000 / 14
/** Calma al entrar: primero corre el agua */
const FIRST_GUST = 2.2

const layers = new Set<GrassLayer>()
let gusts: Gust[] = []
/** Instante en que puede volver a soplar en cada zona */
let lanes: number[] = []
let touched: GroundArea[] = []
let breeze: Breeze | null = null
let rafId = 0
let last = -Infinity

/** El viento de ahora mismo, para las capas que además se repintan por su cuenta */
export const currentBreeze = () => breeze

/** Parte del Hero que se ve, en píxeles CSS relativos a él; null si no se ve nada */
function visiblePart(): GroundBox | null {
  const hero = document.getElementById('hero')
  if (!hero) return null
  const box = hero.getBoundingClientRect()
  const top = Math.max(0, -box.top)
  const height = Math.min(box.height, window.innerHeight - box.top) - top
  return height > 80 ? { left: 0, top, width: box.width, height } : null
}

function frame(ms: number) {
  rafId = window.requestAnimationFrame(frame)
  if (ms - last < FRAME_MS || document.hidden) return
  last = ms
  const now = ms / 1000
  const waiting = gusts.length === 0
  gusts = gusts.filter((gust) => !isGustOver(gust, now))

  if (lanes.length === 0) lanes = [now + FIRST_GUST]
  if (lanes.some((at) => now >= at)) {
    const view = visiblePart()
    if (view) {
      const count = gustLanes(view.width)
      lanes = Array.from({ length: count }, (_, i) => {
        const at = lanes[i] ?? now + nextGustDelay(Math.random)
        if (now < at) return at
        const gust = planGust(view, now, Math.random)
        gusts.push(gust)
        return now + gust.life + nextGustDelay(Math.random)
      })
    }
  }

  if (waiting && gusts.length === 0 && touched.length === 0) return
  breeze = createBreeze(gusts, now)
  // Lo que sopla ahora y lo que soplaba antes, que tiene que volver a su sitio
  const areas = [...(breeze?.areas ?? []), ...touched]
  touched = breeze?.areas ?? []
  for (const layer of layers) {
    for (const area of mergeAreas(areas)) {
      const part = overlap(area, layer.area)
      if (part) layer.paint(part, breeze)
    }
  }
}

/** Une las zonas que se pisan, para no pintar dos veces lo mismo */
export function mergeAreas(areas: GroundArea[]): GroundArea[] {
  const merged: GroundArea[] = []
  for (const area of areas) {
    let current = area
    for (let i = merged.length - 1; i >= 0; i--) {
      if (!overlap(merged[i], current)) continue
      const [other] = merged.splice(i, 1)
      const x = Math.min(other.x, current.x)
      const y = Math.min(other.y, current.y)
      current = {
        x,
        y,
        width: Math.max(other.x + other.width, current.x + current.width) - x,
        height: Math.max(other.y + other.height, current.y + current.height) - y,
      }
      // Al crecer puede alcanzar a otra que ya se había descartado
      i = merged.length
    }
    merged.push(current)
  }
  return merged
}

/** Apunta una capa de hierba al viento; devuelve la función que la quita */
export function registerGrass(layer: GrassLayer): () => void {
  layers.add(layer)
  if (layers.size === 1) rafId = window.requestAnimationFrame(frame)
  return () => {
    layers.delete(layer)
    if (layers.size > 0) return
    window.cancelAnimationFrame(rafId)
    gusts = []
    lanes = []
    touched = []
    breeze = null
  }
}
