// Las visitas del ciervo. Cada una es un guion: viene solo, viene con su cría o la cría llega perdida y el padre
// sale a buscarla. Entran por cualquier borde con tierra, beben en el lago, pasean por la pradera y se van.
// Sin DOM: deer.ts sabe moverse y deer-ground.ts por dónde.

import { Deer, type Act, type DeerWorld } from './deer'
import { DeerGround, headingTo, type DrinkSpot, type Gate, type Side } from './deer-ground'
import { DEER_REACH, type DeerPose } from './deer-model'
import type { Point } from './river-geometry'

export type VisitKind = 'solo' | 'family' | 'lost'

/** Lo que tarda en venir el primero y cada uno de los siguientes, en segundos */
const FIRST_WAIT = { min: 12, extra: 18 }
const NEXT_WAIT = { min: 45, extra: 60 }
/** La escena estaba llena: se prueba otra vez dentro de poco */
export const RETRY_WAIT = 5
export const nextVisit = (random: () => number, isFirst = false) => {
  const { min, extra } = isFirst ? FIRST_WAIT : NEXT_WAIT
  return min + random() * extra
}

export function pickVisit(random: () => number): VisitKind {
  const roll = random()
  return roll < 0.36 ? 'solo' : roll < 0.7 ? 'family' : 'lost'
}

/** `?ciervo=1` lo trae enseguida, para probar; con `solo`, `familia` o `cria` se elige la visita */
export function forcedVisit(search: string): VisitKind | 'any' | null {
  const value = new URLSearchParams(search).get('ciervo')
  if (value === null) return null
  return ({ solo: 'solo', familia: 'family', cria: 'lost' } as const)[value] ?? 'any'
}

/** La cría va pegada al padre: a esta distancia se queda y a esta otra se pone a correr */
const HEEL = 92
const LAG = 170
/** Desde aquí reconoce a su padre */
const RECOGNISE = 420

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const pick = <T>(items: T[], random: () => number): T | undefined => items[Math.floor(random() * items.length) % items.length]

/** Primero un lado y luego un punto de ese lado: así los lados cortos salen tanto como los largos */
function pickGate(gates: Gate[], random: () => number): Gate | undefined {
  const sides = new Map<string, Gate[]>()
  for (const gate of gates) {
    const side = `${Math.sign(gate.outside.x - gate.edge.x)},${Math.sign(gate.outside.y - gate.edge.y)}`
    sides.set(side, [...(sides.get(side) ?? []), gate])
  }
  return pick(pick([...sides.values()], random) ?? [], random)
}

/** En qué punto va la búsqueda de la cría perdida */
interface Search {
  isOn: boolean
  isMet: boolean
}

interface Actor {
  deer: Deer
  act: Act
}

export class DeerVisit {
  private readonly cast: Actor[] = []

  private constructor(
    private readonly ground: DeerGround,
    private readonly sides: Side[],
    private readonly random: () => number
  ) {}

  /** Prepara la visita; null si no hay por dónde entrar o desde dónde beber */
  static plan(ground: DeerGround, kind: VisitKind, sides: Side[], random: () => number = Math.random): DeerVisit | null {
    const visit = new DeerVisit(ground, sides, random)
    return visit.open(kind) ? visit : null
  }

  /** Avanza y devuelve a los que haya que pintar; null cuando ya se han ido todos */
  step(dt: number, world: DeerWorld): DeerPose[] | null {
    for (const actor of this.cast) if (!actor.deer.gone) actor.act.next(dt)
    if (this.cast.every(({ deer }) => deer.gone)) return null
    return this.cast.filter(({ deer }) => !deer.gone && !deer.isAway).map(({ deer }) => deer.animate(dt, world))
  }

  private open(kind: VisitKind): boolean {
    const spot = pick(this.ground.drinkSpots(DEER_REACH[kind === 'lost' ? 'fawn' : 'stag']), this.random)
    const gate = spot && pickGate(this.ground.gates(spot, this.sides), this.random)
    if (!spot || !gate) return false

    if (kind !== 'lost') {
      const stag = this.bring('stag', gate.outside, gate)
      if (kind === 'solo') return this.play(stag, this.outing(stag, gate, spot))
      // Detrás de él, en fila
      const heading = headingTo(gate.outside, gate.edge)
      const behind = { x: gate.outside.x - Math.sin(heading) * 74, y: gate.outside.y - Math.cos(heading) * 74 }
      const fawn = this.bring('fawn', behind, gate)
      fawn.leader = stag
      this.play(stag, this.outing(stag, gate, spot, fawn))
      return this.play(fawn, this.heel(fawn, stag))
    }

    const fawn = this.bring('fawn', gate.outside, gate)
    const stag = this.bring('stag', gate.outside, gate)
    fawn.leader = stag
    const search: Search = { isOn: false, isMet: false }
    this.play(fawn, this.wander(fawn, stag, gate, spot, search))
    return this.play(stag, this.search(stag, fawn, gate, search), true)
  }

  private bring(kind: 'stag' | 'fawn', at: Point, gate: Gate) {
    return new Deer(kind, this.ground, at, headingTo(gate.outside, gate.edge), this.random)
  }

  private play(deer: Deer, act: Act, isAway = false) {
    deer.isAway = isAway
    this.cast.push({ deer, act })
    // La primera vuelta solo lo arranca: a partir de ahí ya recibe los segundos
    act.next(0)
    return true
  }

  // ─── Guiones ───────────────────────────────────────────────────────────────

  /** El padre: entra, bebe, pasea y se va */
  private *outing(stag: Deer, gate: Gate, spot: DrinkSpot, fawn?: Deer): Act {
    yield* stag.enter(gate)
    if (fawn) yield* this.await(stag, fawn)
    // Si el lago queda lejos, primero al trote; con la cría, a un trote que ella pueda seguir
    const isFar = distance(stag, spot) > 620
    if (isFar) yield* stag.walkTo(spot, stag.gait.trot * (fawn ? 0.78 : 1), () => distance(stag, spot) < 380)
    yield* stag.drink(spot, 5 + this.random() * 2)
    yield* this.stroll(stag, 2 + Math.floor(this.random() * 2), fawn)
    yield* this.depart(stag, gate, fawn)
  }

  /** Si la cría se ha quedado atrás, la espera mirándola */
  private *await(stag: Deer, fawn: Deer): Act {
    stag.gaze = fawn
    for (let left = 9; left > 0 && (fawn.spot || distance(stag, fawn) > HEEL * 1.5); left -= 0.25) yield* stag.pause(0.25)
    stag.gaze = null
  }

  /** Unas cuantas paradas por la pradera: pasta, mira y sigue */
  private *stroll(deer: Deer, stops: number, fawn?: Deer): Act {
    for (let i = 0; i < stops; i++) {
      if (fawn) yield* this.await(deer, fawn)
      const place = this.ground.clearing(deer, this.random)
      if (!place) return
      yield* deer.walkTo(place, deer.scared ? deer.gait.trot : deer.gait.walk)
      yield* this.random() < 0.72 ? deer.graze(3.5 + this.random() * 3) : deer.look(2.4 + this.random() * 1.6)
      yield* deer.rest(0.4)
    }
  }

  /** Se va, mejor por un sitio distinto del que vino */
  private *depart(deer: Deer, came: Gate, fawn?: Deer): Act {
    if (fawn) yield* this.await(deer, fawn)
    const gates = this.ground.gates(deer, this.sides)
    const others = gates.filter(({ edge }) => distance(edge, came.edge) > 260)
    const gate = pickGate(others.length > 0 ? others : gates, this.random) ?? came
    yield* deer.look(1.2)
    yield* deer.leave(gate, deer.scared ? deer.gait.trot : deer.gait.walk * 1.15)
  }

  /** La cría sigue a su padre: bebe a su lado, brinca cuando él para y se va detrás */
  private *heel(fawn: Deer, stag: Deer): Act {
    let drank = false
    while (!stag.gone && !stag.gate) {
      fawn.scared = false
      const gap = distance(fawn, stag)
      if (stag.spot && !drank) {
        // El que le pille más cerca: así no tiene que pasar por donde está él
        const [spot] = this.ground
          .drinkSpots(DEER_REACH.fawn, { spot: stag.spot, gap: 58 })
          .sort((a, b) => distance(a.bank, fawn) - distance(b.bank, fawn))
        drank = true
        if (spot) yield* fawn.drink(spot, 3.4, fawn.gait.walk * 1.4)
      } else if (gap > HEEL) {
        const side = this.random() < 0.5 ? 1 : -1
        const flank = {
          x: stag.x - Math.sin(stag.heading) * 58 + Math.cos(stag.heading) * 30 * side,
          y: stag.y - Math.cos(stag.heading) * 58 - Math.sin(stag.heading) * 30 * side,
        }
        const pace = gap > LAG ? fawn.gait.trot * 1.2 : Math.max(fawn.gait.walk, stag.speed * 1.12)
        // Él también anda: el destino se vuelve a mirar cada poco
        let left = 0.7
        yield* fawn.walkTo(flank, pace, (dt) => (left -= dt) <= 0 || distance(fawn, stag) < 58)
        // Un respiro obligado: si no hubiera camino, el bucle no acabaría nunca
        yield* fawn.rest(0.02)
      } else if (stag.still > 1 && !stag.spot) {
        yield* this.playAround(fawn, stag)
      } else {
        yield* fawn.rest(0.15)
      }
    }
    // Se marchan los dos por el mismo sitio, él delante
    if (stag.gate) yield* fawn.leave(stag.gate, distance(fawn, stag) > LAG ? fawn.gait.trot : fawn.gait.walk * 1.4)
    fawn.gone = true
  }

  /** Mientras él pasta: brincos alrededor, o a pastar también */
  private *playAround(fawn: Deer, stag: Deer): Act {
    const place = this.random() < 0.65 && this.ground.clearing(stag, this.random, { min: 70, max: 150, margin: 50 })
    if (!place) return yield* fawn.graze(2 + this.random())
    // En cuanto él se pone en marcha, se acabó el recreo
    yield* fawn.frolic(place, () => stag.gate !== null || distance(fawn, stag) > LAG)
    yield* fawn.rest(0.5)
  }

  /** La cría perdida: entra con dudas, bebe, no ve a su padre y lo espera */
  private *wander(fawn: Deer, stag: Deer, gate: Gate, spot: DrinkSpot, search: Search): Act {
    yield* fawn.enter(gate)
    yield* fawn.walkTo(spot, fawn.gait.walk * 1.25, () => distance(fawn, spot) < 260)
    yield* fawn.look(2)
    yield* fawn.drink(spot, 3)
    const place = this.ground.clearing(fawn, this.random, { min: 90, max: 260 })
    if (place) yield* fawn.walkTo(place)
    search.isOn = true
    while (!search.isMet) {
      fawn.scared = false
      if (distance(fawn, stag) < RECOGNISE && !stag.isAway) {
        fawn.gaze = stag
        yield* fawn.rest(0.2)
      } else yield* fawn.look(1.6)
    }
    yield* fawn.face(headingTo(fawn, stag))
    fawn.nod(0.1)
    yield* fawn.pause(2.8)
    fawn.gaze = null
    fawn.nod(0)
    // De alegría, unos brincos antes de seguirlo
    const yard = this.ground.clearing(fawn, this.random, { min: 60, max: 140, margin: 50 })
    if (yard) yield* fawn.frolic(yard)
    yield* this.heel(fawn, stag)
  }

  /** El padre la echa de menos, entra por otro lado, va derecho a ella y se la lleva */
  private *search(stag: Deer, fawn: Deer, came: Gate, search: Search): Act {
    while (!search.isOn) yield
    for (let left = 2 + this.random() * 2.5; left > 0; ) left -= yield
    const gates = this.ground.gates(fawn, this.sides)
    const far = gates.filter(({ edge }) => distance(edge, came.edge) > 260 && distance(edge, fawn) > 240)
    const gate = pickGate(far.length > 0 ? far : gates, this.random) ?? came
    Object.assign(stag, gate.outside, { heading: headingTo(gate.outside, gate.edge) })
    stag.isAway = false
    yield* stag.enter(gate)
    stag.gaze = fawn
    yield* stag.walkTo(this.beside(fawn, stag), stag.gait.trot, () => distance(stag, fawn) < 210)
    yield* stag.walkTo(this.beside(fawn, stag), stag.gait.walk)
    search.isMet = true
    yield* stag.face(headingTo(stag, fawn))
    stag.nod(0.62)
    yield* stag.pause(1)
    stag.greet({ x: (stag.x + fawn.x * 2) / 3, y: (stag.y + fawn.y * 2) / 3 - 20 })
    yield* stag.pause(1.8)
    stag.nod(0)
    stag.gaze = null
    yield* stag.pause(1.2)
    yield* this.stroll(stag, 1, fawn)
    yield* this.depart(stag, came, fawn)
  }

  /** Hueco junto a la cría donde las dos cabezas se tocan, el que le pille más a mano */
  private beside(fawn: Deer, stag: Deer): Point {
    const reach = DEER_REACH.stag + DEER_REACH.fawn * 0.62
    const around = Array.from({ length: 16 }, (_, i) => {
      const angle = (i / 16) * Math.PI * 2
      return { x: fawn.x + Math.sin(angle) * reach, y: fawn.y + Math.cos(angle) * reach }
    }).filter((point) => this.ground.isWalkable(point))
    // Si puede ser, sin un árbol que tape el encuentro
    const inSight = around.filter((point) => this.ground.isInSight(point))
    return (inSight.length > 0 ? inSight : around).sort((a, b) => distance(a, stag) - distance(b, stag))[0] ?? fawn
  }
}
