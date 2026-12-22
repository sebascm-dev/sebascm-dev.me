// Los patitos: siguen en fila el rastro de su madre. Módulo puro, sin Three.js ni DOM.

import type { DuckPose } from './duck-ai'

export const DUCKLING_COUNT = 3
/** Distancia entre un patito y el de delante, medida sobre el rastro */
const SPACING = 40
/** La primera cría va algo más separada, porque la madre abulta */
const LEAD_GAP = 46
const MAX_SPEED = 190
/** Más cerca que esto de su sitio, el patito se da por llegado */
const ARRIVE = 3

interface Point {
  x: number
  y: number
}

interface Duckling extends Point {
  heading: number
  stride: number
}

export class DucklingBrood {
  /** Posiciones recientes de la madre, de la más nueva a la más antigua */
  private trail: Point[] = []
  private ducklings: Duckling[] | null = null
  private time = 0

  constructor(private readonly count = DUCKLING_COUNT) {}

  update(rawDt: number, mom: DuckPose, isWater: (x: number, y: number) => boolean): DuckPose[] {
    const dt = Math.min(Math.max(rawDt, 0), 0.08)
    this.time += dt
    const airborne = mom.state === 'grabbed' || mom.state === 'falling'

    // Nacen ya en fila, detrás de la madre
    this.ducklings ??= Array.from({ length: this.count }, (_, i) => ({
      ...this.behind(mom, LEAD_GAP + i * SPACING),
      heading: mom.heading,
      stride: i * 2,
    }))

    // Cogida en volandas no deja rastro: al soltarla, las crías van derechas a ella
    if (airborne) this.trail = []
    else this.remember(mom)

    return this.ducklings.map((duckling, i) => {
      let moving = false

      if (airborne) {
        duckling.heading = Math.atan2(mom.x - duckling.x, mom.y - duckling.y)
      } else {
        const target = this.pointOnTrail(LEAD_GAP + i * SPACING) ?? this.behind(mom, LEAD_GAP + i * SPACING)
        const dx = target.x - duckling.x
        const dy = target.y - duckling.y
        const distance = Math.hypot(dx, dy)
        if (distance > ARRIVE) {
          const step = Math.min(distance, Math.min(MAX_SPEED, distance * 5) * dt)
          duckling.x += (dx / distance) * step
          duckling.y += (dy / distance) * step
          duckling.heading = Math.atan2(dx, dy)
          duckling.stride += dt * 16
          moving = true
        }
      }

      return this.pose(duckling, i, moving, airborne, isWater(duckling.x, duckling.y))
    })
  }

  private behind(mom: DuckPose, distance: number): Point {
    return {
      x: mom.x - Math.sin(mom.heading) * distance,
      y: mom.y - Math.cos(mom.heading) * distance,
    }
  }

  private remember(mom: Point) {
    const head = this.trail[0]
    if (head && Math.hypot(mom.x - head.x, mom.y - head.y) < 3) return
    this.trail.unshift({ x: mom.x, y: mom.y })
    // Basta con el rastro que ocupa la fila entera
    const needed = LEAD_GAP + this.count * SPACING
    let length = 0
    for (let i = 1; i < this.trail.length; i++) {
      length += Math.hypot(this.trail[i].x - this.trail[i - 1].x, this.trail[i].y - this.trail[i - 1].y)
      if (length > needed) {
        this.trail.length = i + 1
        break
      }
    }
  }

  /** Punto del rastro a `distance` px de la madre, o null si aún no es tan largo */
  private pointOnTrail(distance: number): Point | null {
    let remaining = distance
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1]
      const b = this.trail[i]
      const segment = Math.hypot(b.x - a.x, b.y - a.y)
      if (segment >= remaining) {
        const t = remaining / segment
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      }
      remaining -= segment
    }
    return null
  }

  private pose(duckling: Duckling, i: number, moving: boolean, alarmed: boolean, inWater: boolean): DuckPose {
    const swing = Math.sin(duckling.stride)
    // Cada cría con su desfase, para que no se muevan como una sola
    const clock = this.time + i * 1.7
    const walking = moving && !inWater

    return {
      x: duckling.x,
      y: duckling.y,
      heading: duckling.heading,
      headYaw: moving ? 0 : Math.sin(clock * 1.1) * 0.5,
      headPitch: alarmed ? -0.3 : 0,
      bodyPitch: walking ? 0.05 : 0,
      bodyRoll: walking ? swing * 0.18 : Math.sin(clock * 2) * 0.03,
      bobY: walking ? Math.abs(swing) * 0.08 : Math.sin(clock * 2.6) * (inWater ? 0.05 : 0.015),
      lift: 0,
      waterBlend: inWater ? 1 : 0,
      inWater,
      beakOpen: alarmed ? Math.max(0, Math.sin(clock * 12)) * 0.8 : 0,
      wingFlap: alarmed ? Math.abs(Math.sin(clock * 9)) * 0.6 : 0,
      tailWag: Math.sin(clock * (moving ? 12 : 4)) * (moving ? 0.4 : 0.15),
      footStepL: walking ? swing : 0,
      footStepR: walking ? -swing : 0,
      shadowScale: 1,
      state: moving ? (inWater ? 'swim' : 'walk') : 'idle',
    }
  }
}
