// Máquina de estados y navegación libre del pato 3D blanco por toda la pantalla.
// Camina libremente por la página, vuelve al estanque para refrescarse y zambullirse,
// reacciona al cursor, responde a clics («cuac») y se deja agarrar y soltar en cualquier sitio.
// Módulo puro sin Three.js ni DOM: 100 % testeable y reutilizable con cualquier modelo .glb.

import { POND_SWIM_BOUNDS } from './pond-shader'

export type DuckState = 'idle' | 'walk' | 'swim' | 'curious' | 'quack' | 'dive' | 'grabbed' | 'falling'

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
  /** Inclinación frontal del cuerpo (positivo = se zambulle de cabeza) */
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
  state: DuckState
}

export interface DuckControllerOptions {
  nav: WaterNavGrid
  viewport?: { width: number; height: number }
  pondRect?: PondRect | null
  onRipple?: (u: number, v: number, strength: number) => void
  onQuack?: () => void
  random?: () => number
}

const VIEWPORT_MARGIN = 54
const WALK_SPEED = 94 // px/s paseando por la pantalla
const WALK_CURIOUS_SPEED = 148 // px/s yendo curioso
const SWIM_SPEED = 66 // px/s nadando en el estanque
const SWIM_CURIOUS_SPEED = 104 // px/s nadando curioso
const TURN_RATE = 4.8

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
  private readonly rng: () => number

  private viewportW: number
  private viewportH: number
  private pondRect: PondRect | null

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

  private targetX: number
  private targetY: number

  private inWater = false
  private waterBlend = 0
  private wakeCooldown = 0
  private diveRippleDone = false

  // Ritmo autónomo: al abrir la página ya está refrescado y sale pronto a pasear por la pantalla
  private dryTrips = 0
  private dryTime = 0
  private wetTime = 6.5
  private refreshedInPond = true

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
    this.rng = options.random ?? Math.random
    this.viewportW = options.viewport?.width ?? 1440
    this.viewportH = options.viewport?.height ?? 900
    this.pondRect = options.pondRect ?? null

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
    const uv = this.screenToPondUv(x, y)
    if (!uv) return false
    if (uv.u < 0 || uv.u > 1 || uv.v < 0 || uv.v > 1) return false
    return this.nav.isNavigable(uv.u, uv.v)
  }

  setNavGrid(nav: WaterNavGrid) {
    this.nav = nav
    this.inWater = this.checkInWater(this.x, this.y)
  }

  setEnvironment(viewportW: number, viewportH: number, pondRect: PondRect | null) {
    if (viewportW > 0) this.viewportW = viewportW
    if (viewportH > 0) this.viewportH = viewportH
    this.pondRect = pondRect

    // Al conocer por primera vez el rect real del estanque, situamos el pato dentro del agua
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

    // Si la ventana se reduce, mantenemos el pato siempre dentro del área visible
    const marginX = Math.min(VIEWPORT_MARGIN, this.viewportW * 0.25)
    const marginY = Math.min(VIEWPORT_MARGIN, this.viewportH * 0.25)
    this.x = clamp(this.x, marginX, Math.max(marginX, this.viewportW - marginX))
    this.y = clamp(this.y, marginY, Math.max(marginY, this.viewportH - marginY))
  }

  setPointer(x: number | null, y: number | null) {
    this.pointerScreen = x === null || y === null ? null : { x, y }
  }

  /** Clic en el agua del estanque: el pato camina o nada curioso hacia la onda */
  handlePondClick(clientX: number, clientY: number): boolean {
    if (this.state === 'grabbed' || this.state === 'falling') return false
    const uv = this.screenToPondUv(clientX, clientY)
    if (!uv) return false
    const clampedUv = this.nav.clampToWater(uv.u, uv.v)
    const target = this.pondUvToScreen(clampedUv.u, clampedUv.v)
    if (Math.hypot(target.x - this.x, target.y - this.y) < 18) return false

    this.targetX = target.x
    this.targetY = target.y
    this.state = 'curious'
    this.stateTime = 0
    this.stateDuration = 12.0
    this.diveRippleDone = false
    return true
  }

  /** Clic rápido sobre el pato: «cuac», aleteo y salpicadura si está en el agua */
  triggerQuack() {
    if (this.state === 'grabbed' || this.state === 'falling') return
    this.state = 'quack'
    this.stateTime = 0
    this.stateDuration = 0.85
    const uv = this.screenToPondUv(this.x, this.y)
    if (this.inWater && uv) {
      this.onRipple?.(uv.u, uv.v, 1.05)
    }
    this.onQuack?.()
  }

  /** El usuario agarra al pato para moverlo de sitio por la pantalla */
  startGrab(clientX: number, clientY: number) {
    const uv = this.screenToPondUv(this.x, this.y)
    if (this.inWater && uv) {
      this.onRipple?.(uv.u, uv.v, 1.0)
    }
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

  /** Suelta al pato: cae suavemente; si cae al estanque chapotea y se refresca */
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

  private pickScreenTarget(): { x: number; y: number } {
    const minX = VIEWPORT_MARGIN
    const maxX = Math.max(minX + 10, this.viewportW - VIEWPORT_MARGIN)
    const minY = VIEWPORT_MARGIN + 20
    const maxY = Math.max(minY + 10, this.viewportH - VIEWPORT_MARGIN - 20)

    for (let attempt = 0; attempt < 24; attempt++) {
      const cx = minX + this.rng() * (maxX - minX)
      const cy = minY + this.rng() * (maxY - minY)
      const dist = Math.hypot(cx - this.x, cy - this.y)
      if (dist > 170 && !this.checkInWater(cx, cy)) {
        return { x: cx, y: cy }
      }
    }
    return {
      x: minX + (maxX - minX) * 0.35,
      y: minY + (maxY - minY) * 0.62,
    }
  }

  private enterIdle(minDur = 2.0, maxExtra = 2.6) {
    this.state = 'idle'
    this.stateTime = 0
    this.stateDuration = minDur + this.rng() * maxExtra
  }

  private enterWalkTo(target: { x: number; y: number }, mode: 'walk' | 'swim' = 'walk') {
    this.targetX = target.x
    this.targetY = target.y
    this.state = mode
    this.stateTime = 0
    this.stateDuration = 16.0
  }

  private enterDive() {
    this.state = 'dive'
    this.stateTime = 0
    this.stateDuration = 2.4
    this.diveRippleDone = false
    this.refreshedInPond = true
    const uv = this.screenToPondUv(this.x, this.y)
    if (uv) this.onRipple?.(uv.u, uv.v, 0.85)
  }

  update(rawDt: number): DuckPose {
    const dt = Math.min(Math.max(rawDt, 0), 0.08)
    this.totalTime += dt
    this.stateTime += dt
    this.wakeCooldown = Math.max(0, this.wakeCooldown - dt)
    this.landBounceTime = Math.max(0, this.landBounceTime - dt)

    const airborne = this.state === 'grabbed' || this.state === 'falling'
    const prevInWater = this.inWater
    this.inWater = airborne ? false : this.checkInWater(this.x, this.y)

    // Detecta entrada o salida del estanque para generar salpicadura en la orilla
    if (!airborne && this.inWater !== prevInWater) {
      const uv = this.screenToPondUv(this.x, this.y)
      if (uv) {
        this.onRipple?.(clamp(uv.u, 0, 1), clamp(uv.v, 0, 1), 0.95)
      }
      if (this.inWater) {
        this.wetTime = 0
        this.dryTime = 0
        this.dryTrips = 0
        this.refreshedInPond = false
      }
    }

    if (!airborne) {
      if (this.inWater) {
        this.wetTime += dt
      } else {
        this.dryTime += dt
      }
    }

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

    // Pequeño rebote y sacudida al aterrizar en tierra tras soltarlo
    if (this.landBounceTime > 0 && !this.inWater) {
      const p = 1 - this.landBounceTime / 0.42
      bobY += Math.sin(p * Math.PI) * 0.08
      wingFlap = Math.sin(p * Math.PI * 3.0) * (1 - p) * 0.65
    }

    // Mira hacia el cursor en toda la pantalla cuando está en reposo o haciendo «cuac»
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

      // Aleteo nervioso + pataleo simpático + balanceo siguiendo el impulso del arrastre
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
          this.wetTime = 0
          this.dryTime = 0
          this.dryTrips = 0
          this.refreshedInPond = false
          const uv = this.screenToPondUv(this.x, this.y)
          if (uv) this.onRipple?.(uv.u, uv.v, 1.4)
          this.enterIdle(1.8, 1.6)
        } else {
          this.waterBlend = 0
          this.landBounceTime = 0.42
          this.enterIdle(1.4, 1.8)
        }
      }
    } else if (this.state === 'idle') {
      this.lift = Math.max(0, this.lift - dt * 6)
      if (this.stateTime > 0.9 && this.stateTime < 1.45) {
        tailWag = Math.sin((this.stateTime - 0.9) * 32.0) * 0.75
      }

      if (this.stateTime >= this.stateDuration) {
        if (this.inWater) {
          // En el estanque: se refresca buceando y nadando un poco antes de volver a pasear fuera
          if (!this.refreshedInPond && this.wetTime >= 1.2) {
            this.enterDive()
          } else if (this.wetTime < 6.0 && this.rng() < 0.45) {
            this.enterWalkTo(this.pickPondTarget(), 'swim')
          } else {
            this.dryTrips = 0
            this.dryTime = 0
            this.enterWalkTo(this.pickScreenTarget(), 'walk')
          }
        } else {
          // En tierra: pasea por toda la pantalla; tras 3 paseos o ~20 s vuelve al estanque a refrescarse
          const wantsCoolOff =
            this.pondRect !== null &&
            this.pondRect.width > 0 &&
            (this.dryTrips >= 3 || this.dryTime >= 20)
          if (wantsCoolOff) {
            this.enterWalkTo(this.pickPondTarget(), 'walk')
          } else {
            this.dryTrips += 1
            this.enterWalkTo(this.pickScreenTarget(), 'walk')
          }
        }
      }
    } else if (this.state === 'walk' || this.state === 'swim' || this.state === 'curious') {
      this.lift = Math.max(0, this.lift - dt * 6)
      const dx = this.targetX - this.x
      const dy = this.targetY - this.y
      const dist = Math.hypot(dx, dy)

      if (dist < 14 || this.stateTime >= this.stateDuration) {
        this.enterIdle(this.inWater ? 1.8 : 2.1, 2.2)
      } else {
        const desiredHeading = Math.atan2(dx, dy)
        this.heading = approachAngle(this.heading, desiredHeading, TURN_RATE * dt)

        const align = Math.max(0.28, Math.cos(wrapAngle(desiredHeading - this.heading)))
        const baseSpeed = this.inWater
          ? this.state === 'curious'
            ? SWIM_CURIOUS_SPEED
            : SWIM_SPEED
          : this.state === 'curious'
            ? WALK_CURIOUS_SPEED
            : WALK_SPEED

        const step = Math.min(dist, baseSpeed * align * dt)
        this.x = clamp(this.x + Math.sin(this.heading) * step, VIEWPORT_MARGIN * 0.5, this.viewportW - VIEWPORT_MARGIN * 0.5)
        this.y = clamp(this.y + Math.cos(this.heading) * step, VIEWPORT_MARGIN * 0.5, this.viewportH - VIEWPORT_MARGIN * 0.5)

        desiredHeadYaw = clamp(wrapAngle(desiredHeading - this.heading), -0.45, 0.45)

        if (this.inWater) {
          // Nado fluido + estela real en el shader de agua detrás de la cola
          bodyRoll = Math.sin(this.totalTime * 7.2) * 0.09
          bodyPitch = -0.05 + Math.sin(this.totalTime * 3.6) * 0.04
          tailWag = Math.sin(this.totalTime * 8.0) * 0.25

          if (this.wakeCooldown <= 0 && this.pondRect && this.pondRect.width > 0) {
            const tailX = this.x - Math.sin(this.heading) * 16
            const tailY = this.y - Math.cos(this.heading) * 16
            const uv = this.screenToPondUv(tailX, tailY)
            if (uv && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) {
              this.onRipple?.(uv.u, uv.v, this.state === 'curious' ? 0.68 : 0.48)
              this.wakeCooldown = this.state === 'curious' ? 0.34 : 0.48
            }
          }
        } else {
          // Caminar tipo «waddle» con patitas alternas y balanceo característico
          this.stridePhase += dt * (this.state === 'curious' ? 14.5 : 10.5)
          const s = Math.sin(this.stridePhase)
          footStepL = s
          footStepR = -s
          bodyRoll = s * 0.14
          bobY = Math.abs(s) * 0.065
          bodyPitch = 0.04 + Math.abs(s) * 0.03
          tailWag = s * 0.35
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
          const uv = this.screenToPondUv(this.x, this.y)
          if (uv) this.onRipple?.(uv.u, uv.v, 0.72)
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
        const uv = this.screenToPondUv(this.x, this.y)
        if (uv) this.onRipple?.(uv.u, uv.v, 0.9)
        this.enterIdle(1.6, 1.8)
      }
    }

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
      state: this.state,
    }
  }
}
