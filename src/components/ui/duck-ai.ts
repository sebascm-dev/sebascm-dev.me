// Máquina de estados y navegación libre del pato 3D blanco por toda la pantalla.
// Camina libremente, esquiva rocas/árboles, sacude arbustos al pasar, deja huellas húmedas al salir
// del estanque, come en su comedero, persigue migas de pan, se refresca en el estanque y se deja arrastrar.
// Módulo puro sin Three.js ni DOM: 100 % testeable y reutilizable con cualquier modelo .glb.
// Aquí está el movimiento (cómo llega y cómo se anima); qué le apetece hacer lo decide duck-routine.ts.

import { DuckRoutine, type DuckPlan, type RoutinePurpose, type RoutineWorld, type RouteName } from './duck-routine'
import { bankRoute, floatRoute, fromNearest, type RoutePoint } from './duck-route'
import type { BroodScene, Huddle, Pool } from './ducklings'
import type { CareOrder } from './family-care'
import { POND_SWIM_BOUNDS } from './pond-shader'
import type { DuckRiver } from './river-store'

export type DuckState =
  | 'idle'
  | 'walk'
  | 'swim'
  | 'curious'
  | 'quack'
  | 'dive'
  | 'eat'
  | 'preen'
  | 'guard'
  | 'grabbed'
  | 'falling'

export interface WaterNavGrid {
  /** Devuelve true si (u, v) cae dentro de la zona navegable profunda del estanque */
  isNavigable: (u: number, v: number) => boolean
  /** Ajusta cualquier (u, v) hacia el punto navegable más cercano */
  clampToWater: (u: number, v: number) => { u: number; v: number }
}

export interface PondRect {
  left: number
  top: number
  width: number
  height: number
}

export interface SceneCircle {
  id: string
  x: number
  y: number
  radius: number
}

export interface DuckSceneObjects {
  feeder: { x: number; y: number; radius: number } | null
  /** Dónde viven la rana y la tortuga; la pata no los usa */
  lilypads?: { x: number; y: number }[]
  turtleRock?: { x: number; y: number }
  obstacles: SceneCircle[]
  bushes: SceneCircle[]
  /** Nido donde descansa después de comer */
  nest?: { x: number; y: number; radius: number } | null
  /** Prado de la familia (centro y tamaño); con él la pata vive allí y solo sale a bañarse */
  home?: { x: number; y: number; width: number; height: number } | null
  puddle?: { x: number; y: number; radius: number } | null
}

export interface DuckCrumb {
  id: number
  x: number
  y: number
}

export interface DuckPose {
  /** Posición en píxeles de viewport (CSS px) */
  x: number
  y: number
  /** Orientación del cuerpo en radianes (0 = mirando hacia abajo / +Z, PI/2 = derecha) */
  heading: number
  /** Giro adicional de la cabeza respecto al cuerpo (radianes) */
  headYaw: number
  /** Inclinación de la cabeza arriba/abajo (radianes) */
  headPitch: number
  /** Inclinación frontal del cuerpo (positivo = se zambulle o picotea hacia abajo) */
  bodyPitch: number
  /** Balanceo lateral al andar, nadar o ser arrastrado */
  bodyRoll: number
  /** Oscilación vertical local */
  bobY: number
  /** Altura de elevación en el aire al agarrarlo o soltarlo (0..1) */
  lift: number
  /** Transición suave tierra (0) <-> agua (1) */
  waterBlend: number
  /** True si está sobre agua real del estanque */
  inWater: boolean
  /** Apertura del pico inferior (0..1) */
  beakOpen: number
  /** Aleteo (0..1) */
  wingFlap: number
  /** Sacudida de la cola (-1..1) */
  tailWag: number
  /** Fase de paso/pataleo de cada pata (-1..1) */
  footStepL: number
  footStepR: number
  /** Escala de la sombra */
  shadowScale: number
  /** Echada: cuerpo a ras de suelo y patas recogidas (0..1) */
  sit?: number
  /** Alas abiertas en horizontal, para proteger o cobijar a las crías (0..1) */
  wingSpread?: number
  /** 0..1: dormido, con los ojos cerrados y la cabeza recogida sobre el lomo */
  sleep?: number
  /** Acicalándose: cuello vuelto hacia un ala (-1..1; el signo elige el lado, +1 = `wing_L`) */
  preen?: number
  state: DuckState
}

export interface DuckControllerOptions {
  nav: WaterNavGrid
  /** Río del Hero: segunda masa de agua, con corriente */
  river?: DuckRiver
  viewport?: { width: number; height: number }
  pondRect?: PondRect | null
  sceneObjects?: DuckSceneObjects
  onRipple?: (u: number, v: number, strength: number) => void
  onQuack?: () => void
  onFootprint?: (x: number, y: number, heading: number, side: 'L' | 'R') => void
  onBushRustle?: (id: string, x: number, y: number) => void
  onEatPeck?: (x: number, y: number) => void
  onCrumbEaten?: (id: number) => void
  /** Momento tierno (acaba de dar de comer a las crías): toca un corazón */
  onAffection?: (x: number, y: number) => void
  /** Turno en la escena para sacar a la familia; devuelve cómo soltarlo, o null si no hay sitio */
  requestTurn?: () => (() => void) | null
  random?: () => number
  /** Es de noche: la familia se va a dormir */
  bedtime?: () => boolean
}

const VIEWPORT_MARGIN = 54
const WALK_SPEED = 94 // px/s paseando por la pantalla
const WALK_CURIOUS_SPEED = 152 // px/s yendo curioso hacia migas, comedero u ondas
const SWIM_SPEED = 66 // px/s nadando en el estanque
const SWIM_CURIOUS_SPEED = 104 // px/s nadando curioso
const TURN_RATE = 5.0
const MAX_CRUMBS = 6
const BUSH_RUSTLE_COOLDOWN = 1.8
const RIVER_DRIFT_SPEED = 20 // px/s que arrastra la corriente a un pato quieto
/** Con la familia va a otro ritmo: en casa sin prisa, en fila a paso de cría y río abajo con la corriente */
const PACE: Partial<Record<RoutinePurpose | 'crumb', number>> = { home: 50, nest: 74, bath: 84, float: 92, fetch: 90 }
/** A esta distancia da por pasado un punto intermedio del recorrido */
const WAYPOINT_REACH = 34

/** Fallback geométrico mientras carga la máscara real de píxeles (pond-mask.png) */
export function createEllipticalNavGrid(): WaterNavGrid {
  const { centerU, centerV, radiusU, radiusV } = POND_SWIM_BOUNDS
  const isNavigable = (u: number, v: number) => {
    const du = (u - centerU) / radiusU
    const dv = (v - centerV) / radiusV
    return du * du + dv * dv <= 1.0
  }
  const clampToWater = (u: number, v: number) => {
    const du = (u - centerU) / radiusU
    const dv = (v - centerV) / radiusV
    const len = Math.hypot(du, dv)
    if (len <= 0.96 || len === 0) return { u, v }
    return {
      u: centerU + (du / len) * radiusU * 0.92,
      v: centerV + (dv / len) * radiusV * 0.92,
    }
  }
  return { isNavigable, clampToWater }
}

/** Construye una rejilla navegable exacta leyendo el canal azul (profundidad) de pond-mask.png */
export function createMaskNavGrid(
  depthSamples: Uint8Array,
  width: number,
  height: number,
  threshold = 72
): WaterNavGrid {
  const fallback = createEllipticalNavGrid()

  const isNavigable = (u: number, v: number) => {
    if (u < 0.05 || u > 0.95 || v < 0.24 || v > 0.92) return false
    const x = Math.max(0, Math.min(width - 1, Math.floor(u * width)))
    const y = Math.max(0, Math.min(height - 1, Math.floor(v * height)))
    return depthSamples[y * width + x] >= threshold
  }

  const clampToWater = (u: number, v: number) => {
    if (isNavigable(u, v)) return { u, v }
    const { centerU, centerV } = POND_SWIM_BOUNDS
    for (let i = 1; i <= 20; i++) {
      const t = i / 20
      const cu = u + (centerU - u) * t
      const cv = v + (centerV - v) * t
      if (isNavigable(cu, cv)) return { u: cu, v: cv }
    }
    return fallback.clampToWater(u, v)
  }

  return { isNavigable, clampToWater }
}

function wrapAngle(angle: number): number {
  let a = angle
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

function approachAngle(current: number, target: number, maxStep: number): number {
  const delta = wrapAngle(target - current)
  if (Math.abs(delta) <= maxStep) return wrapAngle(target)
  return wrapAngle(current + Math.sign(delta) * maxStep)
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export class DuckController {
  private nav: WaterNavGrid
  private readonly onRipple?: (u: number, v: number, strength: number) => void
  private readonly onQuack?: () => void
  private readonly onFootprint?: (x: number, y: number, heading: number, side: 'L' | 'R') => void
  private readonly onBushRustle?: (id: string, x: number, y: number) => void
  private readonly onEatPeck?: (x: number, y: number) => void
  private readonly onCrumbEaten?: (id: number) => void
  private readonly rng: () => number
  private readonly river: DuckRiver | null
  private readonly requestTurn?: () => (() => void) | null
  private turn: (() => void) | null = null

  private viewportW: number
  private viewportH: number
  private pondRect: PondRect | null
  private scene: DuckSceneObjects

  private x: number
  private y: number
  private hasAnchoredToPond = false
  private heading = 0.65
  private headYaw = 0
  private headPitch = 0

  private state: DuckState = 'idle'
  private stateTime = 0
  private stateDuration = 1.8
  private totalTime = 0
  private stridePhase = 0
  private lastFootSide: 'L' | 'R' = 'L'

  private targetX: number
  private targetY: number
  private targetPurpose: RoutinePurpose | 'crumb' = 'roam'
  /** Echado en el nido: cabeza recogida */
  private resting = false
  /** Pasando la noche en el nido */
  private sleeping = false
  private sleepDepth = 0
  private readonly bedtime?: () => boolean
  private targetCrumbId: number | null = null
  /** Puntos que faltan después del objetivo actual */
  private route: RoutePoint[] = []
  /** Ya se ha instalado en el prado */
  private homed = false
  /** El estanque tal como lo ven las crías cuando juegan en él */
  private readonly pool: Pool = {
    contains: (x, y) => this.checkInPond(x, y),
    pick: () => this.pickPondTarget(),
    ripple: (x, y, strength) => this.splash(x, y, strength),
  }
  private careOrder: CareOrder = null
  // Posturas, suavizadas fotograma a fotograma
  private sit = 0
  private wingSpread = 0
  private preen = 0
  private preenSide = 1
  private readonly onAffection?: (x: number, y: number) => void

  private inWater = false
  private waterBlend = 0
  private wakeCooldown = 0
  private diveRippleDone = false
  private wetStepsRemaining = 0
  private wetStepCooldown = 0

  private readonly routine: DuckRoutine
  private eatPeckCooldown = 0

  // Objetos interactivos de la escena
  private crumbs: DuckCrumb[] = []
  private nextCrumbId = 1
  private bushCooldowns = new Map<string, number>()

  // Interacción de cursor y arrastre (grab)
  private pointerScreen: { x: number; y: number } | null = null
  private lift = 0
  private dropStartLift = 0
  private grabTargetX = 0
  private grabTargetY = 0
  private dragVelX = 0
  private dragVelY = 0
  private landBounceTime = 0

  constructor(options: DuckControllerOptions) {
    this.nav = options.nav
    this.onRipple = options.onRipple
    this.onQuack = options.onQuack
    this.onFootprint = options.onFootprint
    this.onBushRustle = options.onBushRustle
    this.onEatPeck = options.onEatPeck
    this.onCrumbEaten = options.onCrumbEaten
    this.rng = options.random ?? Math.random
    this.routine = new DuckRoutine(this.rng)
    this.river = options.river ?? null
    this.requestTurn = options.requestTurn
    this.onAffection = options.onAffection
    this.bedtime = options.bedtime
    this.viewportW = options.viewport?.width ?? 1440
    this.viewportH = options.viewport?.height ?? 900
    this.pondRect = options.pondRect ?? null
    this.scene = options.sceneObjects ?? { feeder: null, obstacles: [], bushes: [] }

    const start = this.getPondCenterScreen()
    this.x = start.x
    this.y = start.y
    this.targetX = start.x
    this.targetY = start.y
    if (this.pondRect && this.pondRect.width > 0) {
      this.hasAnchoredToPond = true
      this.inWater = this.checkInWater(this.x, this.y)
      this.waterBlend = this.inWater ? 1 : 0
    }
  }

  private getPondCenterScreen(): { x: number; y: number } {
    if (this.pondRect && this.pondRect.width > 0 && this.pondRect.height > 0) {
      return {
        x: this.pondRect.left + (POND_SWIM_BOUNDS.centerU + 0.04) * this.pondRect.width,
        y: this.pondRect.top + (POND_SWIM_BOUNDS.centerV + 0.02) * this.pondRect.height,
      }
    }
    return {
      x: this.viewportW * 0.82,
      y: Math.min(220, this.viewportH * 0.28),
    }
  }

  private screenToPondUv(x: number, y: number): { u: number; v: number } | null {
    if (!this.pondRect || this.pondRect.width <= 0 || this.pondRect.height <= 0) return null
    return {
      u: (x - this.pondRect.left) / this.pondRect.width,
      v: (y - this.pondRect.top) / this.pondRect.height,
    }
  }

  private pondUvToScreen(u: number, v: number): { x: number; y: number } {
    if (!this.pondRect || this.pondRect.width <= 0 || this.pondRect.height <= 0) {
      return this.getPondCenterScreen()
    }
    return {
      x: this.pondRect.left + u * this.pondRect.width,
      y: this.pondRect.top + v * this.pondRect.height,
    }
  }

  checkInWater(x: number, y: number): boolean {
    return this.checkInPond(x, y) || Boolean(this.river?.sample(x, y))
  }

  /** Onda en el agua que toque: estanque si cae dentro de su rectángulo, río si no */
  private splash(x: number, y: number, strength: number) {
    const uv = this.screenToPondUv(x, y)
    if (uv && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) this.onRipple?.(uv.u, uv.v, strength)
    else this.river?.ripple(x, y, strength)
  }

  private checkInPond(x: number, y: number): boolean {
    const uv = this.screenToPondUv(x, y)
    if (!uv) return false
    if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) return false
    return this.nav.isNavigable(uv.u, uv.v)
  }

  setNavGrid(nav: WaterNavGrid) {
    this.nav = nav
    this.inWater = this.checkInWater(this.x, this.y)
  }

  setSceneObjects(scene: DuckSceneObjects) {
    this.scene = scene
    // La primera vez que sabe dónde está su prado, aparece echada en el nido
    if (this.homed || !scene.home || !scene.nest) return
    this.homed = true
    this.hasAnchoredToPond = true
    this.x = this.targetX = scene.nest.x
    this.y = this.targetY = scene.nest.y
    this.inWater = false
    this.waterBlend = 0
    this.enterIdle(2.5, 1.5)
    // Quien entra de noche se la encuentra ya dormida
    if (this.bedtime?.()) {
      this.fallAsleep()
      this.sit = this.sleepDepth = 1
    }
  }

  private fallAsleep() {
    this.enterIdle(6, 4)
    this.resting = this.sleeping = true
  }

  /** El cursor cuando puede ser una amenaza: fuera de la ventana o sobre la comida no lo es */
  get threat(): { x: number; y: number } | null {
    const pointer = this.pointerScreen
    const feeder = this.scene.feeder
    if (pointer && feeder && Math.hypot(pointer.x - feeder.x, pointer.y - feeder.y) < feeder.radius + 24) return null
    return pointer
  }

  /** Atiende a las crías: cobijarlas, plantar cara o ir a por la que se escapa */
  care(order: CareOrder) {
    const busy =
      !this.homed ||
      this.routine.withBrood ||
      this.state === 'grabbed' ||
      this.state === 'falling' ||
      this.state === 'quack'
    this.careOrder = busy ? null : order
    if (busy) return

    if (order?.kind === 'shelter' || order?.kind === 'guard') {
      if (this.state === 'guard') return
      // Lo que le pide el usuario manda: si va a por comida, no se planta a mitad
      if (this.state === 'curious' || (order.kind === 'guard' && this.state === 'eat')) return
      this.route = []
      this.targetCrumbId = null
      this.state = 'guard'
      this.stateTime = 0
      return
    }
    if (this.state === 'guard') this.enterIdle(1.2, 1.2)

    const free = this.state === 'idle' || this.state === 'preen' || this.state === 'walk'
    if (!free || this.inWater) return
    const fetching = this.state === 'walk' && this.targetPurpose === 'fetch'
    if (order?.kind === 'fetch') {
      if (!fetching) this.enterWalkTo(order.target, 'walk', 'fetch')
      // La fugada no se está quieta
      this.targetX = order.target.x
      this.targetY = order.target.y
      this.stateTime = 0
    } else if (fetching && this.scene.nest) {
      this.enterWalkTo(this.scene.nest, 'walk', 'nest')
    }
  }

  /** Lo que las crías necesitan saber para decidir si juegan, siguen a la madre o chapotean */
  familyScene(): BroodScene {
    const { home = null, nest = null, puddle = null, feeder } = this.scene
    let mode: BroodScene['mode'] = 'follow'
    if (this.homed && home) {
      if (!this.routine.withBrood) mode = 'home'
      else if (this.routine.playtime && this.inWater) mode = 'swim'
    }
    if (mode === 'swim') return { mode, home, nest, puddle, pool: this.pool }
    if (mode !== 'home' || !home) return { mode, home, nest, puddle, onWake: this.pool.ripple }

    let huddle: Huddle | null = null
    if (this.state === 'guard' && this.careOrder?.kind === 'shelter') huddle = { kind: 'under' }
    else if (this.state === 'guard' && this.careOrder?.kind === 'guard') {
      huddle = { kind: 'behind', threat: this.careOrder.toward }
    } else if (this.state === 'idle' && this.sleeping) huddle = { kind: 'sleep' }
    const feast = this.state === 'eat' && feeder ? { x: feeder.x, y: feeder.y } : null
    // Quien se escapa tira hacia abajo, camino del río
    const lure = { x: home.x, y: home.y + home.height * 0.5 + 55 }
    return { mode, home, nest, puddle, huddle, feast, lure }
  }

  setEnvironment(viewportW: number, viewportH: number, pondRect: PondRect | null) {
    if (viewportW > 0) this.viewportW = viewportW
    if (viewportH > 0) this.viewportH = viewportH
    this.pondRect = pondRect

    if (!this.hasAnchoredToPond && pondRect && pondRect.width > 0 && pondRect.height > 0) {
      const start = this.getPondCenterScreen()
      this.x = start.x
      this.y = start.y
      this.targetX = start.x
      this.targetY = start.y
      this.hasAnchoredToPond = true
      this.inWater = this.checkInWater(this.x, this.y)
      this.waterBlend = this.inWater ? 1 : 0
      return
    }

    const marginX = Math.min(VIEWPORT_MARGIN, this.viewportW * 0.25)
    const marginY = Math.min(VIEWPORT_MARGIN, this.viewportH * 0.25)
    this.x = clamp(this.x, marginX, Math.max(marginX, this.viewportW - marginX))
    this.y = clamp(this.y, marginY, Math.max(marginY, this.viewportH - marginY))
  }

  setPointer(x: number | null, y: number | null) {
    this.pointerScreen = x === null || y === null ? null : { x, y }
  }

  /** Punto justo delante del comedero desde donde el pato picotea cómodamente */
  private getFeederStandPoint(): { x: number; y: number } | null {
    const f = this.scene.feeder
    if (!f) return null
    const offset = f.radius + 14
    // Se acerca por el lado derecho del comedero (o desde el lado más cercano)
    const angle = Math.atan2(this.y - f.y, this.x - f.x)
    const clampedAngle = Number.isFinite(angle) ? angle : 0
    return {
      x: clamp(f.x + Math.cos(clampedAngle) * offset, VIEWPORT_MARGIN * 0.6, this.viewportW - VIEWPORT_MARGIN * 0.6),
      y: clamp(f.y + Math.sin(clampedAngle) * offset, VIEWPORT_MARGIN * 0.6, this.viewportH - VIEWPORT_MARGIN * 0.6),
    }
  }

  /** Llama al pato al comedero (ej. cuando el usuario hace clic para rellenarlo) */
  callToFeeder(): boolean {
    if (this.state === 'grabbed' || this.state === 'falling' || !this.scene.feeder) return false
    const stand = this.getFeederStandPoint()
    if (!stand) return false
    const dist = Math.hypot(stand.x - this.x, stand.y - this.y)
    if (dist < 28) {
      this.enterEat()
      return true
    }
    this.route = []
    this.targetX = stand.x
    this.targetY = stand.y
    this.targetPurpose = 'feeder'
    this.targetCrumbId = null
    this.state = 'curious'
    this.stateTime = 0
    this.stateDuration = 14.0
    return true
  }

  /** Suelta una miga de pan en cualquier parte de la pantalla y atrae al pato */
  addCrumb(clientX: number, clientY: number): DuckCrumb {
    const crumb: DuckCrumb = {
      id: this.nextCrumbId++,
      x: clamp(clientX, 32, Math.max(32, this.viewportW - 32)),
      y: clamp(clientY, 32, Math.max(32, this.viewportH - 32)),
    }
    if (this.crumbs.length >= MAX_CRUMBS) {
      const oldest = this.crumbs.shift()
      if (oldest) this.onCrumbEaten?.(oldest.id)
    }
    this.crumbs.push(crumb)

    // Si la miga cae al estanque, deja una pequeña onda
    if (this.checkInWater(crumb.x, crumb.y)) this.splash(crumb.x, crumb.y, 0.72)

    if (this.state !== 'grabbed' && this.state !== 'falling') {
      this.chaseNearestCrumb()
    }
    return crumb
  }

  private chaseNearestCrumb(): boolean {
    if (this.crumbs.length === 0) return false
    let best = this.crumbs[0]
    let bestDist = Math.hypot(best.x - this.x, best.y - this.y)
    for (let i = 1; i < this.crumbs.length; i++) {
      const c = this.crumbs[i]
      const d = Math.hypot(c.x - this.x, c.y - this.y)
      if (d < bestDist) {
        best = c
        bestDist = d
      }
    }
    this.route = []
    this.targetX = best.x
    this.targetY = best.y
    this.targetPurpose = 'crumb'
    this.targetCrumbId = best.id
    this.state = 'curious'
    this.stateTime = 0
    this.stateDuration = 14.0
    return true
  }

  /** Clic en el agua del estanque: el pato camina o nada curioso hacia la onda */
  handlePondClick(clientX: number, clientY: number): boolean {
    if (this.state === 'grabbed' || this.state === 'falling') return false
    const uv = this.screenToPondUv(clientX, clientY)
    if (!uv) return false
    const clampedUv = this.nav.clampToWater(uv.u, uv.v)
    const target = this.pondUvToScreen(clampedUv.u, clampedUv.v)
    if (Math.hypot(target.x - this.x, target.y - this.y) < 18) return false

    this.route = []
    this.targetX = target.x
    this.targetY = target.y
    this.targetPurpose = 'pond'
    this.targetCrumbId = null
    this.state = 'curious'
    this.stateTime = 0
    this.stateDuration = 12.0
    this.diveRippleDone = false
    return true
  }

  /** Clic rápido sobre el pato: «cuac», aleteo y salpicadura si está en el agua */
  triggerQuack() {
    if (this.state === 'grabbed' || this.state === 'falling') return
    this.route = []
    this.state = 'quack'
    this.stateTime = 0
    this.stateDuration = 0.85
    if (this.inWater) this.splash(this.x, this.y, 1.05)
    this.onQuack?.()
  }

  /** El usuario agarra al pato para moverlo de sitio por la pantalla */
  startGrab(clientX: number, clientY: number) {
    if (this.inWater) this.splash(this.x, this.y, 1.0)
    this.route = []
    this.state = 'grabbed'
    this.stateTime = 0
    this.stateDuration = Number.POSITIVE_INFINITY
    this.grabTargetX = clamp(clientX, 24, Math.max(24, this.viewportW - 24))
    this.grabTargetY = clamp(clientY, 24, Math.max(24, this.viewportH - 24))
    this.dragVelX = 0
    this.dragVelY = 0
    this.onQuack?.()
  }

  /** Actualiza la posición del pato mientras se arrastra */
  moveGrab(clientX: number, clientY: number) {
    if (this.state !== 'grabbed') return
    const nextX = clamp(clientX, 24, Math.max(24, this.viewportW - 24))
    const nextY = clamp(clientY, 24, Math.max(24, this.viewportH - 24))
    this.dragVelX = nextX - this.grabTargetX
    this.dragVelY = nextY - this.grabTargetY
    this.grabTargetX = nextX
    this.grabTargetY = nextY
  }

  /** Suelta al pato: cae suavemente; reacciona si cae al estanque, al comedero o a un arbusto */
  endGrab() {
    if (this.state !== 'grabbed') return
    this.state = 'falling'
    this.stateTime = 0
    this.stateDuration = 0.26
    this.dropStartLift = Math.max(0.25, this.lift)
  }

  private pickPondTarget(): { x: number; y: number } {
    const { centerU, centerV, radiusU, radiusV } = POND_SWIM_BOUNDS
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = this.rng() * Math.PI * 2
      const r = Math.sqrt(this.rng()) * 0.88
      const cu = centerU + Math.cos(angle) * radiusU * r
      const cv = centerV + Math.sin(angle) * radiusV * r
      if (this.nav.isNavigable(cu, cv)) {
        const pt = this.pondUvToScreen(cu, cv)
        if (Math.hypot(pt.x - this.x, pt.y - this.y) > 48) {
          return pt
        }
      }
    }
    const safe = this.nav.clampToWater(centerU, centerV)
    return this.pondUvToScreen(safe.u, safe.v)
  }

  private isInsideObstacle(x: number, y: number, extraPad = 14): boolean {
    for (const obs of this.scene.obstacles) {
      if (Math.hypot(x - obs.x, y - obs.y) < obs.radius + extraPad) {
        return true
      }
    }
    return false
  }

  private pickScreenTarget(): { x: number; y: number } {
    const minX = VIEWPORT_MARGIN
    const maxX = Math.max(minX + 10, this.viewportW - VIEWPORT_MARGIN)
    const minY = VIEWPORT_MARGIN + 20
    const maxY = Math.max(minY + 10, this.viewportH - VIEWPORT_MARGIN - 20)

    for (let attempt = 0; attempt < 28; attempt++) {
      const cx = minX + this.rng() * (maxX - minX)
      const cy = minY + this.rng() * (maxY - minY)
      const dist = Math.hypot(cx - this.x, cy - this.y)
      if (dist > 170 && !this.checkInWater(cx, cy) && !this.isInsideObstacle(cx, cy, 18)) {
        return { x: cx, y: cy }
      }
    }
    return {
      x: minX + (maxX - minX) * 0.35,
      y: minY + (maxY - minY) * 0.62,
    }
  }

  private enterIdle(minDur = 2.0, maxExtra = 2.4) {
    this.route = []
    this.state = 'idle'
    this.resting = false
    this.sleeping = false
    this.stateTime = 0
    this.stateDuration = minDur + this.rng() * maxExtra
    this.targetPurpose = 'roam'
    this.targetCrumbId = null
  }

  private enterWalkTo(
    target: { x: number; y: number },
    mode: 'walk' | 'swim' = 'walk',
    purpose: RoutinePurpose = 'roam'
  ) {
    this.route = []
    this.targetX = target.x
    this.targetY = target.y
    this.targetPurpose = purpose
    this.targetCrumbId = null
    this.state = mode
    this.stateTime = 0
    this.stateDuration = 16.0
  }

  private enterEat() {
    this.route = []
    this.state = 'eat'
    this.stateTime = 0
    this.stateDuration = 2.6 + this.rng() * 1.1
    this.routine.noteMeal()
    this.eatPeckCooldown = 0.25
    this.targetPurpose = 'roam'
    this.targetCrumbId = null
    if (this.scene.feeder) {
      const dx = this.scene.feeder.x - this.x
      const dy = this.scene.feeder.y - this.y
      if (Math.hypot(dx, dy) > 4) {
        this.heading = Math.atan2(dx, dy)
      }
    }
  }

  private enterDive() {
    this.route = []
    this.state = 'dive'
    this.stateTime = 0
    this.stateDuration = 2.4
    this.diveRippleDone = false
    this.routine.noteDive()
    this.splash(this.x, this.y, 0.85)
  }

  /** Lo que la rutina puede consultar del mundo antes de decidir */
  private routineWorld(): RoutineWorld {
    return {
      inWater: this.inWater,
      hasPond: this.pondRect !== null && this.pondRect.width > 0,
      hasRiver: this.river !== null,
      hasFeeder: this.scene.feeder !== null,
      nest: this.scene.nest ?? null,
      inPond: () => this.checkInPond(this.x, this.y),
      riverPoint: () => this.river?.pickPoint(this.x, this.y, this.rng) ?? null,
      pondPoint: () => this.pickPondTarget(),
      screenPoint: () => this.pickScreenTarget(),
      feederStand: () => this.getFeederStandPoint(),
      family: this.scene.home
        ? {
            spot: () => this.pickHomeSpot(),
            canBathe: () => this.canBathe(),
            claimTurn: () => this.claimTurn(),
            sleepy: () => Boolean(this.bedtime?.()),
          }
        : null,
    }
  }

  private claimTurn(): boolean {
    if (!this.requestTurn) return true
    this.turn = this.requestTurn()
    return this.turn !== null
  }

  /** Deja libre su turno en la escena */
  releaseTurn() {
    this.turn?.()
    this.turn = null
  }

  private canBathe(): boolean {
    return Boolean(this.pondRect && this.pondRect.width > 0 && this.river?.course?.())
  }

  private pickHomeSpot(): { x: number; y: number } {
    const home = this.scene.home
    if (!home) return this.pickScreenTarget()
    for (let attempt = 0; attempt < 14; attempt++) {
      const x = home.x + (this.rng() - 0.5) * home.width
      const y = home.y + (this.rng() - 0.5) * home.height
      if (Math.hypot(x - this.x, y - this.y) > 40 && !this.isInsideObstacle(x, y)) return { x, y }
    }
    return { x: home.x, y: home.y }
  }

  /** Puntos de un recorrido de la salida al baño, ya metidos en pantalla y sin caer sobre un obstáculo */
  private routePoints(name: RouteName, resume: boolean): RoutePoint[] {
    const nest = this.scene.nest
    const course = this.river?.course?.()
    if (!course || !nest) return []
    let points: RoutePoint[]
    if (name === 'float') points = floatRoute(course)
    else if (name === 'ashore') points = [course.land, nest]
    else points = bankRoute(course, { x: this.viewportW * 0.5, y: this.viewportH * 0.45 })
    if (resume) points = fromNearest(points, { x: this.x, y: this.y })
    // La ida termina metiéndose en el estanque
    if (name === 'bank') points = [...points, this.pickPondTarget()]

    const margin = VIEWPORT_MARGIN * 0.6
    return points
      .map((p) => ({
        x: clamp(p.x, margin, this.viewportW - margin),
        y: clamp(p.y, margin, this.viewportH - margin),
      }))
      .filter((p, i, all) => i === all.length - 1 || !this.isInsideObstacle(p.x, p.y))
  }

  private follow(plan: DuckPlan) {
    if (plan.kind === 'dive') this.enterDive()
    else if (plan.kind === 'preen') {
      this.route = []
      this.state = 'preen'
      this.stateTime = 0
      this.stateDuration = 2.4 + this.rng() * 1.2
      this.preenSide = this.rng() < 0.5 ? -1 : 1
    }
    else if (plan.kind === 'go') this.enterWalkTo(plan.target, plan.mode, plan.purpose)
    else if (plan.kind === 'sleep') {
      const nest = this.scene.nest
      if (nest && Math.hypot(nest.x - this.x, nest.y - this.y) > 24) this.enterWalkTo(nest, 'walk', 'nest')
      else this.fallAsleep()
    }
    else if (plan.kind === 'call') {
      // Cuac sin sonido: una web no debería ponerse a graznar sola
      this.route = []
      this.state = 'quack'
      this.stateTime = 0
      this.stateDuration = 1.1
    } else if (plan.kind === 'route') {
      const [first, ...rest] = this.routePoints(plan.route, plan.resume)
      if (!first) {
        this.routine.endOuting()
        this.enterIdle(1.5, 1.5)
        return
      }
      this.enterWalkTo(first, plan.route === 'float' ? 'swim' : 'walk', plan.purpose)
      this.route = rest
    } else {
      this.enterIdle(plan.min, plan.extra)
      this.resting = plan.rest ?? false
    }
  }

  /** Comprueba si el pato roza algún arbusto y dispara el efecto de hojas respetando cooldown */
  private checkBushBrush(forceTrigger = false): SceneCircle | null {
    for (const bush of this.scene.bushes) {
      const dist = Math.hypot(this.x - bush.x, this.y - bush.y)
      if (dist <= bush.radius + 20) {
        const last = this.bushCooldowns.get(bush.id) ?? -10
        if (forceTrigger || this.totalTime - last >= BUSH_RUSTLE_COOLDOWN) {
          this.bushCooldowns.set(bush.id, this.totalTime)
          this.onBushRustle?.(bush.id, bush.x, bush.y)
          return bush
        }
      }
    }
    return null
  }

  /** Aplica repulsión tangencial suave para rodear rocas y troncos sin atravesarlos */
  private applyObstacleAvoidance(desiredX: number, desiredY: number): { dx: number; dy: number } {
    let vx = desiredX
    let vy = desiredY
    const len = Math.hypot(vx, vy)
    if (len < 1e-4) return { dx: vx, dy: vy }
    vx /= len
    vy /= len

    for (const obs of this.scene.obstacles) {
      const ox = this.x - obs.x
      const oy = this.y - obs.y
      const dist = Math.hypot(ox, oy)
      const avoidRadius = obs.radius + 24
      if (dist < avoidRadius && dist > 1) {
        const strength = (avoidRadius - dist) / avoidRadius
        // Empuje radial hacia fuera + pequeño desvío tangencial para no atascarse de frente
        const nx = ox / dist
        const ny = oy / dist
        const cross = vx * ny - vy * nx
        const sign = cross >= 0 ? 1 : -1
        vx += (nx * 1.2 + -ny * sign * 0.9) * strength
        vy += (ny * 1.2 + nx * sign * 0.9) * strength
      }
    }
    return { dx: vx, dy: vy }
  }

  update(rawDt: number): DuckPose {
    const dt = Math.min(Math.max(rawDt, 0), 0.08)
    this.totalTime += dt
    this.stateTime += dt
    this.wakeCooldown = Math.max(0, this.wakeCooldown - dt)
    this.landBounceTime = Math.max(0, this.landBounceTime - dt)
    this.wetStepCooldown = Math.max(0, this.wetStepCooldown - dt)

    const airborne = this.state === 'grabbed' || this.state === 'falling'
    const prevInWater = this.inWater
    this.inWater = airborne ? false : this.checkInWater(this.x, this.y)

    // Detecta entrada o salida del estanque
    if (!airborne && this.inWater !== prevInWater) {
      this.splash(this.x, this.y, 0.95)
      if (this.inWater) {
        this.routine.enterWater()
        this.wetStepsRemaining = 0
      } else {
        // Sale del estanque con las patitas mojadas: dejará 7 huellas tenues en el suelo
        this.wetStepsRemaining = 7
        this.wetStepCooldown = 0.12
      }
    }

    if (!airborne) this.routine.tick(dt, this.inWater)
    if (this.turn && this.routine.stage === 'home') this.releaseTurn()

    const targetWaterBlend = this.inWater && !airborne ? 1 : 0
    this.waterBlend += (targetWaterBlend - this.waterBlend) * Math.min(1, dt * 7.0)

    let bobY = this.inWater
      ? Math.sin(this.totalTime * 2.4) * 0.045
      : Math.sin(this.totalTime * 2.0) * 0.014
    let bodyPitch = this.inWater ? Math.sin(this.totalTime * 2.4 + 0.6) * 0.04 : 0
    let bodyRoll = this.inWater ? Math.sin(this.totalTime * 1.9) * 0.035 : 0
    let beakOpen = 0
    let wingFlap = 0
    let tailWag = Math.sin(this.totalTime * 2.2) * 0.12
    let shadowScale = 1.0
    let footStepL = 0
    let footStepR = 0
    let desiredHeadYaw = Math.sin(this.totalTime * 0.9) * 0.28
    let desiredHeadPitch = 0

    if (this.landBounceTime > 0 && !this.inWater) {
      const p = 1 - this.landBounceTime / 0.42
      bobY += Math.sin(p * Math.PI) * 0.08
      wingFlap = Math.sin(p * Math.PI * 3.0) * (1 - p) * 0.65
    }

    if (this.pointerScreen && (this.state === 'idle' || this.state === 'quack')) {
      const dx = this.pointerScreen.x - this.x
      const dz = this.pointerScreen.y - this.y
      if (Math.hypot(dx, dz) > 22) {
        const angleToPointer = Math.atan2(dx, dz)
        const rel = wrapAngle(angleToPointer - this.heading)
        desiredHeadYaw = clamp(rel, -0.88, 0.88)
      }
    }

    if (this.state === 'grabbed') {
      this.lift += (1 - this.lift) * Math.min(1, dt * 14.0)
      const follow = Math.min(1, dt * 28.0)
      this.x += (this.grabTargetX - this.x) * follow
      this.y += (this.grabTargetY - this.y) * follow

      wingFlap = 0.35 + Math.abs(Math.sin(this.stateTime * 22.0)) * 0.65
      footStepL = Math.sin(this.stateTime * 28.0)
      footStepR = -Math.sin(this.stateTime * 28.0)
      tailWag = Math.sin(this.stateTime * 18.0) * 0.65
      beakOpen = this.stateTime < 0.45 ? Math.max(0, Math.sin(this.stateTime * 16.0)) * 0.85 : 0
      bodyRoll = clamp(-this.dragVelX * 0.022, -0.42, 0.42)
      bodyPitch = clamp(this.dragVelY * 0.016, -0.28, 0.32) - 0.14
      if (Math.hypot(this.dragVelX, this.dragVelY) > 1.5) {
        const moveAngle = Math.atan2(this.dragVelX, this.dragVelY)
        this.heading = approachAngle(this.heading, moveAngle, 3.0 * dt)
      }
      this.dragVelX *= Math.max(0, 1 - dt * 12)
      this.dragVelY *= Math.max(0, 1 - dt * 12)
      desiredHeadYaw = Math.sin(this.stateTime * 8.0) * 0.32
      desiredHeadPitch = -0.18
    } else if (this.state === 'falling') {
      const k = Math.min(1, this.stateTime / this.stateDuration)
      this.lift = this.dropStartLift * (1 - k * k)
      wingFlap = (1 - k) * 0.6
      footStepL = (1 - k) * 0.4
      footStepR = -(1 - k) * 0.4

      if (k >= 1) {
        this.lift = 0
        const landedInWater = this.checkInWater(this.x, this.y)
        this.inWater = landedInWater
        if (landedInWater) {
          this.waterBlend = 1
          this.routine.enterWater()
          this.splash(this.x, this.y, 1.4)
          this.enterIdle(1.8, 1.6)
        } else {
          this.waterBlend = 0
          // ¿Aterrizó justo sobre un arbusto? Lo agita y suelta hojas + «cuac» divertido
          const rustled = this.checkBushBrush(true)
          if (rustled) {
            this.landBounceTime = 0.42
            this.triggerQuack()
          } else if (
            this.scene.feeder &&
            Math.hypot(this.x - this.scene.feeder.x, this.y - this.scene.feeder.y) <=
              this.scene.feeder.radius + 26
          ) {
            // ¿Aterrizó sobre o junto al comedero? Se pone a comer feliz
            this.landBounceTime = 0.25
            this.enterEat()
          } else {
            this.landBounceTime = 0.42
            this.enterIdle(1.4, 1.8)
          }
        }
      }
    } else if (this.state === 'eat') {
      // Picoteo rítmico de semillas en el comedero
      const peckCycle = Math.sin(this.stateTime * 10.5)
      const dipping = Math.max(0, peckCycle)
      bodyPitch = 0.24 + dipping * 0.28
      desiredHeadPitch = 0.35 + dipping * 0.45
      desiredHeadYaw = Math.sin(this.stateTime * 4.2) * 0.22
      beakOpen = Math.max(0, Math.sin(this.stateTime * 21.0)) * 0.55
      tailWag = Math.sin(this.stateTime * 11.0) * 0.42
      bobY = -dipping * 0.04

      this.eatPeckCooldown -= dt
      if (this.eatPeckCooldown <= 0 && dipping > 0.72) {
        this.eatPeckCooldown = 0.48
        const fx = this.scene.feeder ? this.scene.feeder.x : this.x + Math.sin(this.heading) * 18
        const fy = this.scene.feeder ? this.scene.feeder.y : this.y + Math.cos(this.heading) * 18
        this.onEatPeck?.(fx, fy)
      }

      if (this.stateTime >= this.stateDuration) {
        if (this.homed && !this.routine.withBrood) this.onAffection?.(this.x, this.y - 30)
        this.follow(this.routine.afterMeal(this.routineWorld()))
      }
    } else if (this.state === 'preen') {
      // Se rebusca entre las plumas y acaba ahuecándoselas
      desiredHeadYaw = 0
      desiredHeadPitch = 0.2 + Math.sin(this.stateTime * 9) * 0.16
      beakOpen = Math.max(0, Math.sin(this.stateTime * 18)) * 0.2
      if (this.stateTime > this.stateDuration * 0.75) {
        wingFlap = Math.abs(Math.sin(this.stateTime * 22)) * 0.6
        tailWag = Math.sin(this.stateTime * 26) * 0.7
      }
      if (this.crumbs.length > 0) this.chaseNearestCrumb()
      else if (this.stateTime >= this.stateDuration) this.enterIdle(1.5, 2)
    } else if (this.state === 'guard') {
      this.lift = Math.max(0, this.lift - dt * 6)
      if (this.careOrder?.kind === 'guard') {
        const toward = Math.atan2(this.careOrder.toward.x - this.x, this.careOrder.toward.y - this.y)
        this.heading = approachAngle(this.heading, toward, TURN_RATE * 1.4 * dt)
        desiredHeadYaw = 0
        desiredHeadPitch = -0.15
        beakOpen = Math.max(0, Math.sin(this.stateTime * 9)) * 0.6
        tailWag = Math.sin(this.stateTime * 14) * 0.5
      } else {
        // Cobijándolas, sin perder de vista el cielo
        desiredHeadPitch = -0.4
        desiredHeadYaw = Math.sin(this.stateTime * 2.2) * 0.5
      }
    } else if (this.state === 'idle') {
      this.lift = Math.max(0, this.lift - dt * 6)
      if (this.resting) {
        // Dormida, la cabeza la recoge la propia pose de dormir
        desiredHeadYaw = this.sleeping ? 0 : 0.85
        desiredHeadPitch = this.sleeping ? 0 : 0.3
        bobY = Math.sin(this.totalTime * 1.4) * 0.012
      }
      if (!this.sleeping && this.stateTime > 0.9 && this.stateTime < 1.45) {
        tailWag = Math.sin((this.stateTime - 0.9) * 32.0) * 0.75
      }

      if (this.crumbs.length > 0 && this.stateTime > 0.25) {
        this.chaseNearestCrumb()
      } else if (this.stateTime >= this.stateDuration) {
        this.follow(this.routine.whenIdle(this.routineWorld()))
      }
    } else if (this.state === 'walk' || this.state === 'swim' || this.state === 'curious') {
      this.lift = Math.max(0, this.lift - dt * 6)
      const dx = this.targetX - this.x
      const dy = this.targetY - this.y
      const dist = Math.hypot(dx, dy)

      const passing = this.route.length > 0
      if (dist < (passing ? WAYPOINT_REACH : 16) || this.stateTime >= this.stateDuration) {
        const next = this.route.shift()
        if (next) {
          this.targetX = next.x
          this.targetY = next.y
          this.stateTime = 0
        } else if (this.targetPurpose === 'crumb' && this.targetCrumbId !== null) {
          const eatenId = this.targetCrumbId
          this.crumbs = this.crumbs.filter((c) => c.id !== eatenId)
          this.onCrumbEaten?.(eatenId)
          this.onEatPeck?.(this.x, this.y)
          this.triggerQuack()
        } else if (this.targetPurpose === 'feeder' && this.scene.feeder) {
          this.enterEat()
        } else {
          this.follow(this.routine.afterArrival(this.targetPurpose, this.inWater))
        }
      } else {
        const steered = this.inWater ? { dx, dy } : this.applyObstacleAvoidance(dx, dy)
        const desiredHeading = Math.atan2(steered.dx, steered.dy)
        this.heading = approachAngle(this.heading, desiredHeading, TURN_RATE * dt)

        const align = Math.max(0.3, Math.cos(wrapAngle(desiredHeading - this.heading)))
        const baseSpeed =
          this.state === 'curious'
            ? this.inWater
              ? SWIM_CURIOUS_SPEED
              : WALK_CURIOUS_SPEED
            : PACE[this.targetPurpose] ?? (this.inWater ? SWIM_SPEED : WALK_SPEED)

        const step = Math.min(dist, baseSpeed * align * dt)
        this.x = clamp(
          this.x + Math.sin(this.heading) * step,
          VIEWPORT_MARGIN * 0.5,
          this.viewportW - VIEWPORT_MARGIN * 0.5
        )
        this.y = clamp(
          this.y + Math.cos(this.heading) * step,
          VIEWPORT_MARGIN * 0.5,
          this.viewportH - VIEWPORT_MARGIN * 0.5
        )

        desiredHeadYaw = clamp(wrapAngle(desiredHeading - this.heading), -0.45, 0.45)

        if (this.inWater) {
          bodyRoll = Math.sin(this.totalTime * 7.2) * 0.09
          bodyPitch = -0.05 + Math.sin(this.totalTime * 3.6) * 0.04
          tailWag = Math.sin(this.totalTime * 8.0) * 0.25

          if (this.wakeCooldown <= 0) {
            const tailX = this.x - Math.sin(this.heading) * 16
            const tailY = this.y - Math.cos(this.heading) * 16
            this.splash(tailX, tailY, this.state === 'curious' ? 0.68 : 0.48)
            this.wakeCooldown = this.state === 'curious' ? 0.34 : 0.48
          }
        } else {
          this.stridePhase += dt * (this.state === 'curious' ? 14.5 : 10.5)
          const s = Math.sin(this.stridePhase)
          footStepL = s
          footStepR = -s
          bodyRoll = s * 0.14
          bobY = Math.abs(s) * 0.065
          bodyPitch = 0.04 + Math.abs(s) * 0.03
          tailWag = s * 0.35

          // Si roza un arbusto mientras camina, suelta hojitas
          this.checkBushBrush(false)

          // Huellas húmedas en el suelo justo después de salir del estanque
          if (this.wetStepsRemaining > 0 && this.wetStepCooldown <= 0) {
            const side: 'L' | 'R' = this.lastFootSide === 'L' ? 'R' : 'L'
            this.lastFootSide = side
            const perp = this.heading + (side === 'L' ? Math.PI / 2 : -Math.PI / 2)
            const fx = this.x + Math.sin(perp) * 7
            const fy = this.y + Math.cos(perp) * 7
            this.onFootprint?.(fx, fy, this.heading, side)
            this.wetStepsRemaining -= 1
            this.wetStepCooldown = 0.28
          }
        }
      }
    } else if (this.state === 'quack') {
      const p = this.stateTime / this.stateDuration
      beakOpen = Math.max(0, Math.sin(p * Math.PI * 4.0)) * (p < 0.75 ? 1 : 0)
      wingFlap = Math.sin(p * Math.PI * 5.0) * (1 - p * 0.4) * 0.9
      tailWag = Math.sin(p * Math.PI * 8.0) * 0.95
      bobY += Math.sin(p * Math.PI) * 0.12
      desiredHeadPitch = -0.22 * Math.sin(p * Math.PI)
      if (this.stateTime >= this.stateDuration) {
        this.enterIdle(1.8, 2.0)
      }
    } else if (this.state === 'dive') {
      const t = this.stateTime
      const dur = this.stateDuration
      if (!this.inWater) {
        this.enterIdle(1.2, 1.4)
      } else if (t < 0.42) {
        const k = t / 0.42
        const ease = k * k * (3 - 2 * k)
        bodyPitch = ease * 1.42
        bobY = -ease * 0.56
        tailWag = Math.sin(t * 22) * 0.4
        shadowScale = 1.0 - ease * 0.22
      } else if (t < dur - 0.52) {
        bodyPitch = 1.42 + Math.sin((t - 0.42) * 10.0) * 0.08
        bobY = -0.56 + Math.sin((t - 0.42) * 6.0) * 0.035
        tailWag = Math.sin((t - 0.42) * 24.0) * 0.9
        shadowScale = 0.78
        if (!this.diveRippleDone && t > 1.05) {
          this.diveRippleDone = true
          this.splash(this.x, this.y, 0.72)
        }
      } else {
        const k = Math.min(1, (t - (dur - 0.52)) / 0.52)
        const ease = 1 - Math.pow(1 - k, 3)
        bodyPitch = (1 - ease) * 1.42
        bobY = -(1 - ease) * 0.56 + Math.sin(k * Math.PI) * 0.08
        wingFlap = Math.sin(k * Math.PI * 3.0) * 0.75
        shadowScale = 0.78 + ease * 0.22
      }

      if (t >= dur) {
        this.splash(this.x, this.y, 0.9)
        this.enterIdle(1.6, 1.8)
      }
    }

    // Quieto en el río, la corriente se lo lleva sin sacarlo del cauce
    if (this.inWater && (this.state === 'idle' || this.state === 'quack' || this.state === 'dive')) {
      const stream = this.checkInPond(this.x, this.y) ? null : this.river?.sample(this.x, this.y)
      if (stream) {
        const drift = RIVER_DRIFT_SPEED * dt
        const recentre = Math.min(1, dt * 0.7)
        this.x = clamp(
          this.x + stream.flowX * drift + (stream.x - this.x) * recentre,
          VIEWPORT_MARGIN * 0.5,
          this.viewportW - VIEWPORT_MARGIN * 0.5
        )
        this.y = clamp(
          this.y + stream.flowY * drift + (stream.y - this.y) * recentre,
          VIEWPORT_MARGIN * 0.5,
          this.viewportH - VIEWPORT_MARGIN * 0.5
        )
        this.heading = approachAngle(this.heading, Math.atan2(stream.flowX, stream.flowY), dt * 0.9)
      }
    }

    const sheltering = this.state === 'guard' && this.careOrder?.kind === 'shelter'
    const sitting = this.state === 'idle' && this.resting && !this.inWater ? 1 : sheltering ? 0.6 : 0
    const preening = this.state === 'preen' && this.stateTime < this.stateDuration * 0.75 ? this.preenSide : 0
    this.sit += (sitting - this.sit) * Math.min(1, dt * 5)
    this.wingSpread += ((this.state === 'guard' ? 1 : 0) - this.wingSpread) * Math.min(1, dt * 9)
    this.preen += (preening - this.preen) * Math.min(1, dt * 6)
    const asleep = this.state === 'idle' && this.sleeping ? 1 : 0
    this.sleepDepth += (asleep - this.sleepDepth) * Math.min(1, dt * 2.5)

    this.headYaw += (desiredHeadYaw - this.headYaw) * Math.min(1, dt * 6.5)
    this.headPitch += (desiredHeadPitch - this.headPitch) * Math.min(1, dt * 8.0)

    return {
      x: this.x,
      y: this.y,
      heading: this.heading,
      headYaw: this.headYaw,
      headPitch: this.headPitch,
      bodyPitch,
      bodyRoll,
      bobY,
      lift: this.lift,
      waterBlend: this.waterBlend,
      inWater: this.inWater,
      beakOpen,
      wingFlap,
      tailWag,
      footStepL,
      footStepR,
      shadowScale,
      sit: this.sit,
      wingSpread: this.wingSpread,
      preen: this.preen,
      sleep: this.sleepDepth,
      state: this.state,
    }
  }
}
