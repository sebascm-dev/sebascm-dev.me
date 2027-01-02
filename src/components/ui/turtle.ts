// La tortuga que vive junto a la roca del arroyo: pasea, mira, pasta, toma el sol, duerme de noche y se mete en el
// caparazón si la asustan. Como el ciervo, cada acción es un generador que avanza un fotograma en cada vuelta
// (`const dt = yield`), así que se lee de arriba abajo. Sin DOM ni Three.js.

import type { Point } from './river-geometry'
import { TURTLE_CYCLE, TURTLE_HALF_TRACK, type TurtlePose } from './turtle-model'
import { NOOK_PIECES } from './turtle-nook'

type Act = Generator<void, void, number>

/** Lo que pasa a su alrededor, en coordenadas del documento */
export interface TurtleWorld {
  /** Roca junto a la que vive; null mientras no tenga sitio */
  rock: Point | null
  /** Patos y ciervos de visita */
  neighbours: Point[]
  pointer: Point | null
  /** ¿Cabe aquí, en tierra firme y sin pisar nada? */
  isFree: (x: number, y: number) => boolean
  /** En espacios estrechos, busca directamente en la zona de paseo. */
  strollTarget?: (random: () => number) => Point
  isNight: boolean
  /** Suelta una «z» */
  onDream: (x: number, y: number) => void
}

export type TurtleMood = 'rest' | 'stroll' | 'graze' | 'bask' | 'sleep' | 'hide'

/** Píxeles y radianes por segundo */
const SPEED = 15
const TURN = 0.95
const ARRIVE = 2
/** El cursor: desde aquí lo mira y desde aquí se esconde */
const NOTICE = 170
const SCARE = 50
/** Un vecino la asusta a esta distancia */
const CROWD = 56
/** Si el cursor lleva quieto este rato, se fía de él */
const TRUST_AFTER = 2.6
/** Calma que necesita para volver a asomar */
const CALM = 1.3
const MAX_YAW = 1.05
/** Su territorio: a estos píxeles de la roca, y con paseos que merezcan la pena */
const RANGE = { from: 46, to: 125 }
const MIN_STROLL = 34
/** Cada cuánto comprueba que el camino está despejado */
const STEP = 9
/** Lo que no puede pisar de su rincón, con sitio para el caparazón */
const ROCK = { x: 50, y: 42 }
const BUSH = NOOK_PIECES.bush.radius + 16
const DREAM_EVERY = 3.8

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.y - from.y)
/** Se acerca a la meta sin depender de los fotogramas por segundo */
const ease = (value: number, goal: number, rate: number, dt: number) => goal + (value - goal) * Math.exp(-rate * dt)

/** Postura de reposo: de pie, despierta y con la cabeza fuera */
const AT_EASE = { neck: 1, tuck: 0, sprawl: 0, pitch: 0, lids: 0, glance: 0 }

export class Turtle {
  mood: TurtleMood = 'rest'

  /** Posición respecto a la roca: si la escena se recoloca, va con ella */
  private offset: Point = { x: NOOK_PIECES.turtle.x, y: NOOK_PIECES.turtle.y }
  private heading = 0.9
  private act: Act | null = null
  private world: TurtleWorld | null = null
  private goal = { ...AT_EASE }
  /** Lo deprisa que mueve cabeza y patas: al esconderse, de golpe; al salir, con cuidado */
  private pace = 4
  private speed = 0
  private spin = 0
  private phase: number
  private strideL = 0
  private strideR = 0
  private body = { ...AT_EASE, yaw: 0 }
  private jaw = 0
  private chewing = false
  private hasFlower = false
  private wobble = 0
  private sinceDrop = Infinity
  private clock: number
  private blink = { left: 0, next: 2 }
  private flick = { left: 0, next: 3 }
  private lastPointer: Point | null = null
  private pointerStill = 0

  constructor(private readonly random: () => number = Math.random) {
    this.phase = random()
    this.clock = random() * 10
  }

  get isHidden() {
    return this.mood === 'hide'
  }

  /** Avanza dt segundos; null si no tiene dónde estar */
  step(dt: number, world: TurtleWorld): TurtlePose | null {
    if (!world.rock) return null
    this.world = world
    this.clock += dt
    this.watchPointer(dt)
    if (this.mood !== 'hide' && this.isScared) this.start(this.hide())
    else if (world.isNight && this.mood !== 'sleep' && this.mood !== 'hide') this.start(this.sleep())

    this.speed = 0
    this.spin = 0
    if (!this.act) this.act = this.live()
    // El primer `next` solo arranca el guion: hasta su primer `yield` no recibe el tiempo
    if (this.act.next(dt).done) this.act = null
    return this.animate(dt)
  }

  private get at(): Point {
    const rock = this.world!.rock!
    return { x: rock.x + this.offset.x, y: rock.y + this.offset.y }
  }

  private get isScared(): boolean {
    const { at } = this
    const { neighbours, pointer } = this.world!
    if (neighbours.some((other) => distance(at, other) < CROWD)) return true
    return pointer !== null && this.pointerStill < TRUST_AFTER && distance(at, pointer) < SCARE
  }

  private watchPointer(dt: number) {
    const pointer = this.world!.pointer
    const isStill = pointer && this.lastPointer && distance(pointer, this.lastPointer) < 1.5
    this.pointerStill = isStill ? this.pointerStill + dt : 0
    if (!isStill) this.lastPointer = pointer && { ...pointer }
  }

  /** Cambia de guion, soltando lo que tuviera a medias */
  private start(act: Act) {
    this.act = act
    this.goal = { ...AT_EASE }
    this.chewing = false
    this.hasFlower = false
  }

  // ─── Guiones ───────────────────────────────────────────────────────────────

  /** Su día a día: un paseo y algo que hacer en el sitio nuevo */
  private *live(): Act {
    this.goal = { ...AT_EASE }
    this.pace = 4
    yield* this.look(1.6)
    for (;;) {
      yield* this.stroll()
      const roll = this.random()
      if (roll < 0.42) yield* this.graze()
      else if (roll < 0.68) yield* this.bask()
      else yield* this.look(2.5 + this.random() * 2)
    }
  }

  private *rest(seconds: number): Act {
    for (let left = seconds; left > 0; ) left -= yield
  }

  /** Mira a un lado y a otro, estirando el cuello */
  private *look(seconds: number): Act {
    this.mood = 'rest'
    for (let left = seconds; left > 0; ) {
      const glance = 0.8 + this.random() * 1.1
      this.goal.glance = (this.random() < 0.5 ? -1 : 1) * (0.3 + this.random() * 0.6)
      this.goal.neck = 1 + this.random() * 0.3
      yield* this.rest(Math.min(left, glance))
      left -= glance
    }
    this.goal.glance = 0
    this.goal.neck = 1
  }

  /** Arranca una flor de un tirón y la mastica con la cabeza en alto, unas cuantas veces */
  private *graze(): Act {
    this.mood = 'graze'
    for (let bites = 1 + Math.floor(this.random() * 3); bites > 0; bites--) {
      // Baja el hocico y busca
      Object.assign(this.goal, { pitch: 0.75, neck: 1.25, glance: (this.random() - 0.5) * 0.9 })
      yield* this.rest(0.9)
      this.jaw = 1
      yield* this.rest(0.18)
      // Muerde, y tira hacia atrás
      this.hasFlower = true
      this.pace = 13
      Object.assign(this.goal, { pitch: 0.35, neck: 0.82 })
      yield* this.rest(0.3)
      this.pace = 4
      Object.assign(this.goal, { pitch: 0.05, neck: 1.05, glance: this.goal.glance * 0.4 })
      this.chewing = true
      yield* this.rest(1)
      this.hasFlower = false
      yield* this.rest(0.9 + this.random() * 0.6)
      this.chewing = false
    }
    this.goal = { ...AT_EASE }
  }

  /** Se tumba con las patas estiradas y los ojos cerrados; de vez en cuando abre uno */
  private *bask(): Act {
    this.mood = 'bask'
    this.pace = 2.2
    Object.assign(this.goal, { sprawl: 1, neck: 1.35 })
    yield* this.rest(1.2)
    for (let naps = 1 + Math.floor(this.random() * 2); naps > 0; naps--) {
      this.goal.lids = 1
      yield* this.rest(2.6 + this.random() * 2)
      this.goal.lids = 0
      this.goal.glance = (this.random() - 0.5) * 0.7
      yield* this.rest(0.8)
    }
    this.goal = { ...AT_EASE }
    yield* this.rest(0.9)
    this.pace = 4
  }

  private *stroll(): Act {
    const goal = this.pickSpot()
    if (!goal) return yield* this.look(2)
    this.mood = 'stroll'
    for (;;) {
      const gap = distance(this.offset, goal)
      if (gap < ARRIVE) break
      const dt = yield
      const off = wrap(headingTo(this.offset, goal) - this.heading)
      // Antes de pasarse de largo dando vueltas, lo da por bueno
      if (gap < 7 && Math.abs(off) > 1.2) break
      this.spin = clamp(off / dt, -TURN, TURN)
      // Gira casi en el sitio, y avanza a empujones, uno por cada delantera
      const push = 1 + 0.28 * Math.sin(this.phase * Math.PI * 4)
      this.speed = Math.min(SPEED * push, 4 + gap * 3) * Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(off) * 1.7)))
      // Mira hacia donde va a girar
      this.goal.glance = clamp(off * 0.9, -0.8, 0.8)
      this.heading = wrap(this.heading + this.spin * dt)
      this.offset = {
        x: this.offset.x + Math.sin(this.heading) * this.speed * dt,
        y: this.offset.y + Math.cos(this.heading) * this.speed * dt,
      }
    }
    this.goal.glance = 0
  }

  /** De golpe al caparazón. Espera, asoma el hocico, mira bien y solo entonces saca las patas */
  private *hide(): Act {
    this.mood = 'hide'
    this.pace = 20
    Object.assign(this.goal, { tuck: 1, neck: 0 })
    this.sinceDrop = 0
    for (;;) {
      for (let calm = 0; calm < CALM; ) {
        const dt = yield
        calm = this.isScared ? 0 : calm + dt
      }
      if (yield* this.peek()) break
      this.pace = 20
      Object.assign(this.goal, { neck: 0, glance: 0 })
    }
    // Ya no hay peligro: se levanta despacio
    this.pace = 2.6
    Object.assign(this.goal, { tuck: 0, neck: 1, glance: 0 })
    this.mood = 'rest'
    yield* this.rest(1.3)
    this.pace = 4
  }

  /** Asoma a medias y vigila. Devuelve si no ha visto nada raro */
  private *peek(): Generator<void, boolean, number> {
    this.pace = 3
    this.goal.neck = 0.62
    for (const glance of [0, 0.75, -0.75, 0]) {
      this.goal.glance = glance
      for (let left = 0.65; left > 0; ) {
        left -= yield
        if (this.isScared) return false
      }
    }
    return true
  }

  /** De noche, recogida y con la cabeza apoyada en la entrada */
  private *sleep(): Act {
    this.mood = 'sleep'
    this.pace = 1.6
    Object.assign(this.goal, { tuck: 0.92, neck: 0.55, lids: 1, pitch: 0.2 })
    for (let dream = DREAM_EVERY; this.world!.isNight; ) {
      dream -= yield
      if (dream > 0) continue
      dream = DREAM_EVERY
      const { x, y } = this.at
      this.world!.onDream(x + Math.sin(this.heading) * 20, y + Math.cos(this.heading) * 20 - 16)
    }
    this.goal = { ...AT_EASE }
    yield* this.rest(1.8)
  }

  /** Un sitio cerca de la roca al que se pueda ir en línea recta; null si está rodeada */
  private pickSpot(): Point | null {
    for (let attempt = 0; attempt < 24; attempt++) {
      const spot = this.world!.strollTarget?.(this.random) ?? this.aroundRock()
      if (distance(spot, this.offset) >= MIN_STROLL && this.isOpen(spot)) return spot
    }
    return null
  }

  private aroundRock(): Point {
    const angle = this.random() * Math.PI * 2
    const reach = RANGE.from + this.random() * (RANGE.to - RANGE.from)
    return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach }
  }

  private isOpen(spot: Point): boolean {
    const { rock, isFree } = this.world!
    const steps = Math.ceil(distance(spot, this.offset) / STEP)
    for (let i = 1; i <= steps; i++) {
      const x = this.offset.x + ((spot.x - this.offset.x) * i) / steps
      const y = this.offset.y + ((spot.y - this.offset.y) * i) / steps
      if (Math.hypot(x / ROCK.x, y / ROCK.y) < 1) return false
      if (distance({ x, y }, NOOK_PIECES.bush) < BUSH) return false
      if (!isFree(rock!.x + x, rock!.y + y)) return false
    }
    return true
  }

  // ─── Gestos ────────────────────────────────────────────────────────────────

  /** Lo que se mueve solo: patas, cuello, párpados, respiración y cola. Una vez por fotograma, después del guion */
  private animate(dt: number): TurtlePose {
    const { goal, body, at } = this
    const pointer = this.world!.pointer
    // Despierta y sin nada entre manos, sigue el cursor con la mirada
    const isIdle = this.mood === 'rest' || this.mood === 'stroll' || (this.mood === 'hide' && goal.neck > 0)
    const isCurious = pointer !== null && isIdle && distance(at, pointer) < NOTICE
    const yaw = isCurious ? clamp(wrap(headingTo(at, pointer) - this.heading), -MAX_YAW, MAX_YAW) : goal.glance

    body.yaw = ease(body.yaw, yaw, Math.min(6, this.pace + 1), dt)
    body.neck = ease(body.neck, goal.neck + (isCurious && this.mood === 'rest' ? 0.15 : 0), this.pace, dt)
    body.tuck = ease(body.tuck, goal.tuck, this.pace, dt)
    body.sprawl = ease(body.sprawl, goal.sprawl, Math.max(2.2, this.pace * 0.6), dt)
    body.pitch = ease(body.pitch, goal.pitch, this.pace + 1, dt)
    this.walk(dt)

    // Al soltarse contra el suelo, el caparazón cabecea un instante
    this.sinceDrop += dt
    this.wobble = this.sinceDrop < 1 ? Math.sin(this.sinceDrop * 24) * 0.15 * Math.exp(-this.sinceDrop * 5.5) : 0
    this.jaw = this.chewing ? Math.max(0, Math.sin(this.clock * 10)) * 0.8 : ease(this.jaw, 0, 9, dt)

    const breathing = this.mood === 'sleep' ? 1.1 : this.mood === 'bask' ? 1.5 : 2.1
    return {
      ...at,
      heading: this.heading,
      phase: this.phase,
      strideL: this.strideL,
      strideR: this.strideR,
      tuck: body.tuck,
      neck: body.neck,
      headYaw: body.yaw,
      headPitch: body.pitch,
      lids: goal.lids || this.blinks(dt) ? 1 : 0,
      jaw: this.jaw,
      isEating: this.hasFlower,
      sprawl: body.sprawl,
      breath: Math.sin(this.clock * breathing),
      tail: this.wags(dt),
      wobble: this.wobble,
    }
  }

  /** Cada costado mueve las patas lo que recorre: al girar, el de fuera da pasos largos y el de dentro recula */
  private walk(dt: number) {
    const left = this.speed - this.spin * TURTLE_HALF_TRACK
    const right = this.speed + this.spin * TURTLE_HALF_TRACK
    const fastest = Math.max(Math.abs(left), Math.abs(right))
    const isMoving = fastest > 0.5
    this.phase += (fastest / TURTLE_CYCLE) * dt
    this.strideL = ease(this.strideL, isMoving ? left / fastest : 0, 9, dt)
    this.strideR = ease(this.strideR, isMoving ? right / fastest : 0, 9, dt)
  }

  private blinks(dt: number): boolean {
    const { blink } = this
    blink.left -= dt
    blink.next -= dt
    if (blink.next <= 0) Object.assign(blink, { left: 0.16, next: 2 + this.random() * 3.5 })
    return blink.left > 0
  }

  private wags(dt: number): number {
    const { flick } = this
    flick.left = Math.max(0, flick.left - dt)
    flick.next -= dt
    if (flick.next <= 0) Object.assign(flick, { left: 0.8, next: 3 + this.random() * 5 })
    return Math.sin(flick.left * 18) * Math.min(1, flick.left * 3)
  }
}
