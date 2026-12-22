// Aparición del río del Hero: reloj del frente de agua y terrones que saltan con él.
// Lógica pura (sin DOM ni WebGL). Las distancias se miden río abajo desde el desagüe del estanque.

import type { RiverPath } from './river-geometry'

/** Espera a que el estanque se haya fundido en pantalla antes de soltar el agua */
const REVEAL_DELAY = 0.35
/** Duración del avance; el agua cruza el borde izquierdo en torno al segundo 6 */
const REVEAL_SECONDS = 6.8
/** El frente sigue más allá del final para que el agua turbia se aclare también en el último tramo */
const REVEAL_OVERSHOOT = 1.18
/** Distancia (px) que tarda el agua en ser honda tras pasar el frente: antes el pato no flota */
const SHALLOW_FRONT = 40

/** Arranca y termina con brío (nunca parado) y corre más por el centro */
export function easeFront(t: number): number {
  const x = Math.max(0, Math.min(1, t))
  return 0.45 * x + 0.55 * x * x * (3 - 2 * x)
}

export function isRevealOver(elapsed: number): boolean {
  return elapsed >= REVEAL_DELAY + REVEAL_SECONDS
}

/** Distancia recorrida por el frente a los `elapsed` segundos; Infinity cuando el río ya está hecho */
export function revealFront(elapsed: number, total: number): number {
  if (isRevealOver(elapsed)) return Infinity
  return easeFront((elapsed - REVEAL_DELAY) / REVEAL_SECONDS) * total * REVEAL_OVERSHOOT
}

/** Velocidad mínima del agua que persigue al scroll, y cuánto acelera cuanto más atrás se queda (1/s) */
const CHASE_SPEED = 260
const CHASE_GAIN = 2.6

/**
 * Frente que persigue una meta (hasta dónde se ha bajado la página). Nunca retrocede: el cauce ya
 * abierto se queda abierto. Al rebasar el final devuelve Infinity, como el río terminado.
 */
export function chaseFront(front: number, goal: number, dt: number, total: number): number {
  if (front === Infinity) return front
  const from = Math.max(0, front)
  const next = Math.min(Math.max(from, goal), from + (CHASE_SPEED + Math.max(0, goal - from) * CHASE_GAIN) * dt)
  return next >= total * REVEAL_OVERSHOOT ? Infinity : next
}

/** Meta que da el río por terminado, con la cola turbia ya aclarada */
export const finishedFront = (total: number) => total * REVEAL_OVERSHOOT + 1

/** Velocidad media del frente (px/s): da escala a la zona agrietada y a la cola turbia */
export function frontPace(total: number): number {
  return Math.max(80, (total * REVEAL_OVERSHOOT) / REVEAL_SECONDS)
}

/** ¿Hay ya agua suficiente a esa distancia del nacimiento? */
export function hasWaterArrived(along: number, front: number): boolean {
  return along <= front - SHALLOW_FRONT
}

/** Cuánto ha salido (0..1) una piedra o mata cuando el frente la ha rebasado */
export function decorationGrowth(along: number, front: number, pace: number): number {
  if (front === Infinity) return 1
  return Math.max(0, Math.min(1, (front - along) / (pace * 0.35)))
}

/** Escala con un pequeño rebote, para que las piedras parezcan quedar al descubierto de golpe */
export function popScale(growth: number): number {
  if (growth <= 0) return 0
  if (growth >= 1) return 1
  const x = growth - 1
  return 1 + 2.7 * x * x * x + 1.7 * x * x
}

/**
 * Opacidad CSS de un rótulo que aparece al llegar el agua. El avance llega por la variable
 * `--river-front`, así que React no vuelve a renderizar; sin la variable, el rótulo se ve entero.
 */
export function arrivalOpacity(along: number): string {
  return `clamp(0, calc((var(--river-front, 1000000) - ${Math.round(along)}) / 70), 1)`
}

export interface FrontPoint {
  x: number
  y: number
  half: number
  flowX: number
  flowY: number
}

/** Punto del eje a una distancia dada del nacimiento, o null si está fuera del cauce */
export function pointAlong(path: RiverPath, along: number): FrontPoint | null {
  if (path.vertices.length < 2 || along < 0 || along > path.total) return null
  let low = 1
  let high = path.vertices.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (path.lengths[middle] < along) low = middle + 1
    else high = middle
  }
  const a = path.vertices[low - 1]
  const b = path.vertices[low]
  const span = path.lengths[low] - path.lengths[low - 1]
  if (span <= 0) return null
  const t = (along - path.lengths[low - 1]) / span
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    half: a.half + (b.half - a.half) * t,
    flowX: (b.x - a.x) / span,
    flowY: (b.y - a.y) / span,
  }
}

export interface SprayParticle {
  kind: 'clod' | 'drop'
  x: number
  y: number
  /** Altura sobre el suelo: en vista cenital se lee por la sombra que deja debajo */
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  tone: number
  /** Segundos que lleva posada en el suelo */
  rest: number
}

const SPRAY_RATE = 130
const SPRAY_LIMIT = 90
const SPRAY_GRAVITY = 620
/** Los terrones se quedan un instante en el suelo; las gotas desaparecen al caer */
export const CLOD_REST = 0.28

/**
 * Avanza las salpicaduras `dt` segundos y, si hay frente, lanza otras nuevas desde él.
 * Devuelve la lista nueva; `pace` es la velocidad del frente en px/s.
 */
export function stepSpray(
  particles: SprayParticle[],
  dt: number,
  front: FrontPoint | null,
  pace: number,
  random: () => number
): SprayParticle[] {
  const next: SprayParticle[] = []
  for (const p of particles) {
    if (p.z <= 0 && p.vz <= 0) {
      const rest = p.rest + dt
      if (p.kind === 'clod' && rest < CLOD_REST) next.push({ ...p, rest })
      continue
    }
    next.push({
      ...p,
      x: p.x + p.vx * dt,
      y: p.y + p.vy * dt,
      z: Math.max(0, p.z + p.vz * dt),
      vz: p.vz - SPRAY_GRAVITY * dt,
    })
  }
  if (!front) return next

  // Cantidad media por fotograma, con el resto repartido al azar para no depender de los fps
  const wanted = SPRAY_RATE * dt
  const count = Math.min(SPRAY_LIMIT - next.length, Math.floor(wanted + random()))
  for (let i = 0; i < count; i++) {
    const side = random() * 2 - 1
    const forward = pace * (0.55 + random() * 0.75)
    const outward = side * (50 + random() * 90)
    const clod = random() < 0.6
    next.push({
      kind: clod ? 'clod' : 'drop',
      x: front.x - front.flowY * side * front.half * 0.85,
      y: front.y + front.flowX * side * front.half * 0.85,
      z: 1,
      vx: front.flowX * forward - front.flowY * outward,
      vy: front.flowY * forward + front.flowX * outward,
      vz: 70 + random() * 110,
      size: clod ? 1 + Math.floor(random() * 3) : 1 + Math.floor(random() * 1.4),
      tone: Math.floor(random() * 3),
      rest: 0,
    })
  }
  return next
}
