// El zorro: de noche se acerca al nido, se queda mirando y, al verse plantado, huye. Sin DOM.

import type { Critter, CritterSprite } from './critter-layer'

interface Point {
  x: number
  y: number
}

const SHEET = '/images/scene/fox.webp'
const FRAMES = 6
const SIZE = 64
const ALERT_FRAME = 4
const SCARED_FRAME = 5
const PROWL_SPEED = 30
const FLEE_SPEED = 170
/** Cuánto aguanta mirando antes de asustarse, y cuánto dura el susto */
const STARE = 3.5
const FLINCH = 0.6
/** A esta distancia del nido ya es una amenaza */
const THREAT_RANGE = 150

type Stage = 'prowl' | 'stare' | 'flinch' | 'flee'

/** El dibujo mira al norte: 0 grados es hacia arriba */
const headingTo = (from: Point, to: Point) => (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI

export class Fox implements Critter {
  private readonly lair: Point
  private readonly lookout: Point
  private at: Point
  private angle = 0
  private stage: Stage = 'prowl'
  private time = 0

  /** Entra por el borde izquierdo, por debajo del nido */
  constructor(
    private readonly nest: Point,
    readonly onDone?: () => void
  ) {
    this.lair = { x: -SIZE, y: nest.y + 170 }
    // Junto a la senda, sin pisar el charco
    this.lookout = { x: nest.x - 12, y: nest.y + 108 }
    this.at = { ...this.lair }
    this.angle = headingTo(this.lair, this.lookout)
  }

  /** Dónde está mientras amenace al nido; si no, null */
  get threat(): Point | null {
    if (this.stage === 'flee') return null
    const near = Math.hypot(this.at.x - this.nest.x, this.at.y - this.nest.y) < THREAT_RANGE
    return near ? { ...this.at } : null
  }

  step(dt: number): CritterSprite[] | null {
    this.time += dt
    let frame = Math.floor(this.time * 6) % 4

    if (this.stage === 'prowl') {
      if (this.moveTo(this.lookout, PROWL_SPEED, dt)) this.enter('stare')
    } else if (this.stage === 'stare') {
      this.angle = headingTo(this.at, this.nest)
      frame = ALERT_FRAME
      if (this.time >= STARE) this.enter('flinch')
    } else if (this.stage === 'flinch') {
      frame = SCARED_FRAME
      if (this.time >= FLINCH) this.enter('flee')
    } else {
      frame = Math.floor(this.time * 14) % 4
      if (this.moveTo(this.lair, FLEE_SPEED, dt)) return null
    }

    const { x, y } = this.at
    return [{ src: SHEET, frames: FRAMES, frame, size: SIZE, x, y, angle: this.angle, shadow: { dx: 3, dy: 4 }, layer: 'ground' }]
  }

  private enter(stage: Stage) {
    this.stage = stage
    this.time = 0
  }

  /** Avanza mirando al destino; devuelve si ha llegado */
  private moveTo(target: Point, speed: number, dt: number): boolean {
    const gap = Math.hypot(target.x - this.at.x, target.y - this.at.y)
    const stride = speed * dt
    if (gap <= stride) {
      this.at = { ...target }
      return true
    }
    this.angle = headingTo(this.at, target)
    this.at = { x: this.at.x + ((target.x - this.at.x) / gap) * stride, y: this.at.y + ((target.y - this.at.y) / gap) * stride }
    return false
  }
}

const FIRST_VISIT = { min: 20, extra: 20 }
const VISIT_PAUSE = { min: 80, extra: 60 }
/** Con `?zorro=1`, para probar */
const SOON = 4
/** La escena estaba llena: se prueba otra vez dentro de poco */
const RETRY = 6

export class FoxSchedule {
  private wait: number | null = null

  constructor(private readonly random: () => number = Math.random) {}

  /** ¿Toca visita? El reloj solo corre mientras pueda venir */
  due(dt: number, active: boolean, soon = false): boolean {
    if (!active) return false
    this.wait ??= soon ? SOON : FIRST_VISIT.min + this.random() * FIRST_VISIT.extra
    this.wait -= dt
    if (this.wait > 0) return false
    this.wait = VISIT_PAUSE.min + this.random() * VISIT_PAUSE.extra
    return true
  }

  retry() {
    this.wait = RETRY
  }
}
