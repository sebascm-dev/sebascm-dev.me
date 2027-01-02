// Rincón de la tortuga: una roca, un arbusto y sitio para pasear junto al arroyo. El cauce cambia con la
// actividad y con la ventana, así que el sitio se busca sobre el río ya trazado. Módulo puro.

import { nearestOnRiver, type Point, type RiverClearing, type RiverPath } from './river-geometry'

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** Lo que ocupa cada pieza, medido desde la roca */
export const NOOK_PIECES = {
  rock: { x: 0, y: 0, radius: 28 },
  bush: { x: -42, y: 34, radius: 27 },
  /** Donde descansa la tortuga */
  turtle: { x: 16, y: 44, radius: 20 },
} as const

const PIECES = Object.values(NOOK_PIECES)

/** En el rincón de 216 × 96 del móvil queda una franja de hierba a la derecha de la roca. */
export const JOURNEY_NOOK = {
  rock: { x: 72, y: 23 },
  isFree: (x: number, y: number) => x >= 26 && x <= 190 && y >= 26 && y <= 70,
  // Destinos relativos a la roca. El recorrido comprueba también el arbusto.
  strollTarget: (random: () => number) => ({ x: 16 + random() * 100, y: 6 + random() * 39 }),
}

/** Orilla que se respeta (playa y talud), en medias anchuras de agua desde el eje */
const BANK = 1.45
const RING = 8
/** Hasta dónde baja el dibujo del estanque, en fracción de su alto: la orilla izquierda acaba antes que el desagüe */
const POND_RIM = { left: 0.9, outlet: 1, turnsAt: 0.44 }
const MAX_DISTANCE = 420
/** Lo que asoman las piedras, las matas y las piezas de un rincón de proyecto */
const GROVE_AIR = 26

export interface NookSpace {
  path: RiverPath
  /** Rótulos de la gráfica */
  labels: RiverClearing[]
  /** Pozas de proyecto, con su texto */
  groves?: Box[]
  /** Caja del estanque: el rincón va por debajo o a su izquierda */
  pond: Box
  /** Límites: a la izquierda acaba el texto; a la derecha y abajo, la pantalla */
  left: number
  right: number
  bottom: number
}

const isNear = (box: Box, x: number, y: number, reach: number) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.left - box.width), Math.max(box.top - y, 0, y - box.top - box.height)) < reach

/** ¿Cabe el rincón entero en tierra firme, en el recodo del río, con la roca en este punto? */
export function nookFits(rock: Point, { path, labels, groves = [], pond, left, right, bottom }: NookSpace): boolean {
  return PIECES.every(({ x: dx, y: dy, radius }) => {
    const x = rock.x + dx
    const y = rock.y + dy
    if (x - radius < left || x + radius > right || y + radius > bottom) return false
    const u = (x + radius - pond.left) / pond.width
    if (u > 0 && y - radius < pond.top + pond.height * (u < POND_RIM.turnsAt ? POND_RIM.left : POND_RIM.outlet)) return false
    if (labels.some((label) => Math.hypot(x - label.x, y - label.y) < label.radius + radius / 2)) return false
    if (groves.some((box) => isNear(box, x, y, radius + GROVE_AIR))) return false
    const hit = nearestOnRiver(path, x, y)
    if (!hit) return true
    // Siempre del lado del recodo (a la derecha de la corriente): al otro queda arrinconado entre las flores
    const inside = hit.flowX * (y - hit.y) - hit.flowY * (x - hit.x) > 0
    return inside && hit.distance >= hit.half * BANK + radius
  })
}

/** El sitio libre más cercano al preferido, mirando en anillos cada vez mayores; null si no cabe */
export function findNook(preferred: Point, space: NookSpace): Point | null {
  if (nookFits(preferred, space)) return preferred
  for (let reach = RING; reach <= MAX_DISTANCE; reach += RING) {
    const steps = Math.max(8, Math.round((reach * Math.PI * 2) / (RING * 2)))
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2
      const spot = { x: Math.round(preferred.x + Math.cos(angle) * reach), y: Math.round(preferred.y + Math.sin(angle) * reach) }
      if (nookFits(spot, space)) return spot
    }
  }
  return null
}
