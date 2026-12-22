// Trazado del río vertical del móvil y camino de la familia de patos. Módulo puro (sin DOM).
// Coordenadas en píxeles CSS relativas al Hero, que en el móvil ocupa varias pantallas de alto.

import { measureRiver, type Point, type RiverPath, type RiverVertex } from './river-geometry'
import { POND_OUTLET } from './pond-shader'

/** Por debajo de este ancho la portada es el recorrido río abajo; coincide con `lg` de Tailwind */
export const JOURNEY_MAX_WIDTH = 1023

export type Side = 'left' | 'right'

export interface JourneyLayout {
  /** Alto total del Hero */
  height: number
  /** Columna centrada por la que serpentea el río */
  column: { left: number; width: number }
  pond: { left: number; top: number; width: number }
  /** Tramo del texto de presentación: el río lo rodea por la derecha */
  intro: { top: number; bottom: number }
  /** Caja del nombre: ahí no crecen plantas */
  title: { left: number; top: number; width: number; height: number }
  /** Caja de la biografía, por lo mismo */
  bio?: { left: number; top: number; width: number; height: number }
  /** Pozas de proyecto: el río pasa por el lado contrario */
  stops: { side: Side; top: number; bottom: number }[]
  /** Hueco del prado del nido, siempre a la izquierda */
  nest: { top: number; height: number }
  /** Pie de página: el río desemboca ahí */
  sea?: { top: number }
}

/** De la arena seca al agua, desde lo alto del pie */
const SHORE_DROP = 46
/** Píxeles que tarda el mar en hacerse hondo */
const SEA_SLOPE = 64
/** El cauce sigue por debajo de la página para que el frente del agua cubra todo el mar */
const SEA_DEPTH = 420

/** Media anchura del río: en el móvil es más caudaloso que en la gráfica, porque manda en la escena */
export const JOURNEY_HALF = 19
/** Distancia del eje al borde de la columna: la orilla roza el borde de la pantalla */
const EDGE = 34
const STEP = 8

const ease = (t: number) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2

/**
 * El río cruza de un lado a otro en el hueco entre dos tablones, pero apura un trozo de cada uno para
 * que la curva sea ancha. Aquí se decide cuánto: lo justo para no meterse por debajo de la madera.
 */
function holds(boxes: { top: number; bottom: number }[]): Point[][] {
  const gap = (i: number) => (i < 0 || i + 1 >= boxes.length ? Infinity : boxes[i + 1].top - boxes[i].bottom)
  const reach = boxes.map((box, i) => Math.min((box.bottom - box.top) / 2, 0.8 * Math.min(gap(i - 1), gap(i))))
  const inset = (i: number, other: number, space: number) =>
    Math.max(0, Math.min(reach[i], space === Infinity ? Infinity : 0.45 * (reach[other] + space)))
  return boxes.map((box, i) => [
    { x: 0, y: box.top + inset(i, i - 1, gap(i - 1)) },
    { x: 0, y: box.bottom - inset(i, i + 1, gap(i)) },
  ])
}

/** Puntos por los que tiene que pasar el eje, de arriba abajo */
export function journeyWaypoints(layout: JourneyLayout): Point[] {
  const right = layout.column.left + layout.column.width - EDGE
  const left = layout.column.left + EDGE
  const { pond, intro, stops, nest, height } = layout
  const mouth = { x: pond.left + pond.width * POND_OUTLET.u, y: pond.top + pond.width * 0.8 * POND_OUTLET.v }
  const points: Point[] = [
    mouth,
    { x: right, y: Math.max(mouth.y + 130, intro.top + 40) },
    { x: right, y: intro.bottom },
    ...holds(stops).flatMap((pair, i) => pair.map(({ y }) => ({ x: stops[i].side === 'left' ? right : left, y }))),
    // El prado ocupa casi todo el ancho: el agua tiene que haber cruzado ya cuando empieza
    { x: right, y: nest.top + nest.height * 0.1 },
    { x: right, y: height + (layout.sea ? SEA_DEPTH : 60) },
  ]
  // Siempre hacia abajo: sin esto, un texto más alto de lo previsto haría retroceder el agua
  return points.filter((point, i) => i === 0 || point.y > Math.max(...points.slice(0, i).map((p) => p.y)))
}

export function buildJourneyPath(layout: JourneyLayout): RiverPath {
  const points = journeyWaypoints(layout)
  const start = points[0].y
  const mouthHalf = layout.pond.width * POND_OUTLET.half
  const vertices: RiverVertex[] = []
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    for (let y = a.y; y < b.y; y += STEP) {
      const since = y - start
      // Un vaivén suave para que los tramos largos no parezcan un canal
      const wobble = Math.sin(since / 58) * 5 * Math.min(1, since / 160)
      vertices.push({
        x: a.x + (b.x - a.x) * ease((y - a.y) / (b.y - a.y)) + wobble,
        y,
        half: mouthHalf + (JOURNEY_HALF - mouthHalf) * Math.min(1, since / 110),
      })
    }
  }
  const path = measureRiver(vertices)
  if (!layout.sea) return path
  const coast = layout.sea.top + SHORE_DROP
  const shore = (x: number) => coast + Math.sin(x / 61) * 7 + Math.sin(x / 23 + 2) * 3
  const along = alongAtY(path, coast)
  return { ...path, sea: { x: axisXAt(path, coast), along, shore, slope: SEA_SLOPE } }
}

/** Distancia recorrida cuando el cauce pasa por la altura `y` (el eje siempre baja) */
export function alongAtY(path: RiverPath, y: number): number {
  const { vertices, lengths } = path
  if (vertices.length < 2 || y <= vertices[0].y) return 0
  let low = 1
  let high = vertices.length - 1
  if (y >= vertices[high].y) return path.total
  while (low < high) {
    const middle = (low + high) >> 1
    if (vertices[middle].y < y) low = middle + 1
    else high = middle
  }
  const [a, b] = [vertices[low - 1], vertices[low]]
  return lengths[low - 1] + ((y - a.y) / Math.max(1e-6, b.y - a.y)) * (lengths[low] - lengths[low - 1])
}

/** Abscisa del eje del río a la altura `y` */
export function axisXAt({ vertices }: RiverPath, y: number): number {
  let low = 0
  let high = vertices.length - 1
  if (y <= vertices[low].y) return vertices[low].x
  if (y >= vertices[high].y) return vertices[high].x
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (vertices[middle].y <= y) low = middle
    else high = middle
  }
  const [a, b] = [vertices[low], vertices[high]]
  return a.x + ((b.x - a.x) * (y - a.y)) / Math.max(1e-6, b.y - a.y)
}

/** Prado del final: lo más grande que cabe a la izquierda del río */
export function nestMeadow(layout: JourneyLayout) {
  const { column, nest } = layout
  const width = Math.min(300, column.width - EDGE - JOURNEY_HALF * 1.2)
  const height = (width * 170) / 220
  return { x: column.left + width / 2, y: nest.top + nest.height / 2, width, height }
}

export interface FamilyRoute {
  path: RiverPath
  /** Solo la parte de agua, que siempre baja: de una altura se saca la distancia */
  swim: RiverPath
  /** Hasta aquí se nada; después, tierra firme */
  shore: number
  /** Centro y radios de la vuelta que dan en el estanque mientras no se baja */
  pond: { x: number; y: number; radiusX: number; radiusY: number }
  /** Altura a la que dejan el río */
  landY: number
  /** Dónde se acomoda cada cría alrededor del nido */
  beds: Point[]
}

/** Estanque → desagüe → río → prado → nido */
export function buildFamilyRoute(layout: JourneyLayout, river: RiverPath): FamilyRoute {
  const { pond } = layout
  const pondHeight = pond.width * 0.8
  const at = (u: number, v: number) => ({ x: pond.left + pond.width * u, y: pond.top + pondHeight * v })
  const meadow = nestMeadow(layout)
  const onMeadow = (u: number, v: number) => ({
    x: meadow.x + (u / 220 - 0.5) * meadow.width,
    y: meadow.y + (v / 170 - 0.5) * meadow.height,
  })
  const landY = onMeadow(0, 118).y

  const start = at(0.52, 0.56)
  const mouth = river.vertices[0]
  // De la cuenca al desagüe por el centro del agua
  const lead = Array.from({ length: 12 }, (_, i) => {
    const t = i / 12
    const u = 1 - t
    const bend = at(0.74, 0.62)
    return {
      x: u * u * start.x + 2 * u * t * bend.x + t * t * mouth.x,
      y: u * u * start.y + 2 * u * t * bend.y + t * t * mouth.y,
      half: JOURNEY_HALF,
    }
  })
  const swim = [...lead, ...river.vertices.filter((v) => v.y <= landY)]
  const last = swim[swim.length - 1]
  const nest = onMeadow(80, 74)
  const door = onMeadow(150, 112)
  const walk = [
    ...Array.from({ length: 8 }, (_, i) => ({ x: last.x + ((door.x - last.x) * (i + 1)) / 8, y: last.y + ((door.y - last.y) * (i + 1)) / 8 })),
    ...Array.from({ length: 8 }, (_, i) => ({ x: door.x + ((nest.x - door.x) * (i + 1)) / 8, y: door.y + ((nest.y - door.y) * (i + 1)) / 8 })),
  ].map((point) => ({ ...point, half: JOURNEY_HALF }))
  const path = measureRiver([...swim, ...walk])

  return {
    path,
    swim: measureRiver(swim),
    // La orilla queda a una anchura de agua del eje
    shore: path.lengths[swim.length - 1] + JOURNEY_HALF * 0.8,
    pond: { ...start, radiusX: pond.width * 0.17, radiusY: pondHeight * 0.12 },
    landY,
    beds: [onMeadow(112, 92), onMeadow(88, 106), onMeadow(120, 66)],
  }
}
