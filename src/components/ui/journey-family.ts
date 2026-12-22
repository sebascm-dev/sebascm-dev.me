// La familia de patos del móvil: dan vueltas en el estanque hasta que se baja la página, nadan río
// abajo siguiendo el scroll y acaban en el nido. Al subir, vuelven. Módulo puro: devuelve qué sprite
// de las hojas de scripts/assets/make-duck-sprites.mjs va en cada sitio.

import type { Point } from './river-geometry'
import { alongAtY, type FamilyRoute } from './journey-path'
import { pointAlong } from './river-reveal'

export const DUCK_HEADINGS = 16
export const DUCK_POSES = 9
/** Fila de cada postura en la hoja de sprites */
const ROW = { swim: 0, walk: 2, sit: 6, sleep: 7, flap: 8 } as const
export const BROOD = 3

/** Con menos scroll que esto se quedan en el estanque */
const LEAVE_SCROLL = 24
/** Con esto aún por bajar ya tiene que estar yendo al nido */
const HOME_BEFORE_END = 90
/** Distancia del pico de la madre a la primera cría y entre crías, sobre el camino que ella deja */
const FOLLOW_FIRST = 44
const FOLLOW_GAP = 30
const TRAIL_STEP = 4
const TRAIL_LENGTH = Math.ceil((FOLLOW_FIRST + FOLLOW_GAP * BROOD) / TRAIL_STEP) + 4
const MAX_SPEED = 1100
/** Más lejos que esto no se nada: se aparece ya allí (al recargar a media página) */
const JUMP = 2600
const RIPPLE_EVERY = 0.2
const FLAP_SECONDS = 0.75

const TAU = Math.PI * 2
const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

export interface FamilySprite extends Point {
  /** Columna (rumbo) y fila (postura) en la hoja */
  col: number
  row: number
}

export interface FamilyRipple extends Point {
  strength: number
}

interface Bird extends Point {
  heading: number
  moving: number
  travelled: number
}

interface Crumb extends Point {
  water: boolean
}

/** Hasta dónde debe haber llegado la madre según lo que se ha bajado (`end`: lo máximo que se puede bajar) */
export function familyGoal(route: FamilyRoute, scroll: number, viewport: number, end = Infinity): number {
  if (scroll < LEAVE_SCROLL) return 0
  // Del estanque, arriba, pasa a ir por el centro de la pantalla
  let y = scroll + route.pond.y + (viewport * 0.52 - route.pond.y) * smooth(scroll / (viewport * 0.6))
  // Si la página acaba antes de que el centro llegue al nido, se adelanta en el último tramo
  const arrival = end - HOME_BEFORE_END
  const short = route.landY + 2 - (arrival + viewport * 0.52)
  if (short > 0) {
    const run = Math.max(260, short * 1.8)
    y += short * smooth((scroll - arrival + run) / run)
  }
  return y >= route.landY ? route.path.total : Math.max(1, alongAtY(route.swim, y))
}

/** Columna de la hoja para un rumbo en radianes (0 = hacia abajo, positivo hacia la derecha) */
export function headingColumn(heading: number): number {
  return ((Math.round((heading / TAU) * DUCK_HEADINGS) % DUCK_HEADINGS) + DUCK_HEADINGS) % DUCK_HEADINGS
}

export class JourneyFamily {
  private readonly mother: Bird
  private readonly brood: Bird[]
  private trail: Crumb[] = []
  private along = 0
  private time = 0
  private flap = 0
  private rippleIn = 0
  private started = false

  constructor(private route: FamilyRoute) {
    const { x, y, radiusX } = route.pond
    const bird = (offset: number): Bird => ({ x: x + radiusX - offset, y, heading: Math.PI / 2, moving: 0, travelled: 0 })
    this.mother = bird(0)
    this.brood = Array.from({ length: BROOD }, (_, i) => bird(FOLLOW_FIRST + FOLLOW_GAP * i))
    this.layTrail()
  }

  /** Cambia el camino (giro del móvil, fuentes cargadas) sin perder por dónde iban */
  setRoute(route: FamilyRoute) {
    const progress = this.along / this.route.path.total
    this.route = route
    this.along = progress * route.path.total
    this.started = false
  }

  quack() {
    this.flap = FLAP_SECONDS
  }

  /** ¿Está la madre en el nido? */
  get home() {
    return this.along >= this.route.path.total - 1
  }

  step(dt: number, goal: number, night = false): { sprites: FamilySprite[]; ripples: FamilyRipple[] } {
    this.time += dt
    this.flap = Math.max(0, this.flap - dt)
    if (!this.started || Math.abs(goal - this.along) > JUMP) {
      this.started = true
      this.along = goal
      const spot = this.motherSpot()
      Object.assign(this.mother, spot)
      this.layTrail()
      this.brood.forEach((duckling, i) => Object.assign(duckling, this.followSpot(i)))
    }

    const gap = goal - this.along
    const stride = Math.min(Math.abs(gap), Math.min(MAX_SPEED, 34 + Math.abs(gap) * 2.4) * dt)
    this.along += Math.sign(gap) * stride

    const inWater = this.along < this.route.shore
    this.move(this.mother, this.motherSpot(), dt, 9)
    this.dropCrumb(inWater)

    const home = this.home
    this.brood.forEach((duckling, i) => {
      const spot = home ? this.route.beds[i] : this.followSpot(i)
      // Al nido llegan andando a su ritmo; por el camino, pegadas a la madre
      this.move(duckling, spot, dt, home ? 2.2 : 7)
    })

    const ripples: FamilyRipple[] = []
    this.rippleIn -= dt
    if (this.rippleIn <= 0) {
      this.rippleIn = RIPPLE_EVERY
      if (inWater && this.mother.moving > 12) ripples.push({ x: this.mother.x, y: this.mother.y, strength: 0.75 })
      const last = this.brood[BROOD - 1]
      if (this.isWater(last) && last.moving > 12) ripples.push({ x: last.x, y: last.y, strength: 0.35 })
    }

    return {
      sprites: [
        this.sprite(this.mother, inWater, home, night, 0),
        ...this.brood.map((duckling, i) => this.sprite(duckling, this.isWater(duckling), home, night, i + 1)),
      ],
      ripples,
    }
  }

  private motherSpot(): Point {
    const { path, pond } = this.route
    if (this.along <= 1) {
      const angle = this.time * 0.42
      return { x: pond.x + Math.cos(angle) * pond.radiusX, y: pond.y + Math.sin(angle) * pond.radiusY }
    }
    return pointAlong(path, Math.min(path.total - 0.01, this.along)) ?? pond
  }

  /** Sitio de cada cría en el rastro, con un vaivén para que no vayan sobre raíles */
  private followSpot(i: number): Point {
    const crumb = this.trail[Math.min(this.trail.length - 1, Math.round((FOLLOW_FIRST + FOLLOW_GAP * i) / TRAIL_STEP))]
    const sway = this.time * 1.9 + i * 2.1
    return { x: crumb.x + Math.sin(sway) * 4, y: crumb.y + Math.cos(sway * 0.8) * 3 }
  }

  /** Rastro inicial: como si ya vinieran nadando hasta aquí */
  private layTrail() {
    const { path, pond } = this.route
    this.trail = Array.from({ length: TRAIL_LENGTH }, (_, i) => {
      const back = i * TRAIL_STEP
      if (this.along <= 1) {
        const angle = this.time * 0.42 - back / ((pond.radiusX + pond.radiusY) / 2)
        return { x: pond.x + Math.cos(angle) * pond.radiusX, y: pond.y + Math.sin(angle) * pond.radiusY, water: true }
      }
      const along = Math.max(0, Math.min(path.total - 0.01, this.along - back))
      return { ...(pointAlong(path, along) ?? pond), water: along < this.route.shore }
    })
  }

  private dropCrumb(water: boolean) {
    let head = this.trail[0]
    let distance = Math.hypot(this.mother.x - head.x, this.mother.y - head.y)
    // A mucha velocidad se rellenan los huecos para que el rastro siga midiendo lo mismo
    while (distance >= TRAIL_STEP) {
      const t = TRAIL_STEP / distance
      head = { x: head.x + (this.mother.x - head.x) * t, y: head.y + (this.mother.y - head.y) * t, water }
      this.trail.unshift(head)
      distance -= TRAIL_STEP
    }
    this.trail.length = Math.min(this.trail.length, TRAIL_LENGTH)
  }

  private isWater(bird: Point) {
    let nearest = this.trail[0]
    let best = Infinity
    for (const crumb of this.trail) {
      const distance = (crumb.x - bird.x) ** 2 + (crumb.y - bird.y) ** 2
      if (distance < best) [best, nearest] = [distance, crumb]
    }
    return nearest.water
  }

  private move(bird: Bird, to: Point, dt: number, pull: number) {
    if (dt <= 0) return
    const k = 1 - Math.exp(-pull * dt)
    const dx = (to.x - bird.x) * k
    const dy = (to.y - bird.y) * k
    bird.x += dx
    bird.y += dy
    const distance = Math.hypot(dx, dy)
    bird.travelled += distance
    bird.moving += (distance / dt - bird.moving) * Math.min(1, dt * 10)
    // Por debajo de esto no va a ninguna parte: que no gire como una veleta
    if (distance / dt < 7) return
    const turn = Math.atan2(dx, dy) - bird.heading
    bird.heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9)
  }

  private sprite(bird: Bird, water: boolean, home: boolean, night: boolean, index: number): FamilySprite {
    const place = { x: bird.x, y: bird.y, col: headingColumn(bird.heading) }
    // Solo aletea quien se ha tocado: la madre
    if (index === 0 && this.flap > 0 && Math.floor(this.flap * 9) % 2 === 0) return { ...place, row: ROW.flap }
    if (water) {
      const beat = this.time * (bird.moving > 40 ? 5 : 1.6) + index * 0.6
      return { ...place, row: ROW.swim + (Math.floor(beat) % 2) }
    }
    if (bird.moving > 9) return { ...place, row: ROW.walk + (Math.floor(bird.travelled / 9) % 4) }
    if (!home) return { ...place, row: ROW.walk + 1 }
    return { ...place, row: night ? ROW.sleep : ROW.sit }
  }
}
