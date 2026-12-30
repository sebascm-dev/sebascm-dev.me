// Un ciervo: cómo anda, trota, salta, pasta y bebe, y cómo se le mueve el cuerpo mientras tanto. Qué hace en cada
// momento lo cuentan los guiones de deer-visit.ts. Cada acción es un generador que avanza un fotograma en cada
// vuelta (`const dt = yield`), así que un guion se lee de arriba abajo. Sin DOM ni Three.js.

import { headingTo, type DeerGround, type DrinkSpot, type Gate, type Waypoint } from './deer-ground'
import { DEER_REACH, type DeerKind, type DeerPose } from './deer-model'
import type { Point } from './river-geometry'

/** Una acción en marcha: recibe los segundos de cada fotograma */
export type Act = Generator<void, void, number>

/** Lo que pasa a su alrededor, en coordenadas del Hero */
export interface DeerWorld {
  pointer: Point | null
  /** Mamá pata y sus crías: les cede el paso */
  ducks: Point[]
  /** El hocico toca el agua */
  onSip: (x: number, y: number) => void
  /** Levanta la cabeza chorreando */
  onDrip: (x: number, y: number) => void
  onHeart: (x: number, y: number) => void
}

interface Gait {
  walk: number
  trot: number
  bound: number
  /** Píxeles por ciclo de patas, al paso y al trote */
  cycle: { walk: number; trot: number }
}

export const GAITS: Record<DeerKind, Gait> = {
  stag: { walk: 58, trot: 122, bound: 150, cycle: { walk: 66, trot: 104 } },
  fawn: { walk: 50, trot: 118, bound: 132, cycle: { walk: 40, trot: 62 } },
}

const ACCELERATION = 170
const TURN = { walk: 2.3, trot: 3.6 }
/** A esta distancia da por pasado un punto intermedio, y por alcanzado el último */
const PASS = 24
const ARRIVE = 5
/** El cursor: desde aquí lo mira, desde aquí levanta la cabeza y desde aquí se va a otro sitio */
const NOTICE = 210
const WARY = 120
const SCARE = 62
const SCARE_AFTER = 0.3
/** Un pato por delante a esta distancia lo para, pero no se queda esperando para siempre */
const DUCK_GAP = 64
const PATIENCE = 2.4
const MAX_YAW = 1.15
/** El cuerpo de un adulto: media espalda y medio costado */
const TRUNK = 32
const FLANK = 18
/** Medio cuerpo de la cría, de costado y a lo largo */
const SLIM = 13
const LONG = 16
/** Quien sigue a otro se pone a su ritmo cuando lo tiene delante a esta distancia */
const TAIL = 96
/** Lo más rápido que se aparta para dejar sitio */
const SIDESTEP = 110

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
/** Se acerca a la meta sin depender de los fotogramas por segundo */
const ease = (value: number, goal: number, rate: number, dt: number) => goal + (value - goal) * Math.exp(-rate * dt)

export class Deer {
  x: number
  y: number
  heading: number
  speed = 0
  /** Está bebiendo aquí: la cría se pone a su lado */
  spot: DrinkSpot | null = null
  /** Se marcha por aquí */
  gate: Gate | null = null
  gone = false
  /** Aún no ha llegado: no se ve ni cuenta */
  isAway = false
  /** Hacia dónde mira, si el guion lo dice */
  gaze: Point | null = null
  /** El cursor se le ha echado encima: deja lo que hacía y se va al trote */
  scared = false
  /** A quien sigue: va detrás de él y nunca se le sube encima */
  leader: Deer | null = null
  /** Segundos que lleva quieto */
  still = 0

  private neckGoal = 0
  private alertGoal = 0
  private chewing = false
  private bounding = false
  private patience = PATIENCE
  private fright = 0
  private phase: number
  private stride = 0
  private trot = 0
  private neck = 0
  private headYaw = 0
  private glance = 0
  private alert = 0
  private leap = 0
  private isJumping = false
  private pitch = 0
  private clock: number
  private flick = { ear: 0, side: 1, tail: 0, nextEar: 1.5, nextTail: 2.5 }
  private world: DeerWorld | null = null

  constructor(
    readonly kind: DeerKind,
    readonly ground: DeerGround,
    at: Point,
    heading: number,
    private readonly random: () => number = Math.random
  ) {
    this.x = at.x
    this.y = at.y
    this.heading = heading
    this.phase = random()
    this.clock = random() * 10
  }

  get gait() {
    return GAITS[this.kind]
  }

  /** Dónde tiene el hocico con la cabeza agachada */
  get muzzle(): Point {
    const reach = DEER_REACH[this.kind]
    return { x: this.x + Math.sin(this.heading) * reach, y: this.y + Math.cos(this.heading) * reach }
  }

  // ─── Acciones ──────────────────────────────────────────────────────────────

  /** Se queda como está; si lo asustan, lo deja antes */
  *rest(seconds: number): Act {
    for (let left = seconds; left > 0 && !this.scared; ) {
      const dt = yield
      this.halt(dt)
      left -= dt
    }
  }

  /** Como `rest`, pero no se inmuta aunque lo asusten */
  *pause(seconds: number): Act {
    for (let left = seconds; left > 0; ) {
      const dt = yield
      this.halt(dt)
      left -= dt
    }
  }

  /** Mira a un lado y a otro con las orejas tiesas */
  *look(seconds: number): Act {
    this.alertGoal = 1
    for (let left = seconds; left > 0 && !this.scared; ) {
      const glance = 0.9 + this.random() * 0.9
      this.glance = (this.random() < 0.5 ? -1 : 1) * (0.35 + this.random() * 0.7)
      yield* this.rest(Math.min(left, glance))
      left -= glance
    }
    this.glance = 0
    this.alertGoal = 0
  }

  *graze(seconds: number): Act {
    this.neckGoal = 1
    this.chewing = true
    for (let left = seconds; left > 0 && !this.scared; ) {
      const bite = 1.1 + this.random() * 1.2
      // Va barriendo la hierba de un lado a otro
      this.glance = (this.random() - 0.5) * 0.8
      yield* this.rest(Math.min(left, bite))
      left -= bite
    }
    this.neckGoal = 0
    this.glance = 0
    // Aún mastica un momento con la cabeza en alto
    yield* this.rest(0.8)
    this.chewing = false
  }

  /** Va a la orilla, bebe, vigila y vuelve a beber */
  *drink(spot: DrinkSpot, seconds: number, pace = this.gait.walk): Act {
    yield* this.walkTo(spot.bank, pace)
    // Lo último, sobre las piedras, con tiento
    yield* this.face(spot.heading)
    yield* this.follow([spot], this.gait.walk * 0.6)
    yield* this.face(spot.heading)
    this.spot = spot
    for (const share of [0.55, 0.45]) {
      this.neckGoal = 1
      yield* this.rest(0.9)
      this.chewing = true
      for (let left = seconds * share; left > 0 && !this.scared; left -= 0.55) {
        this.world?.onSip(this.muzzle.x, this.muzzle.y)
        yield* this.rest(0.55)
      }
      this.chewing = false
      this.neckGoal = 0
      yield* this.rest(0.35)
      this.world?.onDrip(this.muzzle.x, this.muzzle.y)
      yield* this.look(1.4)
    }
    this.spot = null
  }

  *face(heading: number): Act {
    for (let left = 2.5; left > 0 && Math.abs(wrap(heading - this.heading)) > 0.06; ) {
      const dt = yield
      left -= dt
      this.halt(dt)
      this.turnTo(heading, TURN.walk, dt)
      // Al girar en el sitio también mueve las patas
      this.step(this.gait.walk * 0.4, dt)
    }
  }

  /** Va hasta un punto rodeando lo que haya. `until` lo corta antes, nunca en mitad de un salto */
  *walkTo(goal: Point, pace = this.gait.walk, until?: (dt: number) => boolean): Act {
    const route = this.ground.route(this, goal)
    if (route) yield* this.follow(route, pace, until)
  }

  /** Brincos de cría contenta */
  *frolic(goal: Point, until?: (dt: number) => boolean): Act {
    this.bounding = true
    yield* this.walkTo(goal, this.gait.bound, until)
    this.bounding = false
    this.leap = 0
  }

  /** Entra desde fuera, asoma y mira antes de fiarse */
  *enter(gate: Gate): Act {
    const inward = headingTo(gate.outside, gate.edge)
    const inside = { x: gate.edge.x + Math.sin(inward) * 74, y: gate.edge.y + Math.cos(inward) * 74 }
    yield* this.follow([gate.edge], this.gait.walk)
    if (this.ground.isWalkable(inside)) yield* this.follow([inside], this.gait.walk)
    yield* this.look(1.8)
  }

  /** Se va por un borde, hasta perderse de vista */
  *leave(gate: Gate, pace: number): Act {
    this.gate = gate
    const route = this.ground.route(this, gate.edge) ?? [gate.edge]
    yield* this.follow([...route, gate.outside], pace)
    this.gone = true
  }

  *follow(route: Waypoint[], pace: number, until?: (dt: number) => boolean): Act {
    for (let i = 0; i < route.length; i++) {
      const point = route[i]
      if (point.leap) {
        yield* this.jump(point)
        continue
      }
      // Antes de saltar hay que llegar justo a la orilla; en los demás puntos se redondea la curva
      const isExact = i === route.length - 1 || route[i + 1].leap
      for (;;) {
        const gap = distance(this, point)
        if (gap < (isExact ? ARRIVE : PASS)) break
        // Dar vueltas alrededor del final no es llegar
        if (isExact && gap < 14 && Math.abs(wrap(headingTo(this, point) - this.heading)) > 1.1) break
        const dt = yield
        if (until?.(dt)) return
        this.advance(point, isExact ? Math.min(pace, 16 + gap * 2.4) : pace, dt)
      }
    }
    // El susto se le pasa al llegar: si no, dejaría a medias lo que venía a hacer
    this.scared = false
  }

  private *jump(to: Point): Act {
    const from = { x: this.x, y: this.y }
    const heading = headingTo(from, to)
    yield* this.face(heading)
    this.heading = heading
    this.isJumping = true
    // Coge impulso
    this.neckGoal = 0.35
    this.alertGoal = 1
    for (let left = 0.28; left > 0; ) {
      const dt = yield
      left -= dt
      this.halt(dt)
      this.pitch = ease(this.pitch, 0.1, 14, dt)
    }
    this.neckGoal = 0
    const seconds = 0.5 + distance(from, to) / 380
    for (let time = 0; time < seconds; ) {
      const dt = yield
      time += dt
      const t = Math.min(1, time / seconds)
      this.x = from.x + (to.x - from.x) * t
      this.y = from.y + (to.y - from.y) * t
      this.leap = Math.sin(Math.PI * t)
      this.pitch = -0.34 * Math.cos(Math.PI * t)
      this.stride = 0
      this.still = 0
    }
    this.leap = 0
    this.isJumping = false
    this.alertGoal = 0
    // Sale del salto con inercia
    this.speed = this.gait.trot * 0.7
  }

  // ─── Movimiento ────────────────────────────────────────────────────────────

  private advance(target: Point, pace: number, dt: number) {
    const heading = headingTo(this, target)
    const off = Math.abs(wrap(heading - this.heading))
    const isBlocked = this.waitsForDuck(dt)
    // Cuanto más tenga que girar, más despacio
    const wanted = isBlocked ? 0 : this.keepBehind(pace) * Math.max(0.1, Math.cos(Math.min(Math.PI / 2, off)))
    this.speed += clamp(wanted - this.speed, -ACCELERATION * 1.6 * dt, ACCELERATION * dt)
    const quick = clamp((this.speed - this.gait.walk) / (this.gait.trot - this.gait.walk), 0, 1)
    if (!isBlocked) this.turnTo(heading, TURN.walk + (TURN.trot - TURN.walk) * quick, dt)
    // De lado no se anda: mientras gira, avanza hacia donde va mirando, y en lo último corrige el rumbo
    const way = off < 0.5 ? heading : this.heading
    this.x += Math.sin(way) * this.speed * dt
    this.y += Math.cos(way) * this.speed * dt
    this.step(Math.max(this.speed, off > 0.3 && !isBlocked ? this.gait.walk * 0.4 : 0), dt)
    this.still = isBlocked ? this.still + dt : 0
  }

  /** Mueve las patas al ritmo de la velocidad */
  private step(speed: number, dt: number) {
    const { walk, trot, cycle } = this.gait
    const quick = clamp((speed - walk * 1.1) / (trot * 0.85 - walk * 1.1), 0, 1)
    this.trot = ease(this.trot, quick, 6, dt)
    this.stride = ease(this.stride, clamp(speed / walk, 0, 1), 9, dt)
    this.phase += (speed / (cycle.walk + (cycle.trot - cycle.walk) * this.trot)) * dt
    if (!this.bounding) return
    // A brincos: las cuatro patas a la vez
    const hop = this.phase * Math.PI * 2
    this.leap = Math.abs(Math.sin(hop)) * 0.42 * clamp(speed / walk - 0.6, 0, 1)
    this.pitch = Math.cos(hop) * Math.sign(Math.sin(hop)) * -0.16
    this.stride *= 0.6
  }

  private halt(dt: number) {
    this.speed = Math.max(0, this.speed - ACCELERATION * 1.6 * dt)
    this.stride = ease(this.stride, 0, 8, dt)
    this.trot = ease(this.trot, 0, 8, dt)
    this.still += dt
  }

  private turnTo(heading: number, rate: number, dt: number) {
    const off = wrap(heading - this.heading)
    this.heading = wrap(this.heading + clamp(off, -rate * dt, rate * dt))
  }

  /** El otro, si está en la escena */
  private get guide(): Deer | null {
    return this.leader && !this.leader.isAway && !this.leader.gone ? this.leader : null
  }

  /** Con su padre andando justo delante, no corre más que él */
  private keepBehind(pace: number): number {
    const { guide } = this
    if (!guide || guide.speed < 8) return pace
    const gap = distance(this, guide)
    const isAhead = Math.abs(wrap(headingTo(this, guide) - this.heading)) < 1.1
    return isAhead && gap < TAIL ? Math.min(pace, guide.speed * (gap / TAIL) ** 2) : pace
  }

  /** Si se le echa encima el que va con ella, se aparta: si él anda, hacia su cola; si está quieto, lo rodea */
  private makeRoom(dt: number) {
    const { guide } = this
    if (!guide) return
    const [ux, uy] = [Math.sin(guide.heading), Math.cos(guide.heading)]
    const back = clamp((this.x - guide.x) * ux + (this.y - guide.y) * uy, -TRUNK, TRUNK)
    const spine = { x: guide.x + ux * back, y: guide.y + uy * back }
    const gap = distance(this, spine)
    const away = gap > 1 ? headingTo(spine, this) : guide.heading + Math.PI / 2
    const room = FLANK + SLIM + LONG * Math.abs(Math.cos(this.heading - away))
    if (gap >= room) return
    const push = Math.min(SIDESTEP, (room - gap) * 7)
    // Además de apartarse, resbala por el costado: si no, se quedaría empujando de frente
    const drift = this.speed > 5 ? push * 0.7 : 0
    const slide = guide.speed > 8 ? guide.heading + Math.PI : away + (wrap(this.heading - away) < 0 ? -1 : 1) * (Math.PI / 2)
    const move = (out: number, along: number) => ({
      x: this.x + (Math.sin(away) * out + Math.sin(slide) * along) * dt,
      y: this.y + (Math.cos(away) * out + Math.cos(slide) * along) * dt,
    })
    // Con algo detrás no puede apartarse de frente: se escurre hacia un lado o hacia el otro
    const next = [move(push, drift), move(0, push), move(0, -push)].find((point) => this.ground.allows(this, point))
    if (!next) return
    Object.assign(this, next)
    if (this.speed < push && !this.bounding) this.step(push * 0.6, dt)
  }

  /** Les cede el paso a los patos que se le crucen, hasta que se le acaba la paciencia */
  private waitsForDuck(dt: number): boolean {
    const isAhead = this.world?.ducks.some((duck) => {
      const gap = distance(this, duck)
      return gap < DUCK_GAP + DEER_REACH[this.kind] * 0.5 && Math.abs(wrap(headingTo(this, duck) - this.heading)) < 0.7
    })
    if (isAhead && this.patience > 0) {
      this.patience -= dt
      return true
    }
    if (!isAhead) this.patience = Math.min(PATIENCE, this.patience + dt * 0.4)
    return false
  }

  // ─── Gestos ────────────────────────────────────────────────────────────────

  /** Lo que se mueve solo: cuello, orejas, cola y mirada. Una vez por fotograma, después del guion */
  animate(dt: number, world: DeerWorld): DeerPose {
    this.world = world
    this.clock += dt
    if (!this.isJumping) this.makeRoom(dt)
    const { pointer } = world
    const gap = pointer ? distance(this, pointer) : Infinity
    const isWary = gap < WARY
    this.fright = gap < SCARE ? this.fright + dt : 0
    if (this.fright > SCARE_AFTER) this.scared = true

    // Mira lo que diga el guion; si no, al cursor, y si no, a su aire
    const target = this.gaze ?? (gap < NOTICE ? pointer : null)
    const yaw = target ? clamp(wrap(headingTo(this, target) - this.heading), -MAX_YAW, MAX_YAW) : this.glance
    this.headYaw = ease(this.headYaw, this.neckGoal > 0.6 && !isWary ? this.glance * 0.6 : yaw, 5, dt)
    this.neck = ease(this.neck, isWary ? Math.min(0.1, this.neckGoal) : this.neckGoal, 3.6, dt)
    this.alert = ease(this.alert, target ? 1 : this.alertGoal, 7, dt)
    if (this.leap === 0) this.pitch = ease(this.pitch, 0, 9, dt)

    return {
      kind: this.kind,
      x: this.x,
      y: this.y,
      heading: this.heading,
      phase: this.phase,
      stride: this.stride,
      trot: this.trot,
      neck: this.neck,
      headYaw: this.headYaw,
      ...this.fidget(dt),
      jaw: this.chewing ? Math.max(0, Math.sin(this.clock * 9)) * 0.7 : 0,
      leap: this.leap,
      pitch: this.pitch,
    }
  }

  /** De vez en cuando sacude una oreja o la cola, como quien espanta una mosca */
  private fidget(dt: number): Pick<DeerPose, 'earL' | 'earR' | 'tail'> {
    const { flick } = this
    flick.ear = Math.max(0, flick.ear - dt)
    flick.tail = Math.max(0, flick.tail - dt)
    flick.nextEar -= dt
    flick.nextTail -= dt
    if (flick.nextEar <= 0) {
      Object.assign(flick, { ear: 0.36, side: this.random() < 0.5 ? 1 : -1, nextEar: 1.2 + this.random() * 3 })
    }
    if (flick.nextTail <= 0) {
      Object.assign(flick, { tail: 0.7, nextTail: (this.kind === 'fawn' ? 1 : 2.2) + this.random() * 3.5 })
    }
    const twitch = flick.ear > 0 ? Math.sin((flick.ear / 0.36) * Math.PI * 3) * 0.7 : 0
    return {
      earL: this.alert + (flick.side > 0 ? twitch : 0),
      earR: this.alert + (flick.side < 0 ? twitch : 0),
      tail: flick.tail > 0 ? Math.sin(flick.tail * 26) : 0,
    }
  }

  /** Cabeza a media altura, para arrimarla a otro */
  nod(amount: number) {
    this.neckGoal = amount
  }

  /** Momento tierno */
  greet(at: Point) {
    this.world?.onHeart(at.x, at.y)
  }
}
