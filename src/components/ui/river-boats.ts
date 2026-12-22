// Barquitos de papel: cuánto avanzan río abajo y dónde quedan sobre el cauce. Sin DOM.

import type { RiverPath } from './river-geometry'
import { pointAlong } from './river-reveal'

export const BOAT_COUNT = 3
/** px/s: algo más despacio que la corriente */
export const BOAT_SPEED = 16

/** Repartidos por todo el río desde el principio, para no esperar a que salga el primero */
export function initialDistances(count: number, total: number): number[] {
  return Array.from({ length: count }, (_, i) => (total * (i + 0.35)) / count)
}

/** Al llegar al final vuelve al estanque */
export function advanceBoat(distance: number, dt: number, total: number): number {
  const next = distance + BOAT_SPEED * dt
  return next >= total ? 0 : next
}

/** Sitio y rumbo (grados, el dibujo mira al norte), con un leve vaivén */
export function boatPose(path: RiverPath, distance: number, time: number) {
  const point = pointAlong(path, distance)
  if (!point) return null
  const sway = Math.sin(time * 1.3) * 3
  return {
    x: point.x - point.flowY * sway,
    y: point.y + point.flowX * sway,
    angle: (Math.atan2(point.flowX, -point.flowY) * 180) / Math.PI + Math.sin(time * 1.1) * 6,
  }
}
