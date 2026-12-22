// Rutina del pato: decide QUÉ quiere hacer (comer, refrescarse, pasear, echarse en el nido).
// El CÓMO (moverse, orientarse y animarse) vive en duck-ai.ts.
// Módulo puro: sin DOM y con el azar inyectado.

export interface RoutinePoint {
  x: number
  y: number
}

export type RoutinePurpose = 'roam' | 'pond' | 'feeder' | 'nest'

export type DuckPlan =
  | { kind: 'idle'; min: number; extra: number; rest?: boolean }
  | { kind: 'dive' }
  | { kind: 'go'; target: RoutinePoint; mode: 'walk' | 'swim'; purpose: RoutinePurpose }

/** Lo que la rutina necesita saber del mundo en el momento de decidir */
export interface RoutineWorld {
  inWater: boolean
  hasPond: boolean
  hasRiver: boolean
  hasFeeder: boolean
  nest: RoutinePoint | null
  inPond: () => boolean
  /** Punto del río al que ir, o null si no hay ninguno a mano */
  riverPoint: () => RoutinePoint | null
  pondPoint: () => RoutinePoint
  screenPoint: () => RoutinePoint
  /** Sitio desde el que picotear el comedero */
  feederStand: () => RoutinePoint | null
}

const NEST_REST = { min: 7, extra: 5 }

export class DuckRoutine {
  private readonly rng: () => number
  private dryTrips = 0
  private dryTime = 0
  private wetTime = 6.5
  private refreshedInPond = true
  private tripsSinceEat = 0

  constructor(random: () => number) {
    this.rng = random
  }

  /** Cuenta cuánto lleva en el agua o fuera de ella */
  tick(dt: number, inWater: boolean) {
    if (inWater) this.wetTime += dt
    else this.dryTime += dt
  }

  enterWater() {
    this.wetTime = 0
    this.dryTime = 0
    this.dryTrips = 0
    this.refreshedInPond = false
  }

  noteDive() {
    this.refreshedInPond = true
  }

  noteMeal() {
    this.tripsSinceEat = 0
  }

  /** Se ha cansado de estar quieto: qué hace ahora */
  whenIdle(world: RoutineWorld): DuckPlan {
    return world.inWater ? this.whenSwimming(world) : this.whenAshore(world)
  }

  afterMeal(world: RoutineWorld): DuckPlan {
    if (world.nest && this.rng() < 0.65) return { kind: 'go', target: world.nest, mode: 'walk', purpose: 'nest' }
    return { kind: 'idle', min: 1.6, extra: 1.8 }
  }

  afterArrival(purpose: RoutinePurpose | 'crumb', inWater: boolean): DuckPlan {
    if (purpose === 'nest') return { kind: 'idle', ...NEST_REST, rest: true }
    return { kind: 'idle', min: inWater ? 1.8 : 2.1, extra: 2.2 }
  }

  private whenSwimming(world: RoutineWorld): DuckPlan {
    // En el río se queda más rato y se mueve cauce arriba o abajo
    const stream = world.hasRiver && !world.inPond() && this.wetTime < 14 ? world.riverPoint() : null

    if (!this.refreshedInPond && this.wetTime >= 1.2) return { kind: 'dive' }
    if (stream) return { kind: 'go', target: stream, mode: 'swim', purpose: 'pond' }
    if (this.wetTime < 6.0 && this.rng() < 0.45) {
      return { kind: 'go', target: world.pondPoint(), mode: 'swim', purpose: 'pond' }
    }
    this.dryTrips = 0
    this.dryTime = 0
    return { kind: 'go', target: world.screenPoint(), mode: 'walk', purpose: 'roam' }
  }

  private whenAshore(world: RoutineWorld): DuckPlan {
    const wantsCoolOff = world.hasPond && (this.dryTrips >= 3 || this.dryTime >= 22)
    const wantsEat = !wantsCoolOff && world.hasFeeder && this.tripsSinceEat >= 2 && this.rng() < 0.75

    if (wantsCoolOff) {
      // La mitad de las veces se refresca en el río, si tiene uno a la vista
      const stream = world.hasRiver && this.rng() < 0.5 ? world.riverPoint() : null
      return { kind: 'go', target: stream ?? world.pondPoint(), mode: 'walk', purpose: 'pond' }
    }
    if (wantsEat) {
      const stand = world.feederStand()
      if (stand) return { kind: 'go', target: stand, mode: 'walk', purpose: 'feeder' }
    }
    this.dryTrips += 1
    this.tripsSinceEat += 1
    return { kind: 'go', target: world.screenPoint(), mode: 'walk', purpose: 'roam' }
  }
}
