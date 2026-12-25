// Geometría pura del río del Hero (sin DOM ni WebGL, para poder testearla).
// El cauce es UNA sola polilínea en el sentido de la corriente:
//   boca del estanque → arroyo → día de hoy → ... → hace un año (borde izquierdo).
// Todas las coordenadas son píxeles CSS relativos al contenedor del Hero.

export interface Point {
  x: number
  y: number
}

export interface RiverVertex extends Point {
  /** Media anchura del agua en este vértice */
  half: number
}

export interface RiverPath {
  vertices: RiverVertex[]
  /** Distancia acumulada desde el nacimiento hasta cada vértice */
  lengths: number[]
  total: number
  /** Mar en el que desemboca (solo el río del móvil) */
  sea?: RiverSea
}

export interface RiverSea {
  /** Punto de la costa por el que entra el río, y distancia recorrida hasta él */
  x: number
  along: number
  /** Altura de la costa en cada abscisa: de ahí para abajo, agua */
  shore: (x: number) => number
  /** Píxeles que tarda en hacerse hondo; da escala a la playa y a las olas */
  slope: number
}

export interface RiverHit {
  /** Distancia al eje del cauce */
  distance: number
  /** Media anchura en el punto más cercano */
  half: number
  /** Punto más cercano del eje */
  x: number
  y: number
  /** Dirección unitaria de la corriente */
  flowX: number
  flowY: number
  /** Distancia recorrida desde el nacimiento hasta ese punto */
  along: number
}

export interface RiverDecoration extends Point {
  /** Distancia desde el nacimiento: marca cuándo le llega el agua */
  along: number
  /** `cattails` y `flowers` son la vegetación que crece con los commits */
  kind: 'rock' | 'grass' | 'reeds' | 'cattails' | 'flowers'
  size: number
  variant: number
  rotation: number
}

/** Cada píxel de arte del río ocupa 2 píxeles CSS: la misma densidad que el estanque */
export const RIVER_PIXEL = 2
/** Hasta cuántas medias anchuras desde el eje se pintan orillas */
export const RIVER_REACH = 2.2
/** Escala con la que la textura guarda la distancia al eje (2,55 medias anchuras caben en un byte) */
export const RIVER_RATIO_SCALE = 100
/** Escala del lado de la curva en el canal alfa: 128 es un tramo recto */
export const RIVER_BEND_SCALE = 120

const ARROYO_STEPS = 28

/** Media anchura del río según el ancho disponible: fino en móvil, caudaloso en monitor ancho */
export function riverHalfWidth(plotWidth: number): number {
  return Math.round(Math.max(8, Math.min(30, plotWidth / 85)))
}

/** Radio de giro mínimo del cauce, en medias anchuras: por debajo, el meandro se cierra sobre sí mismo */
export const RIVER_MIN_BEND = 3

/** Radio de curvatura más pequeño de una polilínea, midiendo a `window` píxeles a cada lado */
export function minBendRadius(points: Point[], window: number): number {
  let smallest = Infinity
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    let before = i
    let after = i
    const reach = (j: number) => Math.hypot(points[j].x - p.x, points[j].y - p.y)
    while (before > 0 && reach(before) < window) before--
    while (after < points.length - 1 && reach(after) < window) after++
    // En los extremos no hay tramo suficiente para medir
    if (reach(before) < window || reach(after) < window) continue
    const a = points[before]
    const b = points[after]
    const area = Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x))
    if (area < 1e-6) continue
    // Radio de la circunferencia que pasa por los tres puntos
    smallest = Math.min(smallest, (reach(before) * reach(after) * Math.hypot(b.x - a.x, b.y - a.y)) / (2 * area))
  }
  return smallest
}

/**
 * Suaviza los niveles de la gráfica para que el río haga meandros amplios: filtro gaussiano ligado a la
 * anchura del cauce que se va abriendo hasta respetar el radio mínimo. Los extremos no se mueven y, si no
 * basta con suavizar, se comprime la altura. Solo cambia el dibujo: los commits siguen siendo los reales.
 */
export function smoothRiverLevels(
  levels: number[],
  half: number,
  /** Píxeles entre un día y el siguiente */
  stepX: number,
  /** Píxeles por unidad de nivel */
  stepY: number
): number[] {
  const last = levels.length - 1
  if (last < 2 || half <= 0 || stepX <= 0) return levels

  // Prolongación simétrica respecto al extremo: el filtro deja el primer y el último día en su sitio
  const at = (i: number) => {
    if (i < 0) return 2 * levels[0] - levels[Math.min(last, -i)]
    if (i > last) return 2 * levels[last] - levels[Math.max(0, 2 * last - i)]
    return levels[i]
  }
  const blur = (sigma: number) => {
    const radius = Math.min(last, Math.ceil(sigma * 3))
    const kernel = Array.from({ length: radius * 2 + 1 }, (_, k) => Math.exp(-((k - radius) ** 2) / (2 * sigma * sigma)))
    const weight = kernel.reduce((sum, value) => sum + value, 0)
    return levels.map((_, i) =>
      Math.max(0, kernel.reduce((sum, value, k) => sum + value * at(i + k - radius), 0) / weight)
    )
  }
  const isWide = (values: number[]) =>
    minBendRadius(values.map((value, i) => ({ x: i * stepX, y: value * stepY })), half) >= half * RIVER_MIN_BEND

  let sigma = Math.max(0.5, (half * 2.5) / stepX)
  let smooth = blur(sigma)
  for (let i = 0; i < 5 && !isWide(smooth); i++) {
    sigma *= 1.15
    smooth = blur(sigma)
  }
  const today = smooth[last]
  for (let i = 0; i < 12 && !isWide(smooth); i++) {
    smooth = smooth.map((value) => today + (value - today) * 0.92)
  }
  return smooth
}

/** Completa una polilínea con la distancia recorrida hasta cada vértice */
export function measureRiver(vertices: RiverVertex[]): RiverPath {
  const lengths: number[] = []
  let total = 0
  vertices.forEach((v, i) => {
    if (i > 0) total += Math.hypot(v.x - vertices[i - 1].x, v.y - vertices[i - 1].y)
    lengths.push(total)
  })

  return { vertices, lengths, total }
}

/**
 * Une el tramo que baja del desagüe del estanque (curva de Bézier hasta el día de hoy) con la curva de
 * actividad recorrida hacia atrás. Sin desagüe (pantallas sin estanque) el río nace en el día de hoy.
 */
export function buildRiverPath(curve: Point[], half: number, mouth: RiverVertex | null): RiverPath {
  const vertices: RiverVertex[] = []
  const newestFirst = [...curve].reverse()
  const head = newestFirst[0]

  if (head && mouth) {
    // Sale recto hacia abajo, como el desagüe, y llega con la dirección de la gráfica, sin quiebro
    const next = newestFirst[Math.min(newestFirst.length - 1, 3)]
    const slope = Math.max(-0.6, Math.min(0.6, (next.y - head.y) / Math.max(1, head.x - next.x)))
    const drop = Math.max(60, head.y - mouth.y)
    const pull = Math.max(half * 3, Math.abs(mouth.x - head.x) * 0.9)
    // Se abre un poco hacia fuera antes de girar, para rodear las rocas y el arbusto de la escena
    const c1 = { x: mouth.x + half * 3, y: mouth.y + drop * 0.62 }
    const c2 = { x: head.x + pull, y: head.y - slope * pull }
    // El último paso se omite: ese punto ya es el primero de la curva
    for (let i = 0; i < ARROYO_STEPS; i++) {
      const t = i / ARROYO_STEPS
      const u = 1 - t
      vertices.push({
        x: u * u * u * mouth.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * head.x,
        y: u * u * u * mouth.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * head.y,
        half: mouth.half + (half - mouth.half) * t,
      })
    }
  }

  for (const point of newestFirst) vertices.push({ x: point.x, y: point.y, half })

  return measureRiver(vertices)
}

/**
 * Giro del cauce en cada vértice, de -1 a 1 (positivo = gira a la derecha en pantalla).
 * Se mide a una distancia fija a cada lado para que mande el meandro y no el ruido de cada día.
 */
export function riverTurns(path: RiverPath): number[] {
  const { vertices, lengths } = path
  const last = vertices.length - 1
  return vertices.map((v, i) => {
    const window = v.half * 1.8
    let before = i
    let after = i
    while (before > 0 && lengths[i] - lengths[before] < window) before--
    while (after < last && lengths[after] - lengths[i] < window) after++
    const ax = v.x - vertices[before].x
    const ay = v.y - vertices[before].y
    const bx = vertices[after].x - v.x
    const by = vertices[after].y - v.y
    const scale = Math.hypot(ax, ay) * Math.hypot(bx, by)
    if (scale === 0) return 0
    return Math.max(-1, Math.min(1, ((ax * by - ay * bx) / scale) * 1.5))
  })
}

/** Punto del cauce más cercano a (x, y), o null si el río no tiene al menos un tramo */
export function nearestOnRiver(path: RiverPath, x: number, y: number): RiverHit | null {
  let best: RiverHit | null = null
  for (let i = 1; i < path.vertices.length; i++) {
    const a = path.vertices[i - 1]
    const b = path.vertices[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    if (lengthSq === 0) continue
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lengthSq))
    const px = a.x + dx * t
    const py = a.y + dy * t
    const distance = Math.hypot(x - px, y - py)
    if (best && distance >= best.distance) continue
    const length = Math.sqrt(lengthSq)
    best = {
      distance,
      half: a.half + (b.half - a.half) * t,
      x: px,
      y: py,
      flowX: dx / length,
      flowY: dy / length,
      along: path.lengths[i - 1] + length * t,
    }
  }
  return best
}

/**
 * Textura que lee el shader: por cada píxel de arte cercano al cauce guarda
 *   R,G = distancia recorrida río abajo (16 bits), B = distancia al eje / media anchura (×100),
 *   A = lado de la curva: >128 orilla exterior (se erosiona), <128 interior (sedimenta), 0 = fuera del río.
 * Así la GPU anima la corriente siguiendo los meandros sin recalcular geometría en cada fotograma.
 */
export function buildRiverField(path: RiverPath, width: number, height: number, bays: RiverBay[] = []) {
  const cols = Math.max(1, Math.ceil(width / RIVER_PIXEL))
  const rows = Math.max(1, Math.ceil(height / RIVER_PIXEL))
  const data = new Uint8Array(cols * rows * 4)
  const nearest = new Float32Array(cols * rows).fill(Infinity)
  const turns = riverTurns(path)

  for (let i = 1; i < path.vertices.length; i++) {
    const a = path.vertices[i - 1]
    const b = path.vertices[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    if (lengthSq === 0) continue
    const segmentLength = Math.sqrt(lengthSq)
    const pad = Math.max(a.half, b.half) * RIVER_REACH

    const fromCol = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad) / RIVER_PIXEL))
    const toCol = Math.min(cols - 1, Math.ceil((Math.max(a.x, b.x) + pad) / RIVER_PIXEL))
    const fromRow = Math.max(0, Math.floor((Math.min(a.y, b.y) - pad) / RIVER_PIXEL))
    const toRow = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + pad) / RIVER_PIXEL))

    for (let row = fromRow; row <= toRow; row++) {
      const y = (row + 0.5) * RIVER_PIXEL
      for (let col = fromCol; col <= toCol; col++) {
        const x = (col + 0.5) * RIVER_PIXEL
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / lengthSq))
        // Bucle más caliente del río: Math.hypot aquí multiplica el tiempo y daría un tirón al redimensionar
        const offX = x - a.x - dx * t
        const offY = y - a.y - dy * t
        const distanceSq = offX * offX + offY * offY
        if (distanceSq > pad * pad) continue
        const ratio = Math.sqrt(distanceSq) / (a.half + (b.half - a.half) * t)
        const index = row * cols + col
        if (ratio > RIVER_REACH || ratio >= nearest[index]) continue
        nearest[index] = ratio

        const along = Math.min(65535, Math.round((path.lengths[i - 1] + segmentLength * t) / RIVER_PIXEL))
        data[index * 4] = along >> 8
        data[index * 4 + 1] = along & 255
        data[index * 4 + 2] = Math.min(255, Math.round(ratio * RIVER_RATIO_SCALE))
        // Al girar a la derecha, la orilla exterior es la izquierda (y al revés)
        const side = Math.sign(dx * (y - a.y) - dy * (x - a.x))
        const turn = turns[i - 1] + (turns[i] - turns[i - 1]) * t
        data[index * 4 + 3] = 128 + Math.round(-turn * side * RIVER_BEND_SCALE)
      }
    }
  }

  if (path.sea) pourSea(path.sea, data, nearest, cols, rows)
  for (const bay of bays) pourBay(path, bay, data, nearest, cols, rows)
  return { data, cols, rows }
}

/** Añade el mar al campo del río, redondeando las dos esquinas de la desembocadura */
function pourSea(sea: RiverSea, data: Uint8Array, nearest: Float32Array, cols: number, rows: number) {
  const BLEND = 0.7
  for (let col = 0; col < cols; col++) {
    const x = (col + 0.5) * RIVER_PIXEL
    const shore = sea.shore(x)
    const from = Math.max(0, Math.floor((shore - sea.slope * (RIVER_REACH - 1)) / RIVER_PIXEL))
    for (let row = from; row < rows; row++) {
      const y = (row + 0.5) * RIVER_PIXEL
      const index = row * cols + col
      const river = nearest[index]
      const open = Math.max(0, 1 + (shore - y) / sea.slope)
      if (open > RIVER_REACH) continue
      const near = Math.max(0, BLEND - Math.abs(river - open)) / BLEND
      const ratio = Math.max(0, Math.min(river, open) - (near * near * BLEND) / 4)
      // Se llena en abanico desde la desembocadura
      if (y > shore || open < river) {
        const reach = Math.hypot((x - sea.x) * 0.8, Math.max(0, y - shore))
        const along = Math.min(65535, Math.round((sea.along + reach) / RIVER_PIXEL))
        data[index * 4] = along >> 8
        data[index * 4 + 1] = along & 255
        data[index * 4 + 3] = 128
      }
      data[index * 4 + 2] = Math.min(255, Math.round(ratio * RIVER_RATIO_SCALE))
    }
  }
}

/** Remanso: el río se ensancha hacia un lado y forma una poza tranquila con su misma agua y su misma orilla */
export interface RiverBay {
  left: number
  top: number
  width: number
  height: number
}

/** Media anchura del paso entre el remanso y el cauce */
const BAY_NECK = 42

/** Distancia hacia dentro de la orilla de un remanso: negativa en tierra */
function insideBay(x: number, y: number, bay: RiverBay): number {
  const [hw, hh] = [bay.width / 2, bay.height / 2]
  const radius = Math.min(hw, hh) * 0.8
  const qx = Math.abs(x - bay.left - hw) - hw + radius
  const qy = Math.abs(y - bay.top - hh) - hh + radius
  return radius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
}

/** Añade un remanso al campo del río: el agua entra por el punto del cauce más cercano */
function pourBay(path: RiverPath, bay: RiverBay, data: Uint8Array, nearest: Float32Array, cols: number, rows: number) {
  const center = { x: bay.left + bay.width / 2, y: bay.top + bay.height / 2 }
  const mouth = nearestOnRiver(path, center.x, center.y)
  if (!mouth) return
  const BLEND = 0.7
  // El paso es más ancho que un río fino: se queda corto para no morder la orilla de enfrente
  const away = Math.hypot(mouth.x - center.x, mouth.y - center.y) || 1
  const part = Math.max(0, 1 - Math.max(0, BAY_NECK - mouth.half * 0.7) / away)
  const [toX, toY] = [(mouth.x - center.x) * part, (mouth.y - center.y) * part]
  const lengthSq = toX * toX + toY * toY || 1
  const pad = mouth.half * RIVER_REACH
  const fromCol = Math.max(0, Math.floor((Math.min(bay.left, mouth.x - BAY_NECK) - pad) / RIVER_PIXEL))
  const toCol = Math.min(cols - 1, Math.ceil((Math.max(bay.left + bay.width, mouth.x + BAY_NECK) + pad) / RIVER_PIXEL))
  const fromRow = Math.max(0, Math.floor((Math.min(bay.top, mouth.y - BAY_NECK) - pad) / RIVER_PIXEL))
  const toRow = Math.min(rows - 1, Math.ceil((Math.max(bay.top + bay.height, mouth.y + BAY_NECK) + pad) / RIVER_PIXEL))
  for (let row = fromRow; row <= toRow; row++) {
    const y = (row + 0.5) * RIVER_PIXEL
    for (let col = fromCol; col <= toCol; col++) {
      const x = (col + 0.5) * RIVER_PIXEL
      const t = Math.max(0, Math.min(1, ((x - center.x) * toX + (y - center.y) * toY) / lengthSq))
      const neck = BAY_NECK - Math.hypot(x - center.x - toX * t, y - center.y - toY * t)
      const open = Math.max(0, 1 - Math.max(insideBay(x, y, bay), neck) / mouth.half)
      if (open > RIVER_REACH) continue
      const index = row * cols + col
      const river = nearest[index]
      const near = Math.max(0, BLEND - Math.abs(river - open)) / BLEND
      const ratio = Math.max(0, Math.min(river, open) - (near * near * BLEND) / 4)
      if (open < river) {
        // Agua casi parada: la corriente solo se nota cerca del cauce
        const along = Math.min(65535, Math.round((mouth.along + Math.hypot(x - mouth.x, y - mouth.y) * 0.6) / RIVER_PIXEL))
        data[index * 4] = along >> 8
        data[index * 4 + 1] = along & 255
        data[index * 4 + 3] = 128
      }
      nearest[index] = ratio
      data[index * 4 + 2] = Math.min(255, Math.round(ratio * RIVER_RATIO_SCALE))
    }
  }
}

/** Quita de la ribera lo que quedaría en medio de los remansos y les pone sus propias piedras, juncos y flores */
export function frameRiverBays(path: RiverPath, bays: RiverBay[], decorations: RiverDecoration[]): RiverDecoration[] {
  if (bays.length === 0) return decorations
  const mouths = bays.map((bay) => nearestOnRiver(path, bay.left + bay.width / 2, bay.top + bay.height / 2))
  const isMouth = (x: number, y: number, i: number) => {
    const mouth = mouths[i]
    if (!mouth) return false
    const [dx, dy] = [bays[i].left + bays[i].width / 2 - mouth.x, bays[i].top + bays[i].height / 2 - mouth.y]
    const length = Math.hypot(dx, dy) || 1
    const inland = ((x - mouth.x) * dx + (y - mouth.y) * dy) / length
    return inland > 0 && Math.abs((x - mouth.x) * dy - (y - mouth.y) * dx) / length < BAY_NECK + 8 && inland < length
  }
  const kept = decorations.filter((d) => !bays.some((bay, i) => insideBay(d.x, d.y, bay) > -16 || isMouth(d.x, d.y, i)))
  bays.forEach((bay, i) => {
    const random = seededRandom(31 + i * 17)
    const [cx, cy] = [bay.left + bay.width / 2, bay.top + bay.height / 2]
    const half = mouths[i]?.half ?? 20
    const STEPS = 30
    let run = 0
    for (let step = 0; step < STEPS; step++) {
      const [roll, runRoll, sizeRoll, variantRoll, offsetRoll] = Array.from({ length: 5 }, random)
      if (run <= 0 && runRoll < 0.42) run = 2 + Math.floor(sizeRoll * 4)
      run -= 1
      const angle = ((step + offsetRoll * 0.5) / STEPS) * Math.PI * 2
      const [dx, dy] = [Math.cos(angle) * (bay.width / bay.height), Math.sin(angle)]
      const length = Math.hypot(dx, dy)
      const kind: RiverDecoration['kind'] | null = run > 0 ? 'rock' : roll < 0.2 ? 'cattails' : roll < 0.34 ? 'flowers' : roll < 0.4 ? 'reeds' : null
      if (!kind) continue
      const offset = kind === 'rock' ? 2 + offsetRoll * 4 : half * 0.4 + 6
      let reach = 0
      while (insideBay(cx + (dx / length) * reach, cy + (dy / length) * reach, bay) > -offset) reach += 2
      const [x, y] = [cx + (dx / length) * reach, cy + (dy / length) * reach]
      const hit = nearestOnRiver(path, x, y)
      if (isMouth(x, y, i) || (hit && hit.distance < hit.half * 1.05)) continue
      kept.push({
        kind, x, y, along: hit?.along ?? 0,
        size: kind === 'rock' ? 22 + sizeRoll * 14 : kind === 'flowers' ? 28 : 38,
        variant: Math.floor(variantRoll * 6),
        rotation: kind === 'rock' ? Math.floor(roll * 4) * (Math.PI / 2) : (roll - 0.2) * 0.8,
      })
    }
  })
  return kept
}

/** ¿Está ya en la playa o en el mar? Ahí no van las piedras ni las matas de la ribera */
const isSeaside = ({ sea }: RiverPath, x: number, y: number) => Boolean(sea && y > sea.shore(x) - sea.slope * 0.55)

/**
 * Distancia vertical a la que un rótulo de ancho `width` centrado en `points[index]` queda por debajo
 * del agua: en los tramos en pendiente, la orilla baja más que en los llanos.
 */
export function labelDrop(points: Point[], index: number, half: number, width: number): number {
  const center = points[index]
  let bottom = center.y + half
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    if (Math.abs(p.x - center.x) > width / 2) continue
    const previous = points[i - 1]
    const slope = (p.y - previous.y) / Math.max(1, Math.abs(p.x - previous.x))
    bottom = Math.max(bottom, p.y + half * Math.hypot(1, slope))
  }
  return bottom - center.y
}

/** Boca por la que se entra al agua desde el prado, siempre en la orilla de arriba */
export interface RiverMouth {
  /** Distancia desde el nacimiento */
  along: number
  /** Punto del eje y de la orilla */
  x: number
  y: number
  shoreX: number
  shoreY: number
  /** Normal unitaria tierra adentro */
  normalX: number
  normalY: number
  half: number
  /** Media longitud de orilla abierta */
  reach: number
}

/** Sitúa la boca en el tramo que pasa por debajo de `x`, o null si el río no llega hasta ahí */
export function findRiverMouth(path: RiverPath, x: number, reach: number): RiverMouth | null {
  const { vertices } = path
  let index = -1
  vertices.forEach((v, i) => {
    if (index < 0 || Math.abs(v.x - x) < Math.abs(vertices[index].x - x)) index = i
  })
  if (index < 0 || Math.abs(vertices[index].x - x) > reach) return null
  return openMouth(path, index, reach)
}

/** Abre la boca en la orilla que mira a `inland`, a la altura que le queda más cerca */
export function mouthFacing(path: RiverPath, inland: Point, reach: number): RiverMouth | null {
  const { vertices } = path
  if (vertices.length < 2) return null
  let index = 0
  vertices.forEach((v, i) => {
    const best = vertices[index]
    if (Math.hypot(v.x - inland.x, v.y - inland.y) < Math.hypot(best.x - inland.x, best.y - inland.y)) index = i
  })
  return openMouth(path, index, reach, inland)
}

/** Boca en un vértice del cauce: hacia arriba o, si se da, hacia `inland` */
function openMouth({ vertices, lengths }: RiverPath, index: number, reach: number, inland?: Point): RiverMouth | null {
  // Tangente medida en toda la boca: un día suelto no debe torcerla
  let before = index
  let after = index
  while (before > 0 && lengths[index] - lengths[before] < reach * 0.6) before--
  while (after < vertices.length - 1 && lengths[after] - lengths[index] < reach * 0.6) after++
  const dx = vertices[after].x - vertices[before].x
  const dy = vertices[after].y - vertices[before].y
  const length = Math.hypot(dx, dy)
  if (length === 0) return null
  const v = vertices[index]
  const flip = (inland ? dy * (inland.x - v.x) - dx * (inland.y - v.y) : dx) > 0 ? 1 : -1
  const normalX = (dy / length) * flip
  const normalY = (-dx / length) * flip
  return {
    along: lengths[index],
    x: v.x,
    y: v.y,
    shoreX: v.x + normalX * v.half,
    shoreY: v.y + normalY * v.half,
    normalX,
    normalY,
    half: v.half,
    reach,
  }
}

/** Despeja la boca y la enmarca con piedras y matas a cada lado, de mayor a menor hacia fuera */
export function frameRiverMouth(path: RiverPath, mouth: RiverMouth, decorations: RiverDecoration[]): RiverDecoration[] {
  const kept = decorations.filter((d) => {
    const inland = (d.x - mouth.x) * mouth.normalX + (d.y - mouth.y) * mouth.normalY > 0
    return !inland || Math.abs(d.along - mouth.along) > mouth.reach * 1.75
  })
  // [desvío a lo largo en bocas, distancia al eje en medias anchuras, tipo, tamaño en medias anchuras, variante]
  const frame: [number, number, RiverDecoration['kind'], number, number][] = [
    [-1.12, 1.2, 'rock', 1.5, 0], [-1.42, 1.42, 'rock', 1.05, 3], [-1.2, 1.72, 'cattails', 1.9, 1], [-1.62, 1.12, 'rock', 1.35, 2],
    [1.08, 1.32, 'rock', 1.2, 4], [1.3, 1.1, 'rock', 1.6, 1], [1.46, 1.62, 'grass', 1.5, 0], [1.66, 1.3, 'cattails', 1.7, 2],
  ]
  for (const [shift, offset, kind, size, variant] of frame) {
    const along = mouth.along + shift * mouth.reach
    const i = path.lengths.findIndex((length) => length >= along)
    if (i < 1) continue
    const a = path.vertices[i - 1]
    const b = path.vertices[i]
    const span = path.lengths[i] - path.lengths[i - 1] || 1
    const t = (along - path.lengths[i - 1]) / span
    const flip = (b.y - a.y) * mouth.normalX - (b.x - a.x) * mouth.normalY >= 0 ? 1 : -1
    kept.push({
      kind,
      x: a.x + (b.x - a.x) * t + ((b.y - a.y) / span) * flip * offset * a.half,
      y: a.y + (b.y - a.y) * t - ((b.x - a.x) / span) * flip * offset * a.half,
      along,
      size: size * a.half,
      variant,
      rotation: 0,
    })
  }
  return kept
}

/** Generador pseudoaleatorio con semilla: las piedras no cambian de sitio al redimensionar o repintar */
function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Círculo que debe quedar despejado (rótulos de la gráfica) */
export interface RiverClearing extends Point {
  radius: number
}

/** Piedras (en grupos), hierba y juncos repartidos por las dos orillas */
export function placeRiverDecorations(
  path: RiverPath,
  clearings: RiverClearing[] = [],
  seed = 7
): RiverDecoration[] {
  const random = seededRandom(seed)
  const decorations: RiverDecoration[] = []
  const STEP = 15
  const turns = riverTurns(path)
  let segment = 1
  let patch = 0

  for (let along = 0; along < path.total; along += STEP) {
    while (segment < path.vertices.length - 1 && path.lengths[segment] < along) segment++
    const a = path.vertices[segment - 1]
    const b = path.vertices[segment]
    const span = path.lengths[segment] - path.lengths[segment - 1]
    if (!span) continue
    const t = (along - path.lengths[segment - 1]) / span
    const half = a.half + (b.half - a.half) * t
    const normalX = -(b.y - a.y) / span
    const normalY = (b.x - a.x) / span

    const patchRoll = random()
    const patchSize = random()
    // Las piedras salen a rachas: tramos pedregosos y tramos de arena limpia
    if (patch <= 0 && patchRoll < 0.16) patch = 3 + Math.floor(patchSize * 7)
    patch -= 1

    for (const side of [1, -1]) {
      // Siempre se gastan los mismos números por paso: si el cauce se mueve unos píxeles al volver a
      // medir la página, cada piedra sigue en su sitio en vez de barajarse todas
      const [roll, offsetRoll, sizeRoll, variantRoll, turnRoll] = Array.from({ length: 5 }, random)
      let kind: RiverDecoration['kind'] | null = null
      if (patch > 0 ? roll < 0.72 : roll < 0.1) kind = 'rock'
      else if (roll > 0.975) kind = 'reeds'
      else if (roll > 0.945) kind = 'grass'
      if (!kind) continue

      const offset = half * (kind === 'rock' ? 1.05 + offsetRoll * 0.22 : 1.35 + offsetRoll * 0.2)
      const x = a.x + (b.x - a.x) * t + normalX * offset * side
      const y = a.y + (b.y - a.y) * t + normalY * offset * side

      // En las curvas cerradas la orilla de un tramo cae sobre el agua de otro: ahí no va nada
      const hit = nearestOnRiver(path, x, y)
      if (hit && hit.distance < hit.half * 0.92) continue
      if (isSeaside(path, x, y) || clearings.some((c) => Math.hypot(x - c.x, y - c.y) < c.radius)) continue

      const size = kind === 'rock' ? half * (1.35 + sizeRoll * 0.3) : half * (1.1 + sizeRoll * 0.5)
      // Al girar, la orilla interior se acorta y las piedras se amontonarían: ahí van más separadas
      const inside = Math.max(0, (turns[segment - 1] + (turns[segment] - turns[segment - 1]) * t) * side)
      const gap = 0.34 + Math.min(1, inside * 2) * 0.4
      if (decorations.some((d) => Math.hypot(x - d.x, y - d.y) < (size + d.size) * gap)) continue

      decorations.push({
        kind,
        x,
        y,
        along,
        size,
        variant: Math.floor(variantRoll * 6),
        rotation: kind === 'rock' ? Math.floor(turnRoll * 4) * (Math.PI / 2) : (turnRoll - 0.5) * 0.5,
      })
    }
  }

  return decorations
}

/** Separación entre los sitios donde puede brotar una mata */
const BLOOM_STEP = 22

/**
 * Juncos y flores en la orilla de abajo: cuantos más commits tenga un tramo (`lushAt`, de 0 a 1),
 * más tupida y más ancha es la franja. Con semilla propia, para no mover las piedras.
 */
export function placeRiverBloom(
  path: RiverPath,
  lushAt: (x: number) => number,
  clearings: RiverClearing[] = [],
  seed = 11
): RiverDecoration[] {
  const random = seededRandom(seed)
  const bloom: RiverDecoration[] = []
  let segment = 1

  for (let along = 0; along < path.total; along += BLOOM_STEP) {
    while (segment < path.vertices.length - 1 && path.lengths[segment] < along) segment++
    const a = path.vertices[segment - 1]
    const b = path.vertices[segment]
    const span = path.lengths[segment] - path.lengths[segment - 1]
    if (!span) continue
    const t = (along - path.lengths[segment - 1]) / span
    const half = a.half + (b.half - a.half) * t
    const centerX = a.x + (b.x - a.x) * t
    const centerY = a.y + (b.y - a.y) * t

    const [roll, offsetRoll, kindRoll, variantRoll, jitterRoll, turnRoll] = Array.from({ length: 6 }, random)
    const lush = Math.max(0, Math.min(1, lushAt(centerX)))
    if (roll >= lush * 0.75) continue

    // La normal que apunta hacia abajo en pantalla, corra el agua hacia donde corra
    const flip = b.x - a.x < 0 ? -1 : 1
    const offset = half * (1.6 + offsetRoll * (0.6 + lush * 1.6))
    const x = centerX - ((b.y - a.y) / span) * flip * offset + (jitterRoll - 0.5) * BLOOM_STEP
    const y = centerY + (Math.abs(b.x - a.x) / span) * offset

    const hit = nearestOnRiver(path, x, y)
    if (hit && hit.distance < hit.half * 1.3) continue
    if (isSeaside(path, x, y) || clearings.some((c) => Math.hypot(x - c.x, y - c.y) < c.radius)) continue

    const kind = kindRoll < 0.45 ? 'cattails' : 'flowers'
    const size = Math.round(half * (kind === 'cattails' ? 2 : 1.5))
    if (bloom.some((d) => Math.hypot(x - d.x, y - d.y) < (size + d.size) * 0.3)) continue

    bloom.push({ kind, x, y, along, size, variant: Math.floor(variantRoll * 4), rotation: (turnRoll - 0.5) * 0.4 })
  }

  return bloom
}

export interface AxisPoint {
  x: number
  y: number
  half: number
  flowX: number
  flowY: number
}

/** Punto del eje a una distancia dada del nacimiento, o null si está fuera del cauce */
export function pointAlong(path: RiverPath, along: number): AxisPoint | null {
  if (path.vertices.length < 2 || along < 0 || along > path.total) return null
  let low = 1
  let high = path.vertices.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (path.lengths[middle] < along) low = middle + 1
    else high = middle
  }
  const a = path.vertices[low - 1]
  const b = path.vertices[low]
  const span = path.lengths[low] - path.lengths[low - 1]
  if (span <= 0) return null
  const t = (along - path.lengths[low - 1]) / span
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    half: a.half + (b.half - a.half) * t,
    flowX: (b.x - a.x) / span,
    flowY: (b.y - a.y) / span,
  }
}
