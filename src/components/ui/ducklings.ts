// Los patitos: en casa juegan a su aire, de salida siguen en fila el rastro de su madre,
// en el estanque se divierten mientras ella se baña y a la vuelta bajan el río nadando
// detrás de ella. Módulo puro, sin Three.js ni DOM.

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
/** Cada cuánto deja estela una cría, por turnos: el agua solo admite unas pocas ondas a la vez */
const WAKE_TURN = 0.3
const WAKE_STRENGTH = 0.3
/** Por debajo de esta distancia dos crías que juegan se estorban */
const PERSONAL_SPACE = 22
/** Jugando no se meten debajo de mamá: desde arriba desaparecerían */
const MOM_SPACE = 38
const SPLASH_EVERY = 0.45
const DREAM_EVERY = 1.6
const HOP_TIME = 1.3

/** En el estanque: cuánto dura cada juego y cada cuánto deja rastro en el agua */
const DABBLE_TIME = 1.6
const SPIN_SPEED = 7
const SWIM_SPEED = 62
/** Lo más lejos que se va de una tacada */
const SWIM_REACH = 130
const WAKE_EVERY = 0.35
const FLAP_EVERY = 0.22

/** La primera escapada llega antes de la primera salida al lago; las siguientes, de tarde en tarde */
const FIRST_ESCAPE = 4
const ESCAPE_PAUSE = { min: 35, extra: 25 }
/** Se va de puntillas */
const ESCAPE_SPEED = 36
/** Si nadie va a buscarla, se vuelve sola */
const ESCAPE_PATIENCE = 14

/** Corriendo a arrimarse a mamá */
const HUDDLE_SPEED = 150
/** Sitio de cada cría bajo las alas, respecto a la madre */
const UNDER_WINGS = [{ x: -21, y: 8 }, { x: 21, y: 8 }, { x: 0, y: 24 }]
/** Acurrucadas alrededor de mamá para dormir */
const ASLEEP_AT = [{ x: -27, y: 12 }, { x: 25, y: 14 }, { x: -2, y: 30 }]
const BEHIND_GAP = 42
const BEHIND_SPREAD = 24
/** Sitio de cada cría alrededor de la comida, en ángulo respecto al lado por el que come mamá */
const AT_THE_TABLE = [1.75, -1.75, Math.PI]
const TABLE_RADIUS = 34

/** A esta distancia de casa la mariposa todavía les tienta, y cuántas veces pican */
const BUTTERFLY_REACH = 30
const BUTTERFLY_WHIM = 0.35

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/** El punto de una zona (x, y es su centro) más cercano a otro */
function clampTo(zone: { x: number; y: number; width: number; height: number }, point: { x: number; y: number }) {
  return {
    x: Math.max(zone.x - zone.width / 2, Math.min(zone.x + zone.width / 2, point.x)),
    y: Math.max(zone.y - zone.height / 2, Math.min(zone.y + zone.height / 2, point.y)),
  }
}

export type BroodMode = 'home' | 'follow' | 'swim'

interface Point {
  x: number
  y: number
}

/** Las crías se arriman a mamá: bajo las alas, detrás de ella porque hay una amenaza, o a dormir */
export type Huddle = { kind: 'under' } | { kind: 'behind'; threat: Point } | { kind: 'sleep' }

/** El estanque, para las crías que juegan en él mientras mamá se baña */
export interface Pool {
  contains: (x: number, y: number) => boolean
  /** Un punto al azar del agua */
  pick: () => Point
  ripple: (x: number, y: number, strength: number) => void
}

/** Lo que hay alrededor de las crías y lo que les toca hacer */
export interface BroodScene {
  mode: BroodMode
  home?: (Point & { width: number; height: number }) | null
  nest?: Point | null
  puddle?: (Point & { radius: number }) | null
  huddle?: Huddle | null
  /** Mamá está comiendo aquí: a comer con ella */
  feast?: Point | null
  /** Hacia dónde tira la que se escapa; sin esto no se escapa ninguna */
  lure?: Point | null
  /** Una mariposa revoloteando por casa: apetece perseguirla */
  butterfly?: Point | null
  /** Solo en el modo 'swim' */
  pool?: Pool | null
  /** Estela de una cría que nada en fila */
  onWake?: (x: number, y: number, strength: number) => void
  onSplash?: (x: number, y: number) => void
  /** Una cría dormida: toca una «z» */
  onDream?: (x: number, y: number) => void
}

type Pastime =
  | 'walk' | 'chase' | 'puddle' | 'nap' | 'hop' | 'escape' | 'butterfly'
  // En el estanque
  | 'paddle' | 'dabble' | 'splash' | 'spin'

interface Duckling extends Point {
  heading: number
  stride: number
  /** Juego al que se dirige, o null si está a lo suyo */
  goal: (Point & { kind: Pastime; sibling?: number }) | null
  /** Lo que hace al llegar, mientras dure `timer` */
  doing: Pastime
  timer: number
  /** Cuenta atrás de la próxima gota o «z» */
  effect: number
  /** Cuánto lleva echada (0..1) */
  sit: number
}

export class DucklingBrood {
  /** Posiciones recientes de la madre, de la más nueva a la más antigua */
  private trail: Point[] = []
  private ducklings: Duckling[] | null = null
  private time = 0
  /** Ya han estado en su prado */
  private settled = false
  private wakeIn = 0
  private wakeTurn = 0
  private escapeIn = FIRST_ESCAPE
  private escaper: { index: number; away: number } | null = null

  constructor(
    private readonly count = DUCKLING_COUNT,
    private readonly random: () => number = Math.random
  ) {}

  /** La cría que se está escapando y cuántos segundos lleva, o null */
  get runaway(): (Point & { away: number }) | null {
    const duckling = this.escaper && this.ducklings?.[this.escaper.index]
    return duckling ? { x: duckling.x, y: duckling.y, away: this.escaper!.away } : null
  }

  /** Mamá la ha alcanzado (o se ha cansado sola): vuelve a `back` */
  bringBack(back: Point) {
    const duckling = this.escaper && this.ducklings?.[this.escaper.index]
    this.escaper = null
    if (!duckling) return
    duckling.goal = { kind: 'walk', x: back.x, y: back.y }
    duckling.doing = 'walk'
    duckling.timer = 0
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
      effect: 0,
      sit: 0,
    }))
    const ducklings = this.ducklings

    if (scene.mode === 'home' && scene.home) return this.play(dt, mom, isWater, scene, ducklings)
    if (scene.mode === 'swim' && scene.pool) return this.bathe(dt, mom, isWater, scene, scene.pool, ducklings)

    // Cogida en volandas no deja rastro: al soltarla, las crías van derechas a ella
    if (airborne) this.trail = []
    else this.remember(mom)

    this.escaper = null
    for (const duckling of ducklings) {
      duckling.goal = null
      duckling.doing = 'walk'
      duckling.sit = 0
    }

    const moving = ducklings.map((duckling, i) => {
      if (!airborne) return this.fallIn(duckling, i, mom, dt)
      duckling.heading = Math.atan2(mom.x - duckling.x, mom.y - duckling.y)
      return false
    })
    // Si el rastro da una vuelta sobre sí mismo (en el estanque), que no se apilen bajo mamá
    if (!airborne) {
      this.keepApart(ducklings)
      this.makeRoom(mom, ducklings)
    }
    this.leaveWake(dt, moving, isWater, scene, ducklings)

    return ducklings.map((duckling, i) =>
      this.pose(duckling, i, moving[i], airborne, isWater(duckling.x, duckling.y))
    )
  }

  /** La estela, como la de mamá: cada vez la deja una, por la cola */
  private leaveWake(
    dt: number,
    moving: boolean[],
    isWater: (x: number, y: number) => boolean,
    scene: BroodScene,
    ducklings: Duckling[]
  ) {
    this.wakeIn -= dt
    if (this.wakeIn > 0) return
    this.wakeIn = WAKE_TURN
    this.wakeTurn = (this.wakeTurn + 1) % ducklings.length
    const duckling = ducklings[this.wakeTurn]
    if (!moving[this.wakeTurn] || !isWater(duckling.x, duckling.y)) return
    scene.onWake?.(duckling.x - Math.sin(duckling.heading) * 10, duckling.y - Math.cos(duckling.heading) * 10, WAKE_STRENGTH)
  }

  /** Va a su puesto en la fila, sobre el rastro de la madre */
  private fallIn(duckling: Duckling, i: number, mom: DuckPose, dt: number): boolean {
    const target = this.pointOnTrail(LEAD_GAP + i * SPACING) ?? this.behind(mom, LEAD_GAP + i * SPACING)
    const gap = distance(target, duckling)
    return gap > ARRIVE && this.approach(duckling, target, Math.min(MAX_SPEED, gap * 5), dt)
  }

  /** Mientras mamá se baña: cada una juega a lo suyo sin salirse del estanque */
  private bathe(
    dt: number,
    mom: DuckPose,
    isWater: (x: number, y: number) => boolean,
    scene: BroodScene,
    pool: Pool,
    ducklings: Duckling[]
  ): DuckPose[] {
    // El rastro se sigue apuntando: cuando mamá llame, vuelven por él
    this.remember(mom)
    this.escaper = null

    const moving = ducklings.map((duckling, i) => {
      duckling.sit = 0
      // La que aún no ha llegado al agua sigue a su madre
      if (!pool.contains(duckling.x, duckling.y)) {
        duckling.goal = null
        duckling.doing = 'walk'
        return this.fallIn(duckling, i, mom, dt)
      }

      duckling.timer -= dt
      if (!duckling.goal && duckling.timer <= 0) this.chooseGame(duckling, i, pool)
      const goal = duckling.goal
      if (!goal) {
        if (duckling.doing === 'spin' && duckling.timer > 0) duckling.heading += SPIN_SPEED * dt
        this.stir(duckling, dt, scene, pool)
        return false
      }

      const sibling = goal.kind === 'chase' ? ducklings[goal.sibling ?? 0] : null
      const target = sibling ?? goal
      const reach = sibling ? PERSONAL_SPACE + 2 : ARRIVE + 1
      if (distance(target, duckling) <= reach || duckling.timer <= -3) {
        this.arrive(duckling, goal.kind)
        return false
      }
      const before = { x: duckling.x, y: duckling.y }
      const moved = this.approach(duckling, target, sibling ? CHASE_SPEED : SWIM_SPEED, dt)
      // Si topa con la orilla, lo deja y piensa otra cosa
      if (!pool.contains(duckling.x, duckling.y)) {
        Object.assign(duckling, before)
        duckling.goal = null
        duckling.timer = 0
        return false
      }
      this.stir(duckling, dt, scene, pool)
      return moved
    })

    // Apartarse unas de otras y de mamá no puede sacarlas del agua
    const before = ducklings.map(({ x, y }) => ({ x, y }))
    this.keepApart(ducklings)
    this.makeRoom(mom, ducklings)
    ducklings.forEach((duckling, i) => {
      if (pool.contains(before[i].x, before[i].y) && !pool.contains(duckling.x, duckling.y)) {
        Object.assign(duckling, before[i])
      }
    })

    return ducklings.map((duckling, i) => {
      const pose = this.pose(duckling, i, moving[i], false, isWater(duckling.x, duckling.y))
      return this.bathPose(pose, duckling, i, moving[i])
    })
  }

  private chooseGame(duckling: Duckling, i: number, pool: Pool) {
    const roll = this.random()
    duckling.timer = 0

    if (this.count > 1 && roll < 0.3) {
      const sibling = (i + 1 + Math.floor(this.random() * (this.count - 1))) % this.count
      duckling.goal = { kind: 'chase', sibling, x: 0, y: 0 }
    } else if (roll < 0.55) {
      const far = pool.pick()
      const part = Math.min(1, SWIM_REACH / (distance(far, duckling) || 1))
      const near = { x: duckling.x + (far.x - duckling.x) * part, y: duckling.y + (far.y - duckling.y) * part }
      duckling.goal = { kind: 'paddle', ...(pool.contains(near.x, near.y) ? near : far) }
    } else {
      // Los juegos sin moverse del sitio empiezan ya
      this.arrive(duckling, roll < 0.73 ? 'dabble' : roll < 0.9 ? 'splash' : 'spin')
    }
  }

  /** La estela al nadar y las gotas y ondas de cada juego */
  private stir(duckling: Duckling, dt: number, scene: BroodScene, pool: Pool) {
    if (dt <= 0) return
    duckling.effect -= dt
    if (duckling.effect > 0) return
    const splashing = !duckling.goal && duckling.doing === 'splash'
    duckling.effect = splashing ? FLAP_EVERY : WAKE_EVERY
    pool.ripple(duckling.x, duckling.y, splashing ? 0.5 : 0.28)
    if (splashing) scene.onSplash?.(duckling.x, duckling.y)
  }

  /** Los gestos de cada juego en el agua */
  private bathPose(pose: DuckPose, duckling: Duckling, i: number, moving: boolean): DuckPose {
    const clock = this.time + i * 1.7
    if (moving) {
      // Persiguiéndose baten las alas
      return duckling.goal?.kind === 'chase'
        ? { ...pose, wingFlap: Math.abs(Math.sin(clock * 13)) * 0.6, bobY: Math.abs(Math.sin(duckling.stride)) * 0.1 }
        : pose
    }
    if (duckling.timer <= 0) return pose
    if (duckling.doing === 'dabble') {
      // Culo en pompa: se hunde de cabeza, aguanta y sale
      const under = Math.max(0, Math.min(1, (DABBLE_TIME - duckling.timer) / 0.3, duckling.timer / 0.3))
      return { ...pose, headYaw: 0, bodyPitch: under * 1.4, bobY: -under * 0.45, tailWag: Math.sin(clock * 22) * 0.8 }
    }
    if (duckling.doing === 'splash') {
      return {
        ...pose,
        headYaw: 0,
        headPitch: -0.3,
        bodyPitch: -0.18,
        wingFlap: Math.abs(Math.sin(clock * 15)) * 0.95,
        bobY: Math.abs(Math.sin(clock * 9)) * 0.12,
        tailWag: Math.sin(clock * 18) * 0.8,
      }
    }
    if (duckling.doing === 'spin') return { ...pose, headYaw: 0, wingFlap: 0.3 }
    return pose
  }

  /** En casa cada una va a lo suyo, salvo que mamá las reclame o haya comida */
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
    if (alarmed) {
      this.escaper = null
      return ducklings.map((duckling, i) => {
        duckling.goal = null
        duckling.sit = 0
        duckling.heading = Math.atan2(mom.x - duckling.x, mom.y - duckling.y)
        return this.pose(duckling, i, false, true, isWater(duckling.x, duckling.y))
      })
    }
    if (scene.huddle) return this.gather(dt, mom, scene, scene.huddle, isWater, ducklings)

    this.tickEscape(dt, scene)

    const moving = ducklings.map((duckling, i) => {
      duckling.timer -= dt
      const escaping = this.escaper?.index === i
      // A la mesa acuden todas menos la que anda de escapada
      if (scene.feast && !escaping) return this.eatWithMom(duckling, i, mom, scene.feast, dt)

      if (!duckling.goal && duckling.timer <= 0) this.choosePastime(duckling, i, scene)
      const goal = duckling.goal
      if (!goal) {
        this.emitEffects(duckling, dt, scene)
        return false
      }

      const sibling = goal.kind === 'chase' ? ducklings[goal.sibling ?? 0] : null
      if (goal.kind === 'butterfly') {
        // La sigue mientras esté, sin salirse de casa
        if (!scene.butterfly || !scene.home) {
          this.arrive(duckling, goal.kind)
          return false
        }
        Object.assign(goal, clampTo(scene.home, scene.butterfly))
      }
      const target = sibling ?? goal
      const reach = sibling ? PERSONAL_SPACE + 2 : ARRIVE + 1
      const speed = sibling || goal.kind === 'butterfly' ? CHASE_SPEED : goal.kind === 'escape' ? ESCAPE_SPEED : PLAY_SPEED
      // El temporizador corre también de camino: si no llega, lo deja (la escapada no se rinde)
      const arrived = Math.hypot(target.x - duckling.x, target.y - duckling.y) <= reach
      if (arrived || (duckling.timer <= -4 && goal.kind !== 'escape')) {
        this.arrive(duckling, goal.kind)
        return false
      }
      return this.approach(duckling, target, speed, dt)
    })

    this.keepApart(ducklings)
    this.makeRoom(mom, ducklings)

    return ducklings.map((duckling, i) => {
      const napping = !moving[i] && !duckling.goal && duckling.doing === 'nap' && !scene.feast
      this.settle(duckling, napping ? 1 : 0, dt)
      const pose = this.pose(duckling, i, moving[i], false, isWater(duckling.x, duckling.y))
      return { ...this.playPose(pose, duckling, i, moving[i]), sit: duckling.sit }
    })
  }

  /** Bajo las alas o detrás de mamá, a la carrera */
  private gather(
    dt: number,
    mom: DuckPose,
    scene: BroodScene,
    huddle: Huddle,
    isWater: (x: number, y: number) => boolean,
    ducklings: Duckling[]
  ): DuckPose[] {
    this.escaper = null
    return ducklings.map((duckling, i) => {
      duckling.goal = null
      duckling.doing = huddle.kind === 'sleep' ? 'nap' : 'walk'
      duckling.timer = 0.5 + i * 0.4

      let target: Point
      let facing = mom.heading
      if (huddle.kind !== 'behind') {
        const spots = huddle.kind === 'sleep' ? ASLEEP_AT : UNDER_WINGS
        const spot = spots[i % spots.length]
        // Para dormir cada una se acomoda a su manera
        if (huddle.kind === 'sleep') facing += (i - 1) * 0.9
        target = { x: mom.x + spot.x, y: mom.y + spot.y }
      } else {
        const length = Math.hypot(mom.x - huddle.threat.x, mom.y - huddle.threat.y) || 1
        const ux = (mom.x - huddle.threat.x) / length
        const uy = (mom.y - huddle.threat.y) / length
        const side = (i - (this.count - 1) / 2) * BEHIND_SPREAD
        target = { x: mom.x + ux * BEHIND_GAP - uy * side, y: mom.y + uy * BEHIND_GAP + ux * side }
        facing = Math.atan2(huddle.threat.x - target.x, huddle.threat.y - target.y)
      }

      const moving =
        Math.hypot(target.x - duckling.x, target.y - duckling.y) > ARRIVE &&
        this.approach(duckling, target, HUDDLE_SPEED, dt)
      if (!moving) duckling.heading = facing
      this.settle(duckling, !moving && huddle.kind !== 'behind' ? 1 : 0, dt)
      // Con una «z» para las tres basta
      if (i === 0 && !moving && huddle.kind === 'sleep') this.emitEffects(duckling, dt, scene)
      const pose = this.pose(duckling, i, moving, false, isWater(duckling.x, duckling.y))
      return { ...pose, headYaw: 0, sit: duckling.sit, sleep: huddle.kind === 'sleep' ? duckling.sit : 0 }
    })
  }

  private eatWithMom(duckling: Duckling, i: number, mom: Point, feast: Point, dt: number): boolean {
    const angle = Math.atan2(mom.y - feast.y, mom.x - feast.x) + AT_THE_TABLE[i % AT_THE_TABLE.length]
    const target = { x: feast.x + Math.cos(angle) * TABLE_RADIUS, y: feast.y + Math.sin(angle) * TABLE_RADIUS }
    duckling.goal = null
    // Al acabar el banquete se quedan un momento antes de volver a lo suyo
    duckling.timer = 0.6 + i * 0.4
    duckling.doing = 'walk'
    if (Math.hypot(target.x - duckling.x, target.y - duckling.y) <= ARRIVE + 1) {
      duckling.heading = Math.atan2(feast.x - duckling.x, feast.y - duckling.y)
      return false
    }
    return this.approach(duckling, target, CHASE_SPEED, dt)
  }

  private tickEscape(dt: number, scene: BroodScene) {
    if (this.escaper) {
      this.escaper.away += dt
      if (this.escaper.away >= ESCAPE_PATIENCE) this.bringBack(scene.nest ?? scene.home!)
      return
    }
    if (!scene.lure || scene.feast || !this.ducklings) return
    this.escapeIn -= dt
    if (this.escapeIn > 0) return

    const index = Math.floor(this.random() * this.count) % this.count
    const duckling = this.ducklings[index]
    duckling.goal = { kind: 'escape', x: scene.lure.x, y: scene.lure.y }
    duckling.timer = 0
    this.escaper = { index, away: 0 }
    this.escapeIn = ESCAPE_PAUSE.min + this.random() * ESCAPE_PAUSE.extra
  }

  private choosePastime(duckling: Duckling, i: number, scene: BroodScene) {
    const { home, puddle, nest } = scene
    const roll = this.random()
    duckling.timer = 0

    const prey = scene.butterfly
    if (prey && home && distance(prey, clampTo(home, prey)) < BUTTERFLY_REACH && this.random() < BUTTERFLY_WHIM) {
      duckling.goal = { kind: 'butterfly', x: prey.x, y: prey.y }
    } else if (puddle && roll < 0.22) {
      duckling.goal = {
        kind: 'puddle',
        x: puddle.x + (this.random() - 0.5) * puddle.radius * 1.4,
        y: puddle.y + (this.random() - 0.5) * puddle.radius * 0.8,
      }
    } else if (this.count > 1 && roll < 0.42) {
      const sibling = (i + 1 + Math.floor(this.random() * (this.count - 1))) % this.count
      duckling.goal = { kind: 'chase', sibling, x: 0, y: 0 }
    } else if (nest && roll < 0.52) {
      duckling.goal = { kind: 'nap', x: nest.x + (i - 1) * 14, y: nest.y + 8 }
    } else if (roll < 0.66) {
      duckling.goal = { kind: 'hop', x: duckling.x, y: duckling.y }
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
    duckling.effect = 0
    const roll = this.random()
    const duration: Record<Pastime, number> = {
      walk: 0.8 + roll * 1.8,
      chase: 0.3 + roll * 0.5,
      puddle: 2.2 + roll * 1.6,
      nap: 4 + roll * 4,
      hop: HOP_TIME,
      escape: ESCAPE_PATIENCE,
      butterfly: 0.4 + roll * 0.6,
      paddle: 0.2 + roll * 0.6,
      dabble: DABBLE_TIME,
      splash: 1 + roll * 0.8,
      spin: (Math.PI * 2) / SPIN_SPEED,
    }
    duckling.timer = duration[kind]
  }

  /** Gotas en el charco y «z» mientras duerme */
  private emitEffects(duckling: Duckling, dt: number, scene: BroodScene) {
    if (dt <= 0 || (duckling.doing !== 'puddle' && duckling.doing !== 'nap')) return
    duckling.effect -= dt
    if (duckling.effect > 0) return
    if (duckling.doing === 'puddle') {
      duckling.effect = SPLASH_EVERY
      scene.onSplash?.(duckling.x, duckling.y + 6)
    } else {
      duckling.effect = DREAM_EVERY
      scene.onDream?.(duckling.x + 8, duckling.y - 12)
    }
  }

  private settle(duckling: Duckling, target: number, dt: number) {
    duckling.sit += (target - duckling.sit) * Math.min(1, dt * 6)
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

  private makeRoom(mom: Point, ducklings: Duckling[]) {
    for (const duckling of ducklings) {
      const dx = duckling.x - mom.x
      const dy = duckling.y - mom.y
      const distance = Math.hypot(dx, dy)
      if (distance >= MOM_SPACE) continue
      duckling.x = mom.x + (distance > 0.1 ? dx / distance : 0) * MOM_SPACE
      duckling.y = mom.y + (distance > 0.1 ? dy / distance : 1) * MOM_SPACE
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
    if (duckling.doing === 'hop' && duckling.timer > 0) {
      const hop = Math.abs(Math.sin(clock * 11))
      return { ...pose, bobY: hop * 0.32, wingFlap: hop * 0.7, headPitch: -0.2 }
    }
    // A ratos picotea el suelo
    if (Math.sin(clock * 0.8) > 0.2) {
      const peck = Math.max(0, Math.sin(clock * 9))
      return { ...pose, headYaw: 0, headPitch: peck * 0.7, bodyPitch: peck * 0.35 }
    }
    return pose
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
