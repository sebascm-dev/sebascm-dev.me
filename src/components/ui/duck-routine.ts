// Rutina del pato: decide QUÉ quiere hacer (comer, refrescarse, pasear, sacar a las crías).
// El CÓMO (moverse, orientarse y animarse) vive en duck-ai.ts.
// Módulo puro: sin DOM y con el azar inyectado.

export interface RoutinePoint {
  x: number
  y: number
}

export type RoutinePurpose = 'roam' | 'pond' | 'feeder' | 'nest' | 'home' | 'bath' | 'float' | 'fetch'

/** Momentos del día de la familia: en casa, llamando, de ida, en el baño, de vuelta y saliendo del agua */
export type FamilyStage = 'home' | 'calling' | 'going' | 'bathing' | 'returning' | 'landing'

/** Recorridos de la salida al baño: por la orilla, río abajo y de la boca al nido */
export type RouteName = 'bank' | 'float' | 'ashore'

export type DuckPlan =
  | { kind: 'idle'; min: number; extra: number; rest?: boolean }
  | { kind: 'dive' }
  | { kind: 'preen' }
  /** Al nido, a pasar la noche */
  | { kind: 'sleep' }
  | { kind: 'go'; target: RoutinePoint; mode: 'walk' | 'swim'; purpose: RoutinePurpose }
  /** Cuac sin sonido para reunir a las crías antes de salir */
  | { kind: 'call' }
  /** `resume`: se retoma desde donde esté en vez de desde el principio */
  | { kind: 'route'; route: RouteName; purpose: RoutinePurpose; resume: boolean }

export interface FamilyWorld {
  /** Rincón al azar del prado */
  spot: () => RoutinePoint
  /** El estanque y el río están listos para ir y volver del baño */
  canBathe: () => boolean
  /** Pide turno para llamar la atención; falso si la escena está llena */
  claimTurn: () => boolean
  /** Es de noche: toca dormir */
  sleepy?: () => boolean
}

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
  /** Con familia, la pata vive en el prado y solo sale para bañarse */
  family?: FamilyWorld | null
}

const NEST_REST = { min: 7, extra: 5 }
/** La primera salida llega pronto, para que quien entra la vea */
const FIRST_OUTING = 12
const OUTING_PAUSE = { min: 40, extra: 30 }
/** Lo que dura el baño: el rato de juego de las crías */
const BATH_TIME = 22
/** Del cuac de vuelta a arrancar río abajo: lo que tardan en ponerse en fila */
const GATHER_TIME = 2.4

export class DuckRoutine {
  private readonly rng: () => number
  private dryTrips = 0
  private dryTime = 0
  private wetTime = 6.5
  private refreshedInPond = true
  private tripsSinceEat = 0

  private familyStage: FamilyStage = 'home'
  private homeTime = 0
  private bathTime = 0
  /** Momento del baño en que las ha llamado para irse, o null si aún no toca */
  private gatheredAt: number | null = null
  private nextOuting = FIRST_OUTING
  private escorting = false

  constructor(random: () => number) {
    this.rng = random
  }

  get stage() {
    return this.familyStage
  }

  /** Las crías la acompañan en la salida que tiene entre manos */
  get withBrood() {
    return this.escorting
  }

  /** Se baña sin prisa: las crías pueden jugar a su aire */
  get playtime() {
    return this.familyStage === 'bathing' && this.gatheredAt === null
  }

  /** Cuenta cuánto lleva en el agua o fuera de ella */
  tick(dt: number, inWater: boolean) {
    if (inWater) this.wetTime += dt
    else this.dryTime += dt
    if (this.familyStage === 'home') this.homeTime += dt
    else if (this.familyStage === 'bathing') this.bathTime += dt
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

  /** Da la salida por terminada y vuelve a la vida del prado */
  endOuting() {
    this.familyStage = 'home'
    this.escorting = false
    this.homeTime = 0
    this.nextOuting = OUTING_PAUSE.min + this.rng() * OUTING_PAUSE.extra
  }

  /** Se ha cansado de estar quieto: qué hace ahora */
  whenIdle(world: RoutineWorld): DuckPlan {
    if (world.family) return this.whenRaising(world, world.family)
    return world.inWater ? this.whenSwimming(world) : this.whenAshore(world)
  }

  afterMeal(world: RoutineWorld): DuckPlan {
    if (this.familyStage === 'home' && world.nest && this.rng() < 0.65) {
      return { kind: 'go', target: world.nest, mode: 'walk', purpose: 'nest' }
    }
    return { kind: 'idle', min: 1.6, extra: 1.8 }
  }

  afterArrival(purpose: RoutinePurpose | 'crumb', inWater: boolean): DuckPlan {
    if (purpose === 'bath' && this.familyStage === 'going') {
      this.familyStage = 'bathing'
      this.bathTime = 0
      this.gatheredAt = null
      this.refreshedInPond = false
      return { kind: 'idle', min: 0.8, extra: 0.6 }
    }
    if (purpose === 'float' && this.familyStage === 'returning') {
      this.familyStage = 'landing'
      return { kind: 'idle', min: 0.4, extra: 0.2 }
    }
    if (purpose === 'nest') {
      if (this.familyStage === 'landing') this.endOuting()
      return { kind: 'idle', ...NEST_REST, rest: true }
    }
    return { kind: 'idle', min: inWater ? 1.8 : 2.1, extra: 2.2 }
  }

  private whenRaising(world: RoutineWorld, family: FamilyWorld): DuckPlan {
    switch (this.familyStage) {
      case 'calling':
        this.familyStage = 'going'
        return { kind: 'route', route: 'bank', purpose: 'bath', resume: false }
      case 'going':
        return { kind: 'route', route: 'bank', purpose: 'bath', resume: true }
      case 'bathing':
        if (this.bathTime >= BATH_TIME) {
          // Antes de irse, un cuac para que dejen de jugar y vuelvan a la fila
          if (this.gatheredAt === null) {
            this.gatheredAt = this.bathTime
            return { kind: 'call' }
          }
          if (this.bathTime - this.gatheredAt < GATHER_TIME) return { kind: 'idle', min: 0.4, extra: 0.2 }
          this.familyStage = 'returning'
          return { kind: 'route', route: 'float', purpose: 'float', resume: true }
        }
        if (world.inWater && !this.refreshedInPond && this.wetTime >= 1.2) return { kind: 'dive' }
        return { kind: 'go', target: world.pondPoint(), mode: world.inWater ? 'swim' : 'walk', purpose: 'pond' }
      case 'returning':
        return { kind: 'route', route: 'float', purpose: 'float', resume: true }
      case 'landing':
        return { kind: 'route', route: 'ashore', purpose: 'nest', resume: true }
      default:
        return this.whenHome(world, family)
    }
  }

  private whenHome(world: RoutineWorld, family: FamilyWorld): DuckPlan {
    if (world.inWater) {
      // La han dejado en el agua: se vuelve sola flotando río abajo
      if (!family.canBathe()) return { kind: 'go', target: family.spot(), mode: 'swim', purpose: 'home' }
      this.familyStage = 'returning'
      return { kind: 'route', route: 'float', purpose: 'float', resume: true }
    }
    // De noche no se sale
    if (family.sleepy?.()) return { kind: 'sleep' }
    if (this.homeTime >= this.nextOuting && family.canBathe() && family.claimTurn()) {
      this.familyStage = 'calling'
      this.escorting = true
      return { kind: 'call' }
    }
    if (world.hasFeeder && this.tripsSinceEat >= 3 && this.rng() < 0.7) {
      const stand = world.feederStand()
      if (stand) return { kind: 'go', target: stand, mode: 'walk', purpose: 'feeder' }
    }
    this.tripsSinceEat += 1
    const roll = this.rng()
    if (world.nest && roll < 0.25) return { kind: 'go', target: world.nest, mode: 'walk', purpose: 'nest' }
    if (roll < 0.65) return { kind: 'go', target: family.spot(), mode: 'walk', purpose: 'home' }
    if (roll < 0.82) return { kind: 'preen' }
    return { kind: 'idle', min: 1.5, extra: 2.5 }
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
