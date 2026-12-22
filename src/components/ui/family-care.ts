// Los mimos: cuándo mamá cobija a las crías, planta cara al cursor o va a por la que se escapa.
// Son reacciones a lo que pasa alrededor, no parte de la rutina. Módulo puro.

import type { BroodMode } from './ducklings'

interface Point {
  x: number
  y: number
}

export type CareOrder =
  /** Pasa la cigüeña o llueve: alas abiertas y las crías debajo */
  | { kind: 'shelter' }
  /** El cursor se arrima a las crías: se planta delante */
  | { kind: 'guard'; toward: Point }
  /** Una se ha escapado: a por ella */
  | { kind: 'fetch'; target: Point }
  | null

export interface CareScene {
  mom: Point & { state: string }
  mode: BroodMode
  chicks: Point[]
  pointer: Point | null
  /** La cigüeña anda por el aire */
  storkAloft: boolean
  /** La cría que se está escapando y cuántos segundos lleva */
  runaway: (Point & { away: number }) | null
  /** El zorro, mientras amenace el nido */
  fox?: Point | null
  raining?: boolean
}

const SHELTER_TIME = 4.5
/** Distancia del cursor a una cría a la que mamá ya se mosquea */
const TOO_CLOSE = 46
/** Encima de ella no es una amenaza: es que la quieren tocar o coger */
const ON_MOM = 40
/** Sigue en guardia un momento después de que se aparte */
const GUARD_LINGER = 0.8
const GUARD_MAX = 4
const GUARD_REST = 7
/** Tarda un poco en darse cuenta de que le falta una */
const NOTICE_AFTER = 2.6

export class FamilyCare {
  private shelterTime = 0
  private storkWasAloft = false
  private guardTime = 0
  private linger = 0
  private rest = 0
  private threat: Point | null = null

  update(dt: number, scene: CareScene): CareOrder {
    this.rest = Math.max(0, this.rest - dt)
    const takenOff = scene.storkAloft && !this.storkWasAloft
    this.storkWasAloft = scene.storkAloft

    const { mom } = scene
    if (scene.mode !== 'home' || mom.state === 'grabbed' || mom.state === 'falling') {
      this.shelterTime = this.linger = this.guardTime = 0
      return null
    }

    // El zorro manda sobre todo lo demás
    if (scene.fox) return { kind: 'guard', toward: scene.fox }

    if (takenOff) this.shelterTime = SHELTER_TIME
    if (this.shelterTime > 0) {
      this.shelterTime -= dt
      return { kind: 'shelter' }
    }
    if (scene.raining) return { kind: 'shelter' }

    const guard = this.guarding(dt, scene)
    if (guard) return guard

    const { runaway } = scene
    if (runaway && runaway.away >= NOTICE_AFTER) return { kind: 'fetch', target: { x: runaway.x, y: runaway.y } }
    return null
  }

  private guarding(dt: number, { mom, chicks, pointer }: CareScene): CareOrder {
    const near =
      pointer !== null &&
      Math.hypot(pointer.x - mom.x, pointer.y - mom.y) > ON_MOM &&
      chicks.some((chick) => Math.hypot(pointer.x - chick.x, pointer.y - chick.y) < TOO_CLOSE)

    if (near && this.rest === 0) {
      this.linger = GUARD_LINGER
      this.threat = { x: pointer.x, y: pointer.y }
    }
    if (this.linger <= 0) return null

    this.linger -= dt
    this.guardTime += dt
    // Si se queda ahí, se cansa: no puede estar bufando todo el día
    if (this.guardTime >= GUARD_MAX) {
      this.rest = GUARD_REST
      this.linger = 0
    }
    if (this.linger <= 0) this.guardTime = 0
    return this.threat ? { kind: 'guard', toward: this.threat } : null
  }
}
