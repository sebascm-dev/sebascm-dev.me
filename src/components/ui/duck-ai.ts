// Máquina de estados y navegación autónoma del pato 3D en coordenadas UV del estanque (0..1).
// Módulo puro sin Three.js ni DOM: 100 % testeable y reutilizable con cualquier modelo .glb.

import { POND_SWIM_BOUNDS } from './pond-shader'

export type DuckState = 'idle' | 'swim' | 'curious' | 'quack' | 'dive'

export interface WaterNavGrid {
  /** Devuelve true si (u, v) cae dentro de la zona navegable profunda del estanque */
  isNavigable: (u: number, v: number) => boolean
  /** Ajusta cualquier (u, v) hacia el punto navegable más cercano (ej. tras un clic cerca de una piedra) */
  clampToWater: (u: number, v: number) => { u: number; v: number }
}

export interface DuckPose {
  u: number
  v: number
  /** Orientación del cuerpo en radianes (0 = mirando hacia +Z / abajo, PI/2 = derecha) */
  heading: number
  /** Giro adicional de la cabeza respecto al cuerpo (radianes) */
  headYaw: number
  /** Inclinación de la cabeza arriba/abajo (radianes) */
  headPitch: number
  /** Inclinación frontal del cuerpo (positivo = se zambulle de cabeza) */
  bodyPitch: number
  /** Balanceo lateral al nadar */
  bodyRoll: number
  /** Altura sobre el plano del agua y=0 (negativa al zambullirse bajo el plano de recorte) */
  bobY: number
  /** Apertura del pico inferior (0..1) */
  beakOpen: number
  /** Aleteo (0..1) */
  wingFlap: number
  /** Sacudida de la cola (-1..1) */
  tailWag: number
  /** Escala de la sombra sobre el agua */
  shadowScale: number
  state: DuckState
}

export interface DuckControllerOptions {
  nav: WaterNavGrid
  onRipple?: (u: number, v: number, strength: number) => void
  onQuack?: () => void
  random?: () => number
}

const ASPECT = 1.25
const SWIM_SPEED = 0.088 // unidades UV / segundo
const CURIOUS_SPEED = 0.135
const TURN_RATE = 4.2
const DUCK_HIT_RADIUS_U = 0.072
const DUCK_HIT_RADIUS_V = 0.085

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
    // Avanza paso a paso hacia el centro seguro del estanque hasta pisar agua profunda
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

export class DuckController {
  private nav: WaterNavGrid
  private readonly onRipple?: (u: number, v: number, strength: number) => void
  private readonly onQuack?: () => void
  private readonly rng: () => number

  private u: number = POND_SWIM_BOUNDS.centerU + 0.04
  private v: number = POND_SWIM_BOUNDS.centerV + 0.02
  private heading = 0.65
  private headYaw = 0
  private headPitch = 0

  private state: DuckState = 'idle'
  private stateTime = 0
  private stateDuration = 2.6
  private totalTime = 0
  private idleCount = 0

  private targetU = this.u
  private targetV = this.v
  private wakeCooldown = 0
  private diveRippleDone = false

  private pointerUv: { u: number; v: number } | null = null

  constructor(options: DuckControllerOptions) {
    this.nav = options.nav
    this.onRipple = options.onRipple
    this.onQuack = options.onQuack
    this.rng = options.random ?? Math.random
  }

  setNavGrid(nav: WaterNavGrid) {
    this.nav = nav
    if (!this.nav.isNavigable(this.u, this.v)) {
      const safe = this.nav.clampToWater(this.u, this.v)
      this.u = safe.u
      this.v = safe.v
    }
  }

  setPointer(u: number | null, v: number | null) {
    if (u === null || v === null) {
      this.pointerUv = null
    } else {
      this.pointerUv = { u, v }
    }
  }

  /** True si un clic en (u, v) cae sobre el pato (compensando ligeramente su altura 3D) */
  isHit(u: number, v: number): boolean {
    const du = (u - this.u) / DUCK_HIT_RADIUS_U
    const dv = (v - (this.v - 0.025)) / DUCK_HIT_RADIUS_V
    return du * du + dv * dv <= 1.0
  }

  /** Reacciona a un clic en el estanque: si acierta al pato hace «cuac», si no nada a curiosear */
  handleClick(u: number, v: number): 'quack' | 'curious' | 'ignored' {
    if (this.isHit(u, v)) {
      this.triggerQuack()
      return 'quack'
    }
    const target = this.nav.clampToWater(u, v)
    const dist = Math.hypot((target.u - this.u) * ASPECT, target.v - this.v)
    if (dist < 0.025) return 'ignored'
    this.targetU = target.u
    this.targetV = target.v
    this.state = 'curious'
    this.stateTime = 0
    this.stateDuration = 6.0
    this.diveRippleDone = false
    return 'curious'
  }

  triggerQuack() {
    this.state = 'quack'
    this.stateTime = 0
    this.stateDuration = 0.85
    this.onRipple?.(this.u, this.v, 1.05)
    this.onQuack?.()
  }

  private pickRandomTarget() {
    const { centerU, centerV, radiusU, radiusV } = POND_SWIM_BOUNDS
    for (let attempt = 0; attempt < 24; attempt++) {
      const angle = this.rng() * Math.PI * 2
      const r = Math.sqrt(this.rng()) * 0.92
      const cu = centerU + Math.cos(angle) * radiusU * r
      const cv = centerV + Math.sin(angle) * radiusV * r
      const dist = Math.hypot((cu - this.u) * ASPECT, cv - this.v)
      if (dist > 0.14 && this.nav.isNavigable(cu, cv)) {
        this.targetU = cu
        this.targetV = cv
        return
      }
    }
    const safe = this.nav.clampToWater(centerU, centerV)
    this.targetU = safe.u
    this.targetV = safe.v
  }

  private enterIdle() {
    this.state = 'idle'
    this.stateTime = 0
    this.stateDuration = 2.6 + this.rng() * 3.0
    this.idleCount += 1
  }

  private enterSwim() {
    this.pickRandomTarget()
    this.state = 'swim'
    this.stateTime = 0
    this.stateDuration = 7.0
  }

  private enterDive() {
    this.state = 'dive'
    this.stateTime = 0
    this.stateDuration = 2.4
    this.diveRippleDone = false
    this.onRipple?.(this.u, this.v, 0.85)
  }

  update(rawDt: number): DuckPose {
    const dt = Math.min(Math.max(rawDt, 0), 0.08)
    this.totalTime += dt
    this.stateTime += dt
    this.wakeCooldown = Math.max(0, this.wakeCooldown - dt)

    let bobY = Math.sin(this.totalTime * 2.4) * 0.045
    let bodyPitch = Math.sin(this.totalTime * 2.4 + 0.6) * 0.04
    let bodyRoll = Math.sin(this.totalTime * 1.9) * 0.035
    let beakOpen = 0
    let wingFlap = 0
    let tailWag = Math.sin(this.totalTime * 2.2) * 0.12
    let shadowScale = 1.0
    let desiredHeadYaw = Math.sin(this.totalTime * 0.9) * 0.28
    let desiredHeadPitch = 0

    // Si el usuario tiene el cursor sobre el estanque en reposo, el pato gira la cabeza para mirarlo
    if (this.pointerUv && (this.state === 'idle' || this.state === 'quack')) {
      const dx = (this.pointerUv.u - this.u) * ASPECT
      const dz = this.pointerUv.v - this.v
      if (Math.hypot(dx, dz) > 0.04) {
        const angleToPointer = Math.atan2(dx, dz)
        const rel = wrapAngle(angleToPointer - this.heading)
        desiredHeadYaw = Math.max(-0.85, Math.min(0.85, rel))
      }
    }

    if (this.state === 'idle') {
      // Pequeña sacudida coqueta de cola hacia mitad del reposo
      if (this.stateTime > 1.0 && this.stateTime < 1.55) {
        tailWag = Math.sin((this.stateTime - 1.0) * 32.0) * 0.75
      }
      if (this.stateTime >= this.stateDuration) {
        if (this.idleCount >= 2 && this.rng() < 0.38 && this.nav.isNavigable(this.u, this.v)) {
          this.idleCount = 0
          this.enterDive()
        } else {
          this.enterSwim()
        }
      }
    } else if (this.state === 'swim' || this.state === 'curious') {
      const dx = (this.targetU - this.u) * ASPECT
      const dz = this.targetV - this.v
      const dist = Math.hypot(dx, dz)

      if (dist < 0.028 || this.stateTime >= this.stateDuration) {
        this.enterIdle()
      } else {
        const desiredHeading = Math.atan2(dx, dz)
        this.heading = approachAngle(this.heading, desiredHeading, TURN_RATE * dt)

        // Avanza suave reduciendo velocidad mientras está girando mucho
        const align = Math.max(0.25, Math.cos(wrapAngle(desiredHeading - this.heading)))
        const baseSpeed = this.state === 'curious' ? CURIOUS_SPEED : SWIM_SPEED
        const step = Math.min(dist, baseSpeed * align * dt)
        const nextU = this.u + (Math.sin(this.heading) * step) / ASPECT
        const nextV = this.v + Math.cos(this.heading) * step

        if (this.nav.isNavigable(nextU, nextV)) {
          this.u = nextU
          this.v = nextV
        } else {
          // Si roza un borde no navegable, cambia a otro destino limpio
          this.enterIdle()
        }

        // Balanceo rítmico al remar + estela real en el shader de agua detrás de la cola
        bodyRoll = Math.sin(this.totalTime * 7.2) * 0.09
        bodyPitch = -0.05 + Math.sin(this.totalTime * 3.6) * 0.04
        tailWag = Math.sin(this.totalTime * 8.0) * 0.25
        desiredHeadYaw = Math.max(-0.45, Math.min(0.45, wrapAngle(desiredHeading - this.heading)))

        if (this.wakeCooldown <= 0) {
          const tailU = this.u - (Math.sin(this.heading) * 0.035) / ASPECT
          const tailV = this.v - Math.cos(this.heading) * 0.035
          this.onRipple?.(tailU, tailV, this.state === 'curious' ? 0.68 : 0.48)
          this.wakeCooldown = this.state === 'curious' ? 0.34 : 0.48
        }
      }
    } else if (this.state === 'quack') {
      const p = this.stateTime / this.stateDuration
      // Doble apertura de pico + aleteo alegre + sacudida de cola
      beakOpen = Math.max(0, Math.sin(p * Math.PI * 4.0)) * (p < 0.75 ? 1 : 0)
      wingFlap = Math.sin(p * Math.PI * 5.0) * (1 - p * 0.4) * 0.9
      tailWag = Math.sin(p * Math.PI * 8.0) * 0.95
      bobY += Math.sin(p * Math.PI) * 0.09
      desiredHeadPitch = -0.22 * Math.sin(p * Math.PI)
      if (this.stateTime >= this.stateDuration) {
        this.enterIdle()
      }
    } else if (this.state === 'dive') {
      const t = this.stateTime
      const dur = this.stateDuration
      if (t < 0.42) {
        // Zambullida hacia abajo (el plano de recorte y=0 sumerge cabeza y pecho limpiamente)
        const k = t / 0.42
        const ease = k * k * (3 - 2 * k)
        bodyPitch = ease * 1.42
        bobY = -ease * 0.56
        tailWag = Math.sin(t * 22) * 0.4
        shadowScale = 1.0 - ease * 0.22
      } else if (t < dur - 0.52) {
        // Cola fuera del agua meneándose buscando comida
        bodyPitch = 1.42 + Math.sin((t - 0.42) * 10.0) * 0.08
        bobY = -0.56 + Math.sin((t - 0.42) * 6.0) * 0.035
        tailWag = Math.sin((t - 0.42) * 24.0) * 0.9
        shadowScale = 0.78
        if (!this.diveRippleDone && t > 1.05) {
          this.diveRippleDone = true
          this.onRipple?.(this.u, this.v, 0.72)
        }
      } else {
        // Vuelve a emerger con una sacudida rápida de alas
        const k = Math.min(1, (t - (dur - 0.52)) / 0.52)
        const ease = 1 - Math.pow(1 - k, 3)
        bodyPitch = (1 - ease) * 1.42
        bobY = -(1 - ease) * 0.56 + Math.sin(k * Math.PI) * 0.08
        wingFlap = Math.sin(k * Math.PI * 3.0) * 0.75
        shadowScale = 0.78 + ease * 0.22
      }

      if (t >= dur) {
        this.onRipple?.(this.u, this.v, 0.9)
        this.enterIdle()
      }
    }

    this.headYaw += (desiredHeadYaw - this.headYaw) * Math.min(1, dt * 6.5)
    this.headPitch += (desiredHeadPitch - this.headPitch) * Math.min(1, dt * 8.0)

    return {
      u: this.u,
      v: this.v,
      heading: this.heading,
      headYaw: this.headYaw,
      headPitch: this.headPitch,
      bodyPitch,
      bodyRoll,
      bobY,
      beakOpen,
      wingFlap,
      tailWag,
      shadowScale,
      state: this.state,
    }
  }
}
