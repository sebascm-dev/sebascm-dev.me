// Por dónde va la familia cuando sale a bañarse: la ida por la orilla y la vuelta por el agua.
// Todo se calcula sobre el cauce real, que cambia con los datos y con la pantalla. Módulo puro.

export interface RoutePoint {
  x: number
  y: number
}

export interface RiverCourse {
  /** Eje del río en pantalla, desde el nacimiento (estanque) hasta la boca del prado */
  points: (RoutePoint & { half: number })[]
  /** Donde ya se flota, frente a la boca */
  water: RoutePoint
  /** Arena seca de la boca */
  land: RoutePoint
}

/** Separación entre puntos del recorrido: lo bastante juntos para seguir los meandros */
const STEP = 70
/** Aire entre el borde del agua y la fila que camina */
const BANK_GAP = 30

/** Deja un punto cada `step` px a lo largo del cauce, conservando los dos extremos */
function thin(points: RiverCourse['points'], step: number): RiverCourse['points'] {
  if (points.length < 3) return points
  const out = [points[0]]
  let travelled = 0
  for (let i = 1; i < points.length - 1; i++) {
    travelled += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    if (travelled >= step) {
      out.push(points[i])
      travelled = 0
    }
  }
  out.push(points[points.length - 1])
  return out
}

/**
 * Camino de ida: sale de la arena de la boca y remonta el río por la orilla que mira a `inward`
 * (el centro de la pantalla), que es la que tiene tierra libre a la vista.
 */
export function bankRoute(course: RiverCourse, inward: RoutePoint): RoutePoint[] {
  const points = thin(course.points, STEP)
  const bank = points.map((point, i) => {
    const before = points[Math.max(0, i - 1)]
    const after = points[Math.min(points.length - 1, i + 1)]
    const length = Math.hypot(after.x - before.x, after.y - before.y) || 1
    let nx = -(after.y - before.y) / length
    let ny = (after.x - before.x) / length
    if (nx * (inward.x - point.x) + ny * (inward.y - point.y) < 0) {
      nx = -nx
      ny = -ny
    }
    const offset = point.half + BANK_GAP
    return { x: point.x + nx * offset, y: point.y + ny * offset }
  })
  return [course.land, ...bank.reverse()]
}

/** Vuelta: río abajo por el centro del cauce hasta la boca */
export function floatRoute(course: RiverCourse): RoutePoint[] {
  return [...thin(course.points, STEP).map(({ x, y }) => ({ x, y })), course.water]
}

/** Lo que queda de un recorrido visto desde `at`: se retoma por el punto más cercano */
export function fromNearest(route: RoutePoint[], at: RoutePoint): RoutePoint[] {
  let nearest = 0
  route.forEach((point, i) => {
    if (Math.hypot(point.x - at.x, point.y - at.y) < Math.hypot(route[nearest].x - at.x, route[nearest].y - at.y)) {
      nearest = i
    }
  })
  return route.slice(nearest)
}
