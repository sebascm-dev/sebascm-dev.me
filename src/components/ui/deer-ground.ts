// Por dónde puede andar un ciervo. Pone una rejilla sobre el Hero con lo que cuesta pisar cada sitio (el agua, los
// troncos y las losas no se pisan; las letras y la casa de los patos, solo si no hay otro camino) y busca rutas.
// El río no se vadea: se cruza de un salto por donde haya tierra a los dos lados. Módulo puro.
// Coordenadas en píxeles CSS relativas al Hero, sin scroll.

import type { Box } from './grove'
import { nearestOnRiver, type Point, type RiverPath } from './river-geometry'

export interface DeerScene {
  width: number
  height: number
  pond: Box | null
  /** Agua del estanque, con la boca del arroyo */
  isPondWater: (x: number, y: number) => boolean
  path: RiverPath | null
  /** Letras y rótulos: mejor rodearlos */
  texts: Box[]
  /** Casa de los patos */
  home: Box | null
  /** Losas, mantas y balsas de los proyectos */
  slabs: Box[]
  /** Troncos, rocas, arbustos, nido y comida */
  solids: { x: number; y: number; radius: number }[]
  /** Copas: se pasa por debajo, pero no se para ahí, que no se vería */
  crowns: { x: number; y: number; radius: number }[]
}

export interface Waypoint extends Point {
  /** Se llega de un salto desde el punto anterior */
  leap?: boolean
}

/** Sitio desde el que se bebe, mirando al agua */
export interface DrinkSpot extends Point {
  heading: number
  /** Hierba desde la que se baja a él, ya sobre las piedras de la orilla */
  bank: Point
}

/** Punto del borde por el que se entra o se sale, y el de fuera de la pantalla que le corresponde */
export interface Gate {
  edge: Point
  outside: Point
}

export type Side = 'top' | 'right' | 'bottom' | 'left'

const CELL = 16
/** Holgura del cuerpo con lo que no se pisa */
const GIRTH = 16
/** Media anchura del río, con sus orillas, en medias anchuras de agua */
const BANK = 1.45
/** Del agua honda a la hierba: arena y piedras del borde del estanque */
const RIM = 40
const TEXT_COST = 9
const HOME_COST = 5
const CROWN_COST = 1.5
/** Alrededor de los obstáculos cuesta algo más: así no los va rozando */
const NEAR_COST = 1.6
/** Un salto solo compensa cuando no hay camino por tierra */
const LEAP_COST = 420
const MAX_LEAP = 190
/** Lo que se aleja del borde para desaparecer del todo */
const OUTSIDE = 150
/** Franja de abajo con la disponibilidad y el pie de la gráfica */
const FOOT = 58
/** Lo que ocupa la cabeza agachada, con sus cuernas */
const HEADROOM = 76

/** Orientación (0 = hacia abajo, PI/2 = derecha) para mirar de un punto a otro */
export const headingTo = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.y - from.y)

const gapTo = (box: Box, x: number, y: number) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.left - box.width), Math.max(box.top - y, 0, y - box.top - box.height))

/** Montículo binario de casillas por coste */
class Heap {
  private readonly items: [cost: number, cell: number][] = []

  get size() {
    return this.items.length
  }

  push(cost: number, cell: number) {
    const { items } = this
    let i = items.push([cost, cell]) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (items[up][0] <= items[i][0]) break
      ;[items[up], items[i]] = [items[i], items[up]]
      i = up
    }
  }

  pop(): [cost: number, cell: number] {
    const { items } = this
    const first = items[0]
    const last = items.pop()!
    if (items.length > 0) {
      items[0] = last
      let i = 0
      for (;;) {
        const left = i * 2 + 1
        const right = left + 1
        let least = i
        if (left < items.length && items[left][0] < items[least][0]) least = left
        if (right < items.length && items[right][0] < items[least][0]) least = right
        if (least === i) break
        ;[items[least], items[i]] = [items[i], items[least]]
        i = least
      }
    }
    return first
  }
}

const NEIGHBOURS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
]

export class DeerGround {
  private readonly cols: number
  private readonly rows: number
  /** Lo que cuesta cada casilla; infinito si no se pisa */
  private readonly cost: Float32Array
  /** Casillas enfrentadas a los dos lados del río */
  private readonly leaps = new Map<number, { to: number; cost: number }[]>()
  /** La orilla grande: donde está la pradera. Las otras son solo de paso */
  private readonly meadow: Set<number>

  constructor(readonly scene: DeerScene) {
    this.cols = Math.max(1, Math.floor(scene.width / CELL))
    this.rows = Math.max(1, Math.floor(scene.height / CELL))
    this.cost = new Float32Array(this.cols * this.rows)
    for (let cell = 0; cell < this.cost.length; cell++) {
      const { x, y } = this.centre(cell)
      this.cost[cell] = this.rate(x, y)
    }
    this.meadow = this.findMeadow()
    this.findLeaps()
  }

  private centre(cell: number): Point {
    return { x: ((cell % this.cols) + 0.5) * CELL, y: (Math.floor(cell / this.cols) + 0.5) * CELL }
  }

  /** Casilla de un punto; fuera del Hero, la del borde más cercano */
  private cellAt(x: number, y: number) {
    const col = Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)))
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor(y / CELL)))
    return row * this.cols + col
  }

  private rate(x: number, y: number): number {
    const { pond, path, texts, home, slabs, solids, crowns, height, isPondWater } = this.scene
    if (pond && gapTo(pond, x, y) < RIM) {
      for (const reach of [0, RIM * 0.35, RIM * 0.7, RIM]) {
        for (let i = 0; i < 12; i++) {
          const angle = (i / 12) * Math.PI * 2
          if (isPondWater(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)) return Infinity
        }
      }
    }
    const river = path && nearestOnRiver(path, x, y)
    if (river && river.distance < river.half * BANK + GIRTH) return Infinity
    let cost = 1
    for (const slab of slabs) {
      const gap = gapTo(slab, x, y)
      if (gap < GIRTH) return Infinity
      if (gap < GIRTH * 2) cost = Math.max(cost, NEAR_COST)
    }
    for (const { x: sx, y: sy, radius } of solids) {
      const gap = Math.hypot(x - sx, y - sy) - radius
      if (gap < GIRTH) return Infinity
      if (gap < GIRTH * 2) cost = Math.max(cost, NEAR_COST)
    }
    if (crowns.some((crown) => Math.hypot(x - crown.x, y - crown.y) < crown.radius)) cost = Math.max(cost, CROWN_COST)
    if (y > height - FOOT) cost = Math.max(cost, NEAR_COST)
    if (home && gapTo(home, x, y) < GIRTH) cost = Math.max(cost, HOME_COST)
    if (texts.some((text) => gapTo(text, x, y) < GIRTH * 1.5)) cost = Math.max(cost, TEXT_COST)
    return cost
  }

  /** El trozo de tierra más grande al que se llega sin saltar */
  private findMeadow(): Set<number> {
    let best = new Set<number>()
    const seen = new Set<number>()
    for (let start = 0; start < this.cost.length; start++) {
      if (seen.has(start) || this.cost[start] === Infinity) continue
      const land = new Set([start])
      // Un Set se puede recorrer mientras crece
      for (const cell of land) {
        const col = cell % this.cols
        for (const to of [cell - this.cols, cell + this.cols, ...(col > 0 ? [cell - 1] : []), ...(col < this.cols - 1 ? [cell + 1] : [])]) {
          if (this.cost[to] < Infinity) land.add(to)
        }
      }
      land.forEach((cell) => seen.add(cell))
      if (land.size > best.size) best = land
    }
    return best
  }

  /** Recorre el cauce y une las casillas secas que quedan una frente a otra */
  private findLeaps() {
    const { path } = this.scene
    if (!path) return
    const link = (from: number, to: number, cost: number) => {
      const found = this.leaps.get(from) ?? []
      if (found.some((leap) => leap.to === to)) return
      this.leaps.set(from, [...found, { to, cost }])
    }
    let next = 0
    for (let i = 1; i < path.vertices.length; i++) {
      if (path.lengths[i] < next) continue
      next = path.lengths[i] + CELL
      const { x, y, half } = path.vertices[i]
      const before = path.vertices[i - 1]
      const length = Math.hypot(x - before.x, y - before.y) || 1
      const across = { x: -(y - before.y) / length, y: (x - before.x) / length }
      const landing = (side: number) => {
        for (let reach = half * BANK + GIRTH; reach < MAX_LEAP / 2 + 12; reach += CELL / 2) {
          const point = { x: x + across.x * side * reach, y: y + across.y * side * reach }
          if (!this.isInside(point, CELL * 2)) return null
          const cell = this.cellAt(point.x, point.y)
          if (this.cost[cell] < HOME_COST) return cell
        }
        return null
      }
      const [one, other] = [landing(1), landing(-1)]
      if (one === null || other === null) continue
      const [a, b] = [this.centre(one), this.centre(other)]
      const span = Math.hypot(a.x - b.x, a.y - b.y)
      if (span > MAX_LEAP) continue
      link(one, other, span + LEAP_COST)
      link(other, one, span + LEAP_COST)
    }
  }

  private isInside({ x, y }: Point, margin = 0) {
    return x >= margin && y >= margin && x <= this.scene.width - margin && y <= this.scene.height - margin
  }

  isWalkable({ x, y }: Point): boolean {
    return this.isInside({ x, y }) && this.cost[this.cellAt(x, y)] < Infinity
  }

  /** ¿Se puede apartar de un punto a otro sin meterse en el agua, en una losa o en las letras? */
  allows(from: Point, to: Point): boolean {
    if (!this.isInside(to)) return true
    const cost = this.cost[this.cellAt(to.x, to.y)]
    const here = this.cost[this.cellAt(from.x, from.y)]
    if (cost < Infinity) return cost < HOME_COST || cost <= here
    // Si ya está sobre las piedras de la orilla, puede moverse por ellas sin mojarse
    const { pond, path, isPondWater } = this.scene
    const river = path && nearestOnRiver(path, to.x, to.y)
    const isDry = !isPondWater(to.x, to.y) && !(river && river.distance < river.half * BANK)
    return here === Infinity && isDry && !!pond && gapTo(pond, to.x, to.y) === 0
  }

  /** La casilla que se pisa más cerca de un punto */
  private nearestCell(point: Point): number | null {
    const start = this.cellAt(point.x, point.y)
    if (this.cost[start] < Infinity) return start
    let best: number | null = null
    let least = Infinity
    for (let cell = 0; cell < this.cost.length; cell++) {
      if (this.cost[cell] === Infinity) continue
      const { x, y } = this.centre(cell)
      const gap = Math.hypot(x - point.x, y - point.y)
      if (gap < least) {
        least = gap
        best = cell
      }
    }
    return best
  }

  /**
   * Coste de llegar a `goal` desde todas las casillas, y hacia cuál hay que ir desde cada una. Con `from`,
   * se para en cuanto sabe llegar desde ahí.
   */
  private flood(goal: number, from?: number) {
    const cost = new Float64Array(this.cost.length).fill(Infinity)
    const next = new Int32Array(this.cost.length).fill(-1)
    const queue = new Heap()
    cost[goal] = 0
    queue.push(0, goal)
    while (queue.size > 0) {
      const [spent, cell] = queue.pop()
      if (spent > cost[cell]) continue
      if (cell === from) break
      const reach = (to: number, extra: number) => {
        if (spent + extra >= cost[to]) return
        cost[to] = spent + extra
        next[to] = cell
        queue.push(cost[to], to)
      }
      const col = cell % this.cols
      const row = (cell - col) / this.cols
      for (const [dx, dy, length] of NEIGHBOURS) {
        const [c, r] = [col + dx, row + dy]
        if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue
        const to = r * this.cols + c
        const step = this.cost[to]
        // En diagonal, sin colarse entre dos esquinas
        if (step === Infinity || this.cost[row * this.cols + c] === Infinity || this.cost[r * this.cols + col] === Infinity) continue
        reach(to, length * CELL * ((step + this.cost[cell]) / 2))
      }
      for (const leap of this.leaps.get(cell) ?? []) reach(leap.to, leap.cost)
    }
    return { cost, next }
  }

  /** Ruta de un punto a otro, ya enderezada; null si no se puede llegar */
  route(from: Point, to: Point): Waypoint[] | null {
    const [start, goal] = [this.nearestCell(from), this.nearestCell(to)]
    if (start === null || goal === null) return null
    const { next } = this.flood(goal, start)
    if (start !== goal && next[start] < 0) return null
    const cells = [start]
    while (cells[cells.length - 1] !== goal) cells.push(next[cells[cells.length - 1]])
    // El destino es el punto pedido, no el centro de su casilla
    const end = this.isWalkable(to) ? { x: to.x, y: to.y } : this.centre(goal)
    return this.straighten(cells, end)
  }

  /** Quita los puntos que sobran: de cada uno se va al más lejano que se alcance en línea recta */
  private straighten(cells: number[], end: Point): Waypoint[] {
    const isLeap = (i: number) => this.leaps.get(cells[i - 1])?.some(({ to }) => to === cells[i]) && !this.areNeighbours(cells[i - 1], cells[i])
    const points: Waypoint[] = []
    let at = 0
    while (at < cells.length - 1) {
      if (isLeap(at + 1)) {
        // Para saltar hay que estar justo en la orilla
        if (points.length === 0) points.push(this.centre(cells[at]))
        at += 1
        points.push({ ...this.centre(cells[at]), leap: true })
        continue
      }
      let far = at + 1
      while (far + 1 < cells.length && !isLeap(far + 1) && this.isClear(cells[at], cells[far + 1])) far += 1
      at = far
      points.push(this.centre(cells[at]))
    }
    const last = points[points.length - 1]
    if (last && !last.leap) points.pop()
    return [...points, end]
  }

  private areNeighbours(a: number, b: number) {
    return Math.abs((a % this.cols) - (b % this.cols)) <= 1 && Math.abs(Math.floor(a / this.cols) - Math.floor(b / this.cols)) <= 1
  }

  /** ¿Se va recto por buen terreno? Las letras y la casa de los patos no se atajan: se sigue la ruta */
  private isClear(a: number, b: number): boolean {
    const [from, to] = [this.centre(a), this.centre(b)]
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (CELL / 2))
    for (let i = 1; i < steps; i++) {
      const cell = this.cellAt(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
      if (this.cost[cell] >= HOME_COST) return false
    }
    return true
  }

  /**
   * Orillas del estanque desde las que se bebe con un cuello de `reach` píxeles. `near` pide las que quedan junto a
   * otro que ya está bebiendo, sin pisarlo.
   */
  drinkSpots(reach: number, near?: { spot: DrinkSpot; gap: number }): DrinkSpot[] {
    const { pond, isPondWater } = this.scene
    if (!pond) return []
    const centre = { x: pond.left + pond.width * 0.5, y: pond.top + pond.height * 0.55 }
    const spots: (DrinkSpot & { isHidden: boolean })[] = []
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2
      const [ux, uy] = [Math.cos(angle), Math.sin(angle)]
      // Del centro hacia fuera, hasta donde acaba el agua
      let shore = 0
      while (shore < pond.width && isPondWater(centre.x + ux * shore, centre.y + uy * shore)) shore += 3
      if (shore === 0) continue
      const water = { x: centre.x + ux * (shore - 8), y: centre.y + uy * (shore - 8) }
      const stand = { x: water.x + ux * reach, y: water.y + uy * reach }
      const ashore = Math.max(reach, RIM + CELL)
      const bank = { x: water.x + ux * ashore, y: water.y + uy * ashore }
      const cell = this.cellAt(bank.x, bank.y)
      if (!this.isInside(bank, reach * 0.6) || !this.meadow.has(cell) || this.cost[cell] >= HOME_COST) continue
      const isHidden = !this.isInSight(water) || !this.isInSight(stand)
      if (near) {
        const apart = Math.hypot(stand.x - near.spot.x, stand.y - near.spot.y)
        if (apart < near.gap || apart > near.gap * 2.4) continue
      }
      spots.push({ ...stand, heading: headingTo(stand, water), bank, isHidden })
    }
    // Bajo una copa no se le vería beber: solo si no hay otro sitio
    const visible = spots.filter(({ isHidden }) => !isHidden)
    return visible.length > 0 ? visible : spots
  }

  /**
   * Sitios del borde por los que se puede entrar para llegar a `goal`, repartidos por todos los lados que se pidan.
   * Fuera quedan el agua y los que obligarían a pasar por encima de las letras.
   */
  gates(goal: Point, sides: Side[]): Gate[] {
    const target = this.nearestCell(goal)
    if (target === null) return []
    const { cost, next } = this.flood(target)
    const { width, height } = this.scene
    const gates: Gate[] = []
    const consider = (side: Side, edge: Point, normal: Point) => {
      const cell = this.cellAt(edge.x, edge.y)
      // Con sitio a los dos lados, que el cuerpo entra entero
      const isWide = [-1, 0, 1].every((step) =>
        this.isWalkable({ x: edge.x + normal.y * step * CELL, y: edge.y + normal.x * step * CELL })
      )
      if (!sides.includes(side) || !isWide || cost[cell] === Infinity || this.crossesText(next, cell)) return
      gates.push({ edge, outside: { x: edge.x + normal.x * OUTSIDE, y: edge.y + normal.y * OUTSIDE } })
    }
    for (let x = CELL * 2; x < width - CELL * 2; x += CELL) {
      consider('top', { x, y: CELL / 2 }, { x: 0, y: -1 })
      consider('bottom', { x, y: this.rows * CELL - CELL / 2 }, { x: 0, y: 1 })
    }
    for (let y = CELL * 2; y < height - CELL * 2; y += CELL) {
      consider('left', { x: CELL / 2, y }, { x: -1, y: 0 })
      consider('right', { x: this.cols * CELL - CELL / 2, y }, { x: 1, y: 0 })
    }
    return gates
  }

  /** ¿Pasa por encima de las letras el camino que sale de esta casilla? */
  private crossesText(next: Int32Array, from: number) {
    for (let cell = from; cell >= 0; cell = next[cell]) if (this.cost[cell] >= TEXT_COST) return true
    return false
  }

  /** ¿Se ve a quien esté aquí, sin una copa encima? */
  isInSight({ x, y }: Point) {
    return this.scene.crowns.every((crown) => Math.hypot(x - crown.x, y - crown.y) > crown.radius + GIRTH)
  }

  /** Hay sitio alrededor para agachar la cabeza hacia cualquier lado sin ponerla encima de nada */
  private isOpen({ x, y }: Point) {
    return NEIGHBOURS.every(([dx, dy, length]) => this.cost[this.cellAt(x + (dx / length) * HEADROOM, y + (dy / length) * HEADROOM)] < HOME_COST)
  }

  /** Un claro de la pradera donde pararse, a la vista y sin cruzar las letras; null si no encuentra */
  clearing(from: Point, random: () => number, { min = 170, max = 560, margin = 90 } = {}): Point | null {
    const start = this.nearestCell(from)
    if (start === null) return null
    const { cost, next } = this.flood(start)
    let tight: Point | null = null
    for (let i = 0; i < 90; i++) {
      const point = { x: random() * this.scene.width, y: random() * this.scene.height }
      const gap = Math.hypot(point.x - from.x, point.y - from.y)
      const cell = this.cellAt(point.x, point.y)
      if (gap < min || gap > max || !this.isInside(point, margin) || !this.meadow.has(cell) || this.cost[cell] > 1) continue
      // Un camino mucho más largo que la distancia es que hay algo en medio
      if (cost[cell] >= Math.max(320, gap * 2.6) || this.crossesText(next, cell)) continue
      if (this.isOpen(point)) return point
      tight ??= point
    }
    return tight
  }
}
