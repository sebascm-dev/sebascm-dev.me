// Los patitos: en casa juegan a su aire, de salida siguen en fila el rastro de su madre
// y a la vuelta bajan el río montados en un tronco. Módulo puro, sin Three.js ni DOM.

import type { DuckPose } from './duck-ai'

export const DUCKLING_COUNT = 3
/** Distancia entre un patito y el de delante, medida sobre el rastro */
const SPACING = 40
/** La primera cría va algo más separada, porque la madre abulta */
const LEAD_GAP = 46
const MAX_SPEED = 190
/** Más cerca que esto de su sitio, el patito se da por llegado */
const ARRIVE = 3

const PLAY_SPEED = 54
const CHASE_SPEED = 92
/** Del centro de la madre al centro del tronco */
const LOG_GAP = 100
/** Separación entre los asientos del tronco */
export const LOG_SEAT = 30
const BOARD_SPEED = 240
/** Por debajo de esta distancia dos crías que juegan se estorban */
const PERSONAL_SPACE = 22
const SPLASH_EVERY = 0.45

export type BroodMode = 'home' | 'follow' | 'ride'

interface Point {
  x: number
  y: number
}

/** Lo que hay alrededor de las crías y lo que les toca hacer */
export interface BroodScene {
  mode: BroodMode
  home?: (Point & { width: number; height: number }) | null
  nest?: Point | null
  puddle?: (Point & { radius: number }) | null
  onSplash?: (x: number, y: number) => void
}

export interface LogPose extends Point {
  heading: number
}

type Pastime = 'walk' | 'chase' | 'puddle' | 'nap'

interface Duckling extends Point {
  heading: number
  stride: number
  /** Juego al que se dirige, o null si está a lo suyo */
  goal: (Point & { kind: Pastime; sibling?: number }) | null
  /** Lo que hace al llegar, mientras dure `timer` */
  doing: Pastime
  timer: number
  splash: number
  aboard: boolean
}

export class DucklingBrood {
  /** Posiciones recientes de la madre, de la más nueva a la más antigua */
  private trail: Point[] = []
  private ducklings: Duckling[] | null = null
  private time = 0
  /** Ya han estado en su prado */
  private settled = false
  private logPose: LogPose | null = null

  constructor(
    private readonly count = DUCKLING_COUNT,
    private readonly random: () => number = Math.random
  ) {}

  /** Dónde está el tronco, o null si no van montados */
  get log(): LogPose | null {
    return this.logPose
  }

  update(
    rawDt: number,
    mom: DuckPose,
    isWater: (x: number, y: number) => boolean,
    scene: BroodScene = { mode: 'follow' }
  ): DuckPose[] {
    const dt = Math.min(Math.max(rawDt, 0), 0.08)
    this.time += dt
    const airborne = mom.state === 'grabbed' || mom.state === 'falling'

    // Nacen ya en fila, detrás de la madre
    this.ducklings ??= Array.from({ length: this.count }, (_, i) => ({
      ...this.behind(mom, LEAD_GAP + i * SPACING),
      heading: mom.heading,
      stride: i * 2,
      goal: null,
      doing: 'walk' as Pastime,
      timer: 0.4 + i * 0.5,
      splash: 0,
      aboard: false,
    }))
    const ducklings = this.ducklings

    if (scene.mode !== 'ride') {
      this.logPose = null
      for (const duckling of ducklings) duckling.aboard = false
    }

    if (scene.mode === 'home' && scene.home) return this.play(dt, mom, isWater, scene, ducklings)

    // Cogida en volandas no deja rastro: al soltarla, las crías van derechas a ella
    if (airborne) this.trail = []
    else this.remember(mom)

    for (const duckling of ducklings) {
      duckling.goal = null
      duckling.doing = 'walk'
    }

    if (scene.mode === 'ride') return this.ride(dt, mom, isWater, ducklings)

    return ducklings.map((duckling, i) => {
      let moving = false

      if (airborne) {
        duckling.heading = Math.atan2(mom.x - duckling.x, mom.y - duckling.y)
      } else {
        const target = this.pointOnTrail(LEAD_GAP + i * SPACING) ?? this.behind(mom, LEAD_GAP + i * SPACING)
        const distance = Math.hypot(target.x - duckling.x, target.y - duckling.y)
        moving = distance > ARRIVE && this.approach(duckling, target, Math.min(MAX_SPEED, distance * 5), dt)
      }

      return this.pose(duckling, i, moving, airborne, isWater(duckling.x, duckling.y))
    })
  }

  /** En casa cada una va a lo suyo: pasea, persigue a una hermana, chapotea o echa la siesta */
  private play(
    dt: number,
    mom: DuckPose,
    isWater: (x: number, y: number) => boolean,
    scene: BroodScene,
    ducklings: Duckling[]
  ): DuckPose[] {
    const home = scene.home!
    this.trail = []
    if (!this.settled) {
      // La primera vez aparecen junto al nido, no donde las pillara la carga de la página
      const base = scene.nest ?? home
      ducklings.forEach((duckling, i) => {
        duckling.x = base.x + (i - 1) * 26
        duckling.y = base.y + 24
      })
      this.settled = true
    }
    const alarmed = mom.state === 'grabbed' || mom.state === 'falling'

    const moving = ducklings.map((duckling, i) => {
      if (alarmed) {
        duckling.goal = null
        duckling.heading = Math.atan2(mom.x - duckling.x, mom.y - duckling.y)
        return false
      }
      duckling.timer -= dt
      if (!duckling.goal && duckling.timer <= 0) this.choosePastime(duckling, i, scene)
      const goal = duckling.goal
      if (!goal) {
        if (duckling.doing === 'puddle') this.splash(duckling, dt, scene)
        return false
      }

      const sibling = goal.kind === 'chase' ? ducklings[goal.sibling ?? 0] : null
      const target = sibling ?? goal
      const reach = sibling ? PERSONAL_SPACE + 2 : ARRIVE + 1
      const speed = sibling ? CHASE_SPEED : PLAY_SPEED
      // El temporizador corre también de camino: si no llega, lo deja
      const arrived = Math.hypot(target.x - duckling.x, target.y - duckling.y) <= reach
      if (arrived || duckling.timer <= -4) {
        this.arrive(duckling, goal.kind)
        return false
      }
      return this.approach(duckling, target, speed, dt)
    })

    this.keepApart(ducklings)

    return ducklings.map((duckling, i) => {
      const pose = this.pose(duckling, i, moving[i], alarmed, isWater(duckling.x, duckling.y))
      return alarmed ? pose : this.playPose(pose, duckling, i, moving[i])
    })
  }

  private choosePastime(duckling: Duckling, i: number, scene: BroodScene) {
    const { home, puddle, nest } = scene
    const roll = this.random()
    duckling.timer = 0

    if (puddle && roll < 0.24) {
      duckling.goal = {
        kind: 'puddle',
        x: puddle.x + (this.random() - 0.5) * puddle.radius * 1.4,
        y: puddle.y + (this.random() - 0.5) * puddle.radius * 0.8,
      }
    } else if (this.count > 1 && roll < 0.44) {
      const sibling = (i + 1 + Math.floor(this.random() * (this.count - 1))) % this.count
      duckling.goal = { kind: 'chase', sibling, x: 0, y: 0 }
    } else if (nest && roll < 0.54) {
      duckling.goal = { kind: 'nap', x: nest.x + (i - 1) * 14, y: nest.y + 8 }
    } else if (home) {
      duckling.goal = {
        kind: 'walk',
        x: home.x + (this.random() - 0.5) * home.width,
        y: home.y + (this.random() - 0.5) * home.height,
      }
    }
  }

  private arrive(duckling: Duckling, kind: Pastime) {
    duckling.goal = null
    duckling.doing = kind
    duckling.splash = 0
    const roll = this.random()
    duckling.timer =
      kind === 'nap' ? 4 + roll * 4 : kind === 'puddle' ? 2.2 + roll * 1.6 : kind === 'chase' ? 0.3 + roll * 0.5 : 0.8 + roll * 1.8
  }

  private splash(duckling: Duckling, dt: number, scene: BroodScene) {
    duckling.splash -= dt
    if (duckling.splash > 0 || dt <= 0) return
    duckling.splash = SPLASH_EVERY
    scene.onSplash?.(duckling.x, duckling.y + 6)
  }

  private keepApart(ducklings: Duckling[]) {
    for (let a = 0; a < ducklings.length; a++) {
      for (let b = a + 1; b < ducklings.length; b++) {
        const dx = ducklings[b].x - ducklings[a].x
        const dy = ducklings[b].y - ducklings[a].y
        const distance = Math.hypot(dx, dy)
        if (distance >= PERSONAL_SPACE) continue
        const push = (PERSONAL_SPACE - distance) / 2
        const ux = distance > 0.1 ? dx / distance : 1
        const uy = distance > 0.1 ? dy / distance : 0
        ducklings[a].x -= ux * push
        ducklings[a].y -= uy * push
        ducklings[b].x += ux * push
        ducklings[b].y += uy * push
      }
    }
  }

  /** Los gestos de cada entretenimiento, sobre la pose básica */
  private playPose(pose: DuckPose, duckling: Duckling, i: number, moving: boolean): DuckPose {
    const clock = this.time + i * 1.7
    if (moving) {
      // Persiguiéndose van a saltitos
      return duckling.goal?.kind === 'chase'
        ? { ...pose, bobY: Math.abs(Math.sin(duckling.stride)) * 0.2, wingFlap: 0.35 }
        : pose
    }
    if (duckling.doing === 'puddle') {
      return {
        ...pose,
        // Metida a medias en el agua del charco
        waterBlend: 0.3,
        wingFlap: Math.abs(Math.sin(clock * 14)) * 0.8,
        tailWag: Math.sin(clock * 16) * 0.7,
        bodyPitch: Math.max(0, Math.sin(clock * 5)) * 0.25,
        state: 'idle',
      }
    }
    if (duckling.doing === 'nap') {
      return { ...pose, headPitch: 0.4, headYaw: 0.9, bobY: Math.sin(clock * 1.4) * 0.012, tailWag: 0 }
    }
    // A ratos picotea el suelo
    if (Math.sin(clock * 0.8) > 0.2) {
      const peck = Math.max(0, Math.sin(clock * 9))
      return { ...pose, headYaw: 0, headPitch: peck * 0.7, bodyPitch: peck * 0.35 }
    }
    return pose
  }

  /** Río abajo en el tronco, que va a remolque de la madre */
  private ride(
    dt: number,
    mom: DuckPose,
    isWater: (x: number, y: number) => boolean,
    ducklings: Duckling[]
  ): DuckPose[] {
    const centre = this.pointOnTrail(LOG_GAP) ?? this.behind(mom, LOG_GAP)
    const ahead = this.pointOnTrail(LOG_GAP - LOG_SEAT) ?? mom
    const heading = Math.atan2(ahead.x - centre.x, ahead.y - centre.y)
    this.logPose = { x: centre.x, y: centre.y, heading }

    return ducklings.map((duckling, i) => {
      // La primera cría va delante
      const along = (1 - i) * LOG_SEAT
      const seat = { x: centre.x + Math.sin(heading) * along, y: centre.y + Math.cos(heading) * along }
      let moving = false
      if (!duckling.aboard) {
        moving = this.approach(duckling, seat, BOARD_SPEED, dt)
        duckling.aboard = Math.hypot(seat.x - duckling.x, seat.y - duckling.y) < 8
      }
      if (!duckling.aboard) return this.pose(duckling, i, moving, false, isWater(duckling.x, duckling.y))

      duckling.x = seat.x
      duckling.y = seat.y
      duckling.heading = heading
      const pose = this.pose(duckling, i, false, false, false)
      // De vez en cuando alguna aletea de gusto
      const joy = Math.sin(this.time * 1.3 + i * 2.1) > 0.85
      return { ...pose, wingFlap: joy ? Math.abs(Math.sin(this.time * 14)) * 0.5 : 0 }
    })
  }

  /** Avanza hacia un punto; devuelve si se ha movido */
  private approach(duckling: Duckling, target: Point, speed: number, dt: number): boolean {
    const dx = target.x - duckling.x
    const dy = target.y - duckling.y
    const distance = Math.hypot(dx, dy)
    if (distance === 0) return false
    const step = Math.min(distance, speed * dt)
    duckling.x += (dx / distance) * step
    duckling.y += (dy / distance) * step
    duckling.heading = Math.atan2(dx, dy)
    duckling.stride += dt * 16
    return true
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
