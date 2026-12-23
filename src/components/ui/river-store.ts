// Puente entre el río (pintado dentro del Hero) y el pato (que se mueve en coordenadas de pantalla).
// Se lee la posición del contenedor en cada consulta, así que sigue siendo válido al hacer scroll.

import type { RiverCourse } from './duck-route'
import { nearestOnRiver, type RiverClearing, type RiverMouth, type RiverPath } from './river-geometry'
import { hasWaterArrived } from './river-reveal'

export interface RiverSample {
  /** Punto del eje más cercano, en coordenadas de pantalla */
  x: number
  y: number
  flowX: number
  flowY: number
}

export interface DuckRiver {
  /** Datos de la corriente bajo un punto de la pantalla, o null si ahí no hay agua */
  sample: (clientX: number, clientY: number) => RiverSample | null
  /** Punto del río a la vista al que merece la pena nadar o caminar */
  pickPoint: (x: number, y: number, random: () => number) => { x: number; y: number } | null
  ripple: (clientX: number, clientY: number, strength: number) => void
  /** Cauce del estanque a la boca del prado, en pantalla; null mientras no se pueda recorrer entero */
  course?: () => RiverCourse | null
}

export interface RiverRegistration {
  element: Element
  path: RiverPath
  /** Boca que da al prado, si la hay */
  mouth?: RiverMouth | null
  /** Rótulos de la gráfica: ahí no se pone nada */
  clearings?: RiverClearing[]
  /** Hasta dónde ha llegado el agua (distancia desde el nacimiento); Infinity con el río completo */
  front: () => number
  /** Onda en coordenadas del contenedor */
  addRipple: (x: number, y: number, strength: number) => void
}

/** Margen de orilla: el pato solo flota cuando está claramente dentro del agua */
const WATER_RATIO = 0.82

let current: RiverRegistration | null = null
let version = 0
const listeners = new Set<() => void>()

function changed() {
  version += 1
  listeners.forEach((listener) => listener())
}

/** Avisa cuando el río aparece, cambia de cauce o desaparece */
export function subscribeRiver(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** 0 sin río; cambia con cada cauce nuevo */
export const riverVersion = () => (current ? version : 0)

/** Registra el río visible; devuelve la función que lo retira */
export function registerRiver(registration: RiverRegistration): () => void {
  current = registration
  changed()
  return () => {
    if (current !== registration) return
    current = null
    changed()
  }
}

/** Cauce, boca y avance del agua, en coordenadas del Hero: con esto se pinta el terreno */
export const riverStage = (): Pick<RiverRegistration, 'path' | 'mouth' | 'clearings' | 'front'> | null => current

export interface RiverEntry {
  /** Primer punto donde ya se flota, frente a la boca */
  water: { x: number; y: number }
  /** Arena seca justo encima, donde esperar o sacudirse */
  land: { x: number; y: number }
  /** Media longitud de orilla sin obstáculos */
  reach: number
  /** Falso mientras el agua no haya llegado hasta aquí */
  ready: boolean
}

/** Paso entre el prado y el río, en coordenadas de pantalla; null si no hay río o no pasa bajo el prado */
export function riverEntry(): RiverEntry | null {
  if (!current?.mouth) return null
  const box = current.element.getBoundingClientRect()
  const { x, y, half, normalX, normalY, reach, along } = current.mouth
  const at = (halves: number) => ({
    x: x + normalX * half * halves + box.left,
    y: y + normalY * half * halves + box.top,
  })
  return { water: at(0.6), land: at(2), reach, ready: hasWaterArrived(along, current.front()) }
}

export const heroRiver: DuckRiver = {
  sample(clientX, clientY) {
    if (!current) return null
    const box = current.element.getBoundingClientRect()
    const hit = nearestOnRiver(current.path, clientX - box.left, clientY - box.top)
    if (!hit || hit.distance > hit.half * WATER_RATIO) return null
    // El cauce que el agua aún no ha abierto es tierra firme
    if (!hasWaterArrived(hit.along, current.front())) return null
    return { x: hit.x + box.left, y: hit.y + box.top, flowX: hit.flowX, flowY: hit.flowY }
  },

  pickPoint(x, y, random) {
    if (!current) return null
    const box = current.element.getBoundingClientRect()
    const front = current.front()
    const { lengths, vertices } = current.path
    const candidates = vertices
      .filter((_, i) => hasWaterArrived(lengths[i], front))
      .map((v) => ({ x: v.x + box.left, y: v.y + box.top }))
      .filter((p) => {
        const distance = Math.hypot(p.x - x, p.y - y)
        return (
          p.x > 40 && p.x < window.innerWidth - 40 &&
          p.y > 40 && p.y < window.innerHeight - 40 &&
          distance > 90 && distance < 460
        )
      })
    if (candidates.length === 0) return null
    return candidates[Math.floor(random() * candidates.length) % candidates.length]
  },

  ripple(clientX, clientY, strength) {
    if (!current) return
    const box = current.element.getBoundingClientRect()
    current.addRipple(clientX - box.left, clientY - box.top, strength)
  },

  course() {
    const entry = riverEntry()
    if (!current?.mouth || !entry?.ready) return null
    const box = current.element.getBoundingClientRect()
    const { lengths, vertices } = current.path
    const { along } = current.mouth
    return {
      points: vertices
        .filter((_, i) => lengths[i] <= along)
        .map((v) => ({ x: v.x + box.left, y: v.y + box.top, half: v.half })),
      water: entry.water,
      land: entry.land,
    }
  },
}

/** El mismo río visto en coordenadas del documento, para quien se mueve con la página */
export function documentRiver(river: DuckRiver, scroll: () => number = () => window.scrollY): DuckRiver {
  const lower = <P extends { y: number }>(point: P, by: number): P => ({ ...point, y: point.y + by })
  return {
    sample(x, y) {
      const by = scroll()
      const hit = river.sample(x, y - by)
      return hit && lower(hit, by)
    },
    pickPoint(x, y, random) {
      const by = scroll()
      const found = river.pickPoint(x, y - by, random)
      return found && lower(found, by)
    },
    ripple: (x, y, strength) => river.ripple(x, y - scroll(), strength),
    course() {
      const course = river.course?.()
      if (!course) return null
      const by = scroll()
      return {
        points: course.points.map((point) => lower(point, by)),
        water: lower(course.water, by),
        land: lower(course.land, by),
      }
    },
  }
}
