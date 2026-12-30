// Vida del estanque y del prado: peces, rana, tortuga, gorrión y mariposas. Cada uno decide
// y se mueve por su cuenta y devuelve los sprites a pintar. Todo en coordenadas del documento,
// para que sigan en su sitio al hacer scroll. Sin DOM: se prueba solo.

import type { CritterSprite } from './critter-layer'

export interface Point {
  x: number
  y: number
}

export interface LifeWorld {
  /** La parte de la página que se ve: por sus bordes entran y salen los que vuelan */
  screen: { left: number; top: number; width: number; height: number }
  /** Mamá, crías y ciervos de visita: lo que asusta a los bichos */
  ducks: Point[]
  pointer: Point | null
  /** Rectángulo del estanque; null mientras no se conozca */
  pond: { left: number; top: number; width: number; height: number } | null
  isPondWater: (x: number, y: number) => boolean
  river: {
    sample: (x: number, y: number) => { x: number; y: number; flowX: number; flowY: number } | null
    pickPoint: (random: () => number) => Point | null
  }
  lilypads: Point[]
  feeder: Point | null
  /** Roca junto a la que vive la tortuga */
  rock: Point | null
  /** Zona de juego de las crías (x, y es el centro) */
  home: { x: number; y: number; width: number; height: number } | null
  /** Manta del picnic (x, y es el centro), con su enjambre de mariposas */
  picnic?: { x: number; y: number; width: number; height: number } | null
  /** Turno para los actos vistosos; null si la escena está llena */
  requestTurn: (id: string) => (() => void) | null
  /** Onda y gotas donde algo toca el agua */
  splash: (x: number, y: number, strength: number) => void
}

export interface Animal {
  step: (dt: number, world: LifeWorld) => CritterSprite[]
  /** Al retirarlo: devuelve el turno que tenga pedido */
  dispose: () => void
}

interface Sheet {
  src: string
  frames: number
  /** Lado en pantalla: 2 px por píxel de arte */
  size: number
}

const sheet = (name: string, frames: number, cell: number): Sheet => ({
  src: `/images/scene/${name}.webp`,
  frames,
  size: cell * 2,
})

export const SHEETS = {
  fish: sheet('fish', 4, 16),
  fishJump: sheet('fish-jump', 5, 16),
  frog: sheet('frog', 5, 16),
  turtle: sheet('turtle', 5, 20),
  sparrow: sheet('sparrow', 5, 14),
  cyan: sheet('butterfly-cyan', 4, 10),
  amber: sheet('butterfly-amber', 4, 10),
  rose: sheet('butterfly-rose', 4, 10),
  violet: sheet('butterfly-violet', 4, 10),
  lemon: sheet('butterfly-lemon', 4, 10),
  white: sheet('butterfly-white', 4, 10),
} as const

/** Grados; los dibujos miran al norte */
const angleOf = (dx: number, dy: number) => (Math.atan2(dx, -dy) * 180) / Math.PI

/** Gira hacia un ángulo por el camino corto, sin pasarse */
function turnTowards(current: number, target: number, step: number) {
  const delta = ((((target - current) % 360) + 540) % 360) - 180
  return current + Math.max(-step, Math.min(step, delta))
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Lo más cercano que asusta: un pato o el cursor, cada uno con su distancia de seguridad */
export function threatNear(at: Point, world: LifeWorld, duckReach: number, pointerReach: number): Point | null {
  let found: Point | null = null
  let best = Infinity
  const consider = (other: Point | null, reach: number) => {
    if (!other) return
    const gap = distance(at, other)
    if (gap < reach && gap < best) {
      best = gap
      found = other
    }
  }
  world.ducks.forEach((duck) => consider(duck, duckReach))
  consider(world.pointer, pointerReach)
  return found
}

function draw(
  source: Sheet,
  frame: number,
  at: Point,
  angle: number,
  layer: CritterSprite['layer'],
  extra: Partial<CritterSprite> = {}
): CritterSprite {
  return { src: source.src, frames: source.frames, size: source.size, frame, x: at.x, y: at.y, angle, layer, ...extra }
}

// ─── Peces del estanque ──────────────────────────────────────────────────────

const FISH_SPEED = 18
const FISH_FLEE_SPEED = 85
const FISH_SHY = 58
const JUMP_TIME = 0.85
const JUMP_REACH = 26
const FIRST_JUMP = 8

interface Fish {
  /** Posición y destino dentro del estanque (0..1): aguantan un cambio de tamaño */
  at: Point | null
  goal: Point | null
  angle: number
  clock: number
  rest: number
}

/** Tres carpas que nadan por el estanque, huyen de los patos y de vez en cuando saltan */
export class FishSchool implements Animal {
  private readonly fish: Fish[]
  private nextJump = FIRST_JUMP
  private jump: { fish: Fish; time: number; release: () => void } | null = null

  constructor(
    private readonly random: () => number = Math.random,
    count = 3
  ) {
    this.fish = Array.from({ length: count }, (_, i) => ({
      at: null,
      goal: null,
      angle: random() * 360,
      clock: i * 0.37,
      rest: 0,
    }))
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    const pond = world.pond
    if (!pond) return []
    const toPoint = (uv: Point): Point => ({ x: pond.left + uv.x * pond.width, y: pond.top + uv.y * pond.height })
    const toUv = (p: Point): Point => ({ x: (p.x - pond.left) / pond.width, y: (p.y - pond.top) / pond.height })

    const sprites: CritterSprite[] = []
    for (const fish of this.fish) {
      if (!fish.at) {
        const spot = this.randomWater(world)
        if (!spot) continue
        fish.at = toUv(spot)
      }
      if (fish === this.jump?.fish) continue
      const here = toPoint(fish.at)
      const threat = threatNear(here, world, FISH_SHY, FISH_SHY)
      const speed = threat ? this.flee(fish, here, threat, dt, world, toUv) : this.wander(fish, here, dt, world, toPoint, toUv)
      fish.clock += dt * (speed > 40 ? 16 : speed > 0 ? 7 : 3)
      sprites.push(draw(SHEETS.fish, Math.floor(fish.clock) % 4, toPoint(fish.at), fish.angle, 'water'))
    }
    this.stepJump(dt, world, toPoint, toUv, sprites)
    return sprites
  }

  dispose() {
    this.jump?.release()
    this.jump = null
  }

  private randomWater(world: LifeWorld): Point | null {
    const pond = world.pond!
    for (let i = 0; i < 24; i++) {
      const spot = {
        x: pond.left + (0.15 + this.random() * 0.7) * pond.width,
        y: pond.top + (0.3 + this.random() * 0.55) * pond.height,
      }
      if (world.isPondWater(spot.x, spot.y)) return spot
    }
    return null
  }

  /** Aletea alejándose; si hay orilla, prueba a ladearse */
  private flee(
    fish: Fish,
    here: Point,
    threat: Point,
    dt: number,
    world: LifeWorld,
    toUv: (p: Point) => Point
  ): number {
    fish.goal = null
    fish.rest = 0
    const away = Math.atan2(here.y - threat.y, here.x - threat.x)
    for (const bias of [0, 1, -1, 2, -2]) {
      const angle = away + bias
      const next = {
        x: here.x + Math.cos(angle) * FISH_FLEE_SPEED * dt,
        y: here.y + Math.sin(angle) * FISH_FLEE_SPEED * dt,
      }
      if (!world.isPondWater(next.x, next.y)) continue
      fish.at = toUv(next)
      fish.angle = turnTowards(fish.angle, angleOf(Math.cos(angle), Math.sin(angle)), 720 * dt)
      return FISH_FLEE_SPEED
    }
    return 0
  }

  private wander(
    fish: Fish,
    here: Point,
    dt: number,
    world: LifeWorld,
    toPoint: (uv: Point) => Point,
    toUv: (p: Point) => Point
  ): number {
    if (fish.rest > 0) {
      fish.rest -= dt
      return 0
    }
    if (!fish.goal) {
      const spot = this.randomWater(world)
      if (!spot) return 0
      fish.goal = toUv(spot)
    }
    const goal = toPoint(fish.goal)
    const gap = distance(here, goal)
    if (gap < 6) {
      fish.goal = null
      fish.rest = this.random() * 1.6
      return 0
    }
    const next = { x: here.x + ((goal.x - here.x) / gap) * FISH_SPEED * dt, y: here.y + ((goal.y - here.y) / gap) * FISH_SPEED * dt }
    if (!world.isPondWater(next.x, next.y)) {
      // La orilla se cruza en el camino: otro rumbo
      fish.goal = null
      return 0
    }
    fish.at = toUv(next)
    fish.angle = turnTowards(fish.angle, angleOf(goal.x - here.x, goal.y - here.y), 200 * dt)
    return FISH_SPEED
  }

  private stepJump(
    dt: number,
    world: LifeWorld,
    toPoint: (uv: Point) => Point,
    toUv: (p: Point) => Point,
    sprites: CritterSprite[]
  ) {
    if (!this.jump) {
      this.nextJump -= dt
      if (this.nextJump > 0) return
      const calm = this.fish.filter((f) => f.at && !threatNear(toPoint(f.at), world, FISH_SHY * 1.5, FISH_SHY * 1.5))
      const fish = calm[Math.floor(this.random() * calm.length)]
      const release = fish ? world.requestTurn('fish') : null
      if (!fish || !release) {
        this.nextJump = 3
        return
      }
      this.jump = { fish, time: 0, release }
      const start = toPoint(fish.at!)
      world.splash(start.x, start.y, 0.5)
      return
    }

    const { fish } = this.jump
    this.jump.time += dt
    const radians = (fish.angle * Math.PI) / 180
    const here = toPoint(fish.at!)
    const next = {
      x: here.x + Math.sin(radians) * (JUMP_REACH / JUMP_TIME) * dt,
      y: here.y - Math.cos(radians) * (JUMP_REACH / JUMP_TIME) * dt,
    }
    if (world.isPondWater(next.x, next.y)) fish.at = toUv(next)

    if (this.jump.time >= JUMP_TIME) {
      const end = toPoint(fish.at!)
      world.splash(end.x, end.y, 0.8)
      this.jump.release()
      this.jump = null
      fish.goal = null
      this.nextJump = 14 + this.random() * 14
      sprites.push(draw(SHEETS.fish, 0, end, fish.angle, 'water'))
      return
    }
    const frame = Math.min(4, Math.floor((this.jump.time / JUMP_TIME) * 5))
    sprites.push(draw(SHEETS.fishJump, frame, toPoint(fish.at!), fish.angle, 'ground'))
  }
}

// ─── Peces del río ───────────────────────────────────────────────────────────

const RIVER_FISH_SPEED = 16
const RIVER_FLEE_SPEED = 70

/** Un pez que recorre el cauce, arriba y abajo */
export class RiverFish implements Animal {
  private at: Point | null = null
  private way = 1
  private angle = 0
  private clock = 0

  constructor(private readonly random: () => number = Math.random) {
    this.way = random() < 0.5 ? 1 : -1
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    if (!this.at) this.at = world.river.pickPoint(this.random)
    if (!this.at) return []
    const flow = world.river.sample(this.at.x, this.at.y)
    if (!flow) {
      this.at = null
      return []
    }
    const speed = threatNear(this.at, world, FISH_SHY, FISH_SHY) ? RIVER_FLEE_SPEED : RIVER_FISH_SPEED
    this.clock += dt
    const length = Math.hypot(flow.flowX, flow.flowY) || 1
    const ux = (flow.flowX / length) * this.way
    const uy = (flow.flowY / length) * this.way
    // Serpentea un poco y vuelve hacia el centro del cauce para no rozar las orillas
    const sway = Math.sin(this.clock * 2) * 6
    const pull = Math.min(1, dt * 0.8)
    const next = {
      x: this.at.x + ux * speed * dt - uy * sway * dt + (flow.x - this.at.x) * pull,
      y: this.at.y + uy * speed * dt + ux * sway * dt + (flow.y - this.at.y) * pull,
    }
    if (world.river.sample(next.x, next.y)) this.at = next
    else this.way = -this.way
    this.angle = turnTowards(this.angle, angleOf(ux, uy), 360 * dt)
    const frame = Math.floor(this.clock * (speed > 40 ? 16 : 7)) % 4
    return [draw(SHEETS.fish, frame, this.at, this.angle, 'water')]
  }

  dispose() {}
}

// ─── Rana ────────────────────────────────────────────────────────────────────

const FROG_SHY = 52
const CROUCH_TIME = 0.18
const LEAP_TIME = 0.5
const FROG_DIVE = 48
const FROG_SWIM = 16

type FrogState =
  | { kind: 'perch'; pad: number }
  | { kind: 'crouch'; from: Point; to: Point; pad: number | null; time: number }
  | { kind: 'leap'; from: Point; to: Point; pad: number | null; time: number }
  | { kind: 'swim'; at: Point; pad: number; time: number }

/** Toma el sol en un nenúfar, croa, cambia de hoja a saltos y se zambulle si se acercan */
export class Frog implements Animal {
  private state: FrogState = { kind: 'perch', pad: 0 }
  private croakIn = 4
  private croak = 0
  private hopIn = 14
  private angle = 200
  private release: (() => void) | null = null

  constructor(private readonly random: () => number = Math.random) {}

  get mode() {
    return this.state.kind
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    const pads = world.lilypads
    if (pads.length === 0) return []
    const state = this.state

    if (state.kind === 'perch') return this.perch(dt, world, state.pad % pads.length)

    if (state.kind === 'crouch') {
      state.time += dt
      if (state.time >= CROUCH_TIME) this.state = { ...state, kind: 'leap', time: 0 }
      return [draw(SHEETS.frog, 2, state.from, this.angle, 'ground')]
    }

    if (state.kind === 'leap') {
      state.time += dt
      const t = Math.min(1, state.time / LEAP_TIME)
      const at = { x: state.from.x + (state.to.x - state.from.x) * t, y: state.from.y + (state.to.y - state.from.y) * t }
      // Vista desde arriba, saltar es crecer y separarse de la sombra
      const height = Math.sin(t * Math.PI)
      const sprite = draw(SHEETS.frog, 3, at, this.angle, 'ground', {
        size: SHEETS.frog.size * (1 + height * 0.3),
        shadow: { dx: height * 6, dy: height * 18 },
      })
      if (t >= 1) this.land(state, world)
      return [sprite]
    }

    state.time += dt
    const pad = pads[state.pad % pads.length]
    const gap = distance(state.at, pad)
    // Espera escondida hasta que pase el susto y vuelve nadando a una hoja
    if (state.time > 3 && !threatNear(pad, world, FROG_SHY, FROG_SHY)) {
      if (gap < 34) {
        this.jump(state.at, pad, state.pad)
      } else {
        state.at = {
          x: state.at.x + ((pad.x - state.at.x) / gap) * FROG_SWIM * dt,
          y: state.at.y + ((pad.y - state.at.y) / gap) * FROG_SWIM * dt,
        }
        this.angle = turnTowards(this.angle, angleOf(pad.x - state.at.x, pad.y - state.at.y), 240 * dt)
      }
    }
    return [draw(SHEETS.frog, 4, state.at, this.angle, 'water')]
  }

  dispose() {
    this.release?.()
    this.release = null
  }

  private perch(dt: number, world: LifeWorld, pad: number): CritterSprite[] {
    const pads = world.lilypads
    const at = pads[pad]
    const threat = threatNear(at, world, FROG_SHY, FROG_SHY)
    if (threat) {
      const water = this.waterAway(at, threat, world)
      if (water) {
        this.jump(at, water, null, (pad + 1) % pads.length)
        return [draw(SHEETS.frog, 2, at, this.angle, 'ground')]
      }
    }

    this.croakIn -= dt
    if (this.croakIn <= 0) {
      this.croak = 0.9
      this.croakIn = 5 + this.random() * 6
    }
    this.croak = Math.max(0, this.croak - dt)

    this.hopIn -= dt
    if (this.hopIn <= 0 && pads.length > 1) {
      this.release = world.requestTurn('frog')
      if (this.release) {
        this.hopIn = 18 + this.random() * 17
        const other = (pad + 1) % pads.length
        this.jump(at, pads[other], other)
      } else {
        this.hopIn = 3
      }
    }
    const frame = this.croak > 0 && Math.floor(this.croak * 5) % 2 === 0 ? 1 : 0
    return [draw(SHEETS.frog, frame, at, this.angle, 'ground')]
  }

  private jump(from: Point, to: Point, pad: number | null, next = 0) {
    this.angle = angleOf(to.x - from.x, to.y - from.y)
    this.croak = 0
    // `pad` null = salta al agua y después irá nadando a la hoja `next`
    this.state = { kind: 'crouch', from, to, pad, time: 0 }
    this.afterDive = next
  }

  private afterDive = 0

  private land(state: { to: Point; pad: number | null }, world: LifeWorld) {
    this.dispose()
    if (state.pad !== null) {
      this.state = { kind: 'perch', pad: state.pad }
      return
    }
    world.splash(state.to.x, state.to.y, 0.9)
    this.state = { kind: 'swim', at: state.to, pad: this.afterDive, time: 0 }
  }

  private waterAway(at: Point, threat: Point, world: LifeWorld): Point | null {
    const away = Math.atan2(at.y - threat.y, at.x - threat.x)
    for (const bias of [0, 0.8, -0.8, 1.7, -1.7, Math.PI]) {
      const spot = { x: at.x + Math.cos(away + bias) * FROG_DIVE, y: at.y + Math.sin(away + bias) * FROG_DIVE }
      if (world.isPondWater(spot.x, spot.y)) return spot
    }
    return null
  }
}

// ─── Tortuga ─────────────────────────────────────────────────────────────────

const TURTLE_SPEED = 9
const TURTLE_SHY = 56

/** Pasea despacio alrededor de su roca y se mete en el caparazón si alguien se arrima */
export class Turtle implements Animal {
  private offset: Point = { x: 14, y: 36 }
  private goal: Point | null = null
  private timer = 3
  private calm = 0
  private hidden = false
  private angle = 250
  private clock = 0

  constructor(private readonly random: () => number = Math.random) {}

  get isHidden() {
    return this.hidden
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    if (!world.rock) return []
    const at = { x: world.rock.x + this.offset.x, y: world.rock.y + this.offset.y }
    if (threatNear(at, world, TURTLE_SHY, TURTLE_SHY)) {
      this.hidden = true
      this.calm = 0
    } else if (this.hidden) {
      this.calm += dt
      if (this.calm > 1.5) {
        this.hidden = false
        this.timer = 1 + this.random() * 2
        this.goal = null
      }
    }
    if (this.hidden) return [draw(SHEETS.turtle, 4, at, this.angle, 'floor')]

    if (!this.goal) {
      this.timer -= dt
      if (this.timer <= 0) {
        // Solo por la derecha y por debajo: a la izquierda de la roca está el arbusto
        const angle = (-0.15 + this.random() * 0.75) * Math.PI
        const radius = 34 + this.random() * 12
        const goal = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }
        // El arroyo pasa al lado: si ahí hay agua, lo piensa otra vez
        if (world.river.sample(world.rock.x + goal.x, world.rock.y + goal.y)) this.timer = 0.5
        else this.goal = goal
      }
      return [draw(SHEETS.turtle, 0, at, this.angle, 'floor')]
    }

    const gap = distance(this.offset, this.goal)
    if (gap < 1.5) {
      this.goal = null
      this.timer = 3 + this.random() * 5
      return [draw(SHEETS.turtle, 0, at, this.angle, 'floor')]
    }
    const stride = Math.min(gap, TURTLE_SPEED * dt)
    const dx = (this.goal.x - this.offset.x) / gap
    const dy = (this.goal.y - this.offset.y) / gap
    this.offset = { x: this.offset.x + dx * stride, y: this.offset.y + dy * stride }
    this.angle = turnTowards(this.angle, angleOf(dx, dy), 90 * dt)
    this.clock += dt
    return [draw(SHEETS.turtle, Math.floor(this.clock * 4) % 4, at, this.angle, 'floor')]
  }

  dispose() {}
}

// ─── Gorrión ─────────────────────────────────────────────────────────────────

/** Velocidad media de vuelo (px/s) y lo mínimo que dura un trayecto */
const SPARROW_SPEED = 260
const MIN_FLIGHT = 1.2
/** Cuánto queda fuera de la pantalla el punto por el que entra o sale */
const BEYOND_EDGE = 40
// Las crías juegan junto al comedero: si fuera más miedoso no bajaría nunca
const SPARROW_DUCK_SHY = 34
const SPARROW_POINTER_SHY = 58
const FIRST_VISIT = 6

type SparrowState = 'away' | 'arrive' | 'ground' | 'leave'

/** Un trayecto en curva, con sus puntos respecto al comedero */
interface Flight {
  from: Point
  bend: Point
  to: Point
  duration: number
}

/** Un punto justo fuera de la pantalla, por uno de sus cuatro bordes al azar */
function beyondEdge(screen: LifeWorld['screen'], random: () => number): Point {
  const edge = Math.floor(random() * 4)
  const x = screen.left + random() * screen.width
  const y = screen.top + random() * screen.height
  if (edge === 0) return { x: screen.left - BEYOND_EDGE, y }
  if (edge === 1) return { x: screen.left + screen.width + BEYOND_EDGE, y }
  if (edge === 2) return { x, y: screen.top - BEYOND_EDGE }
  return { x, y: screen.top + screen.height + BEYOND_EDGE }
}

/** Baja a picotear al comedero y sale volando en cuanto se acerca alguien */
export class Sparrow implements Animal {
  private state: SparrowState = 'away'
  private timer = FIRST_VISIT
  private time = 0
  /** Posición respecto al comedero */
  private offset: Point = { x: 0, y: 0 }
  private landing: Point = { x: 22, y: -16 }
  private flight: Flight = { from: { x: 0, y: 0 }, bend: { x: 0, y: 0 }, to: { x: 0, y: 0 }, duration: MIN_FLIGHT }
  private angle = 0
  private action = 0
  private frame = 0
  private release: (() => void) | null = null

  constructor(private readonly random: () => number = Math.random) {}

  get mode() {
    return this.state
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    const feeder = world.feeder
    if (!feeder) return []
    const place = (offset: Point) => ({ x: feeder.x + offset.x, y: feeder.y + offset.y })
    const fromFeeder = (at: Point) => ({ x: at.x - feeder.x, y: at.y - feeder.y })

    if (this.state === 'away') {
      this.timer -= dt
      if (this.timer > 0) return []
      // Por el lado del comedero que queda lejos del nido
      this.landing = { x: 24 + this.random() * 16, y: -16 + this.random() * 12 }
      const busy = threatNear(place(this.landing), world, SPARROW_DUCK_SHY * 1.4, SPARROW_POINTER_SHY * 1.4)
      this.release = busy ? null : world.requestTurn('sparrow')
      if (!this.release) {
        this.timer = 3
        return []
      }
      this.plan(fromFeeder(beyondEdge(world.screen, this.random)), this.landing)
      this.state = 'arrive'
      return []
    }

    this.time += dt

    if (this.state === 'arrive') {
      const t = Math.min(1, this.time / this.flight.duration)
      // Frena al posarse
      this.follow(1 - Math.pow(1 - t, 1.5))
      const sprite = this.flying(place(this.offset), 1 - t)
      if (t >= 1) {
        this.state = 'ground'
        this.timer = 8 + this.random() * 6
        this.action = 0.3
        this.frame = 0
        this.dispose()
      }
      return [sprite]
    }

    if (this.state === 'ground') {
      const at = place(this.offset)
      const threat = threatNear(at, world, SPARROW_DUCK_SHY, SPARROW_POINTER_SHY)
      this.timer -= dt
      if (threat || this.timer <= 0) {
        this.takeOff(world, at, threat, fromFeeder)
        return [this.flying(at, 0)]
      }
      this.peck(dt)
      return [draw(SHEETS.sparrow, this.frame, place(this.offset), this.angle, 'air')]
    }

    const t = Math.min(1, this.time / this.flight.duration)
    // Coge carrerilla al despegar
    this.follow(Math.pow(t, 1.5))
    const sprite = this.flying(place(this.offset), t)
    if (t >= 1) {
      this.state = 'away'
      this.timer = 20 + this.random() * 16
    }
    return [sprite]
  }

  dispose() {
    this.release?.()
    this.release = null
  }

  private flying(at: Point, altitude: number): CritterSprite {
    const frame = 3 + (Math.floor(this.time * 12) % 2)
    return draw(SHEETS.sparrow, frame, at, this.angle, 'air', {
      shadow: { dx: 3 + altitude * 22, dy: 5 + altitude * 34 },
    })
  }

  /** Traza el trayecto: nunca en línea recta */
  private plan(from: Point, to: Point) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const swerve = (this.random() - 0.5) * 0.5
    const bend = { x: from.x + dx / 2 - dy * swerve, y: from.y + dy / 2 + dx * swerve }
    this.flight = { from, bend, to, duration: Math.max(MIN_FLIGHT, Math.hypot(dx, dy) / SPARROW_SPEED) }
    this.time = 0
    this.offset = from
    this.angle = angleOf(bend.x - from.x, bend.y - from.y)
  }

  /** Lo coloca en su punto del trayecto, mirando hacia donde va */
  private follow(progress: number) {
    const { from, bend, to } = this.flight
    const rest = 1 - progress
    this.offset = {
      x: rest * rest * from.x + 2 * rest * progress * bend.x + progress * progress * to.x,
      y: rest * rest * from.y + 2 * rest * progress * bend.y + progress * progress * to.y,
    }
    const x = rest * (bend.x - from.x) + progress * (to.x - bend.x)
    const y = rest * (bend.y - from.y) + progress * (to.y - bend.y)
    if (x || y) this.angle = angleOf(x, y)
  }

  /** Se va por cualquier borde; si algo le ha asustado, por uno que no le haga pasarle por encima */
  private takeOff(world: LifeWorld, from: Point, threat: Point | null, fromFeeder: (at: Point) => Point) {
    let exit = beyondEdge(world.screen, this.random)
    for (let attempt = 0; threat && attempt < 8; attempt++) {
      if ((exit.x - from.x) * (from.x - threat.x) + (exit.y - from.y) * (from.y - threat.y) > 0) break
      exit = beyondEdge(world.screen, this.random)
    }
    this.plan(this.offset, fromFeeder(exit))
    this.state = 'leave'
  }

  /** En el suelo: picotea, da saltitos y mira alrededor */
  private peck(dt: number) {
    this.action -= dt
    if (this.action > 0) return
    const roll = this.random()
    this.action = 0.25 + this.random() * 0.5
    if (roll < 0.45) {
      this.frame = this.frame === 1 ? 0 : 1
    } else if (roll < 0.7) {
      const radians = (this.angle * Math.PI) / 180
      const next = { x: this.offset.x + Math.sin(radians) * 6, y: this.offset.y - Math.cos(radians) * 6 }
      // No se aleja de donde se posó: si va a salirse, da media vuelta
      if (distance(next, this.landing) > 16) this.angle += 180
      else this.offset = next
      this.frame = 2
    } else {
      this.angle += (this.random() - 0.5) * 140
      this.frame = 0
    }
  }
}

// ─── Mariposas ───────────────────────────────────────────────────────────────

const BUTTERFLY_SPEED = 28
const BUTTERFLY_FLEE_SPEED = 74
const BUTTERFLY_SHY = 46

const BUTTERFLY_COLORS = ['amber', 'rose', 'cyan', 'violet', 'lemon', 'white'] as const
type ButterflyColor = (typeof BUTTERFLY_COLORS)[number]
/** Las que acuden al picnic */
export const SWARM = 30

/** Revolotea sin rumbo fijo alrededor de unas flores y se posa a ratos */
export class Butterfly implements Animal {
  private offset: Point = { x: 0, y: 0 }
  private goal: Point = { x: 0, y: 0 }
  private rest = 0
  private clock = 0
  private angle = 0
  private last: Point | null = null

  constructor(
    private readonly color: ButterflyColor,
    private readonly anchor: (world: LifeWorld) => Point | null,
    /** Por dónde revolotea alrededor del ancla */
    private readonly roam: (world: LifeWorld, random: () => number, from: Point | null) => Point,
    private readonly random: () => number = Math.random
  ) {}

  /** Dónde está, para que las crías puedan perseguirla */
  get position() {
    return this.last
  }

  step(dt: number, world: LifeWorld): CritterSprite[] {
    const anchor = this.anchor(world)
    if (!anchor) {
      this.last = null
      return []
    }
    // Aparece ya en su sitio y a su ritmo, no todas a la vez desde el centro
    if (!this.last) {
      this.offset = this.roam(world, this.random, null)
      this.goal = this.offset
      this.clock = this.random() * 10
    }
    this.clock += dt
    const at = { x: anchor.x + this.offset.x, y: anchor.y + this.offset.y }
    const scared = world.pointer && distance(at, world.pointer) < BUTTERFLY_SHY
    if (scared) {
      const away = Math.atan2(at.y - world.pointer!.y, at.x - world.pointer!.x)
      this.goal = { x: this.offset.x + Math.cos(away) * 60, y: this.offset.y + Math.sin(away) * 60 }
      this.rest = 0
    }

    if (this.rest > 0) {
      this.rest -= dt
    } else {
      const gap = distance(this.offset, this.goal)
      if (gap < 4) {
        if (this.random() < 0.3) this.rest = 0.8 + this.random() * 1.8
        this.goal = this.roam(world, this.random, this.offset)
      } else {
        const speed = scared ? BUTTERFLY_FLEE_SPEED : BUTTERFLY_SPEED
        const dx = (this.goal.x - this.offset.x) / gap
        const dy = (this.goal.y - this.offset.y) / gap
        // Zigzag: nunca vuelan en línea recta
        const jitter = Math.sin(this.clock * 9) * 22
        this.offset = {
          x: this.offset.x + (dx * speed - dy * jitter) * dt,
          y: this.offset.y + (dy * speed + dx * jitter) * dt,
        }
        this.angle = turnTowards(this.angle, angleOf(dx, dy), 260 * dt)
      }
    }

    this.last = { x: anchor.x + this.offset.x, y: anchor.y + this.offset.y }
    const frame = Math.floor(this.clock * (this.rest > 0 ? 2.5 : 11)) % 4
    return [
      draw(SHEETS[this.color], frame, this.last, this.angle, 'air', { shadow: { dx: 5, dy: this.rest > 0 ? 3 : 12 } }),
    ]
  }

  dispose() {}
}

// ─── El conjunto ─────────────────────────────────────────────────────────────

/** Los que de noche se recogen */
export const isDiurnal = (animal: Animal) => animal instanceof Sparrow || animal instanceof Butterfly

/** Por cualquier punto de una caja */
const within = (x: number, y: number) => (_: LifeWorld, random: () => number): Point => ({
  x: (random() - 0.5) * 2 * x,
  y: (random() - 0.5) * 2 * y,
})

/** Dan vueltas por el borde de la manta, a tramos cortos: así casi nunca cruzan por delante de la web */
function aroundPicnic({ picnic }: LifeWorld, random: () => number, from: Point | null): Point {
  const [halfX, halfY] = [(picnic?.width ?? 0) / 2, (picnic?.height ?? 0) / 2]
  const angle = from
    ? Math.atan2(from.y / (halfY || 1), from.x / (halfX || 1)) + (random() - 0.5) * 1.5
    : random() * Math.PI * 2
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  // Del círculo al contorno de la caja, y de ahí hacia fuera; más cerca que lejos
  const edge = 1 / Math.max(Math.abs(cos), Math.abs(sin))
  const out = random() ** 1.6 * 58
  return { x: cos * edge * halfX + cos * out, y: sin * edge * halfY + sin * out }
}

export function createPondLife(random: () => number = Math.random) {
  const meadowButterfly = new Butterfly('amber', (world) => world.home, within(70, 44), random)
  const animals: Animal[] = [
    new FishSchool(random),
    new RiverFish(random),
    new RiverFish(random),
    new Frog(random),
    new Turtle(random),
    new Sparrow(random),
    meadowButterfly,
    new Butterfly(
      'cyan',
      (world) =>
        world.pond && { x: world.pond.left + world.pond.width * 0.1, y: world.pond.top + world.pond.height * 0.16 },
      within(56, 40),
      random
    ),
    ...Array.from({ length: SWARM }, (_, i) =>
      new Butterfly(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length], (world) => world.picnic ?? null, aroundPicnic, random)),
  ]
  return { animals, meadowButterfly }
}
