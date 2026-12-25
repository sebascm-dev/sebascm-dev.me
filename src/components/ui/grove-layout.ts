// Dónde van las pozas de proyecto en el césped del escritorio. El cauce cambia con la actividad, y el texto
// y el estanque con la ventana, así que el sitio se busca cada vez sobre lo que haya. Módulo puro.
// Coordenadas en píxeles CSS relativas al Hero.

import type { Box, GroveSpot } from './grove'
import type { GroveKind, GroveTheme } from './grove-theme'
import { SIGN_HEIGHT } from './RiverSign'
import { measureRiver, mouthFacing, nearestOnRiver, RIVER_PIXEL, type RiverClearing, type RiverPath } from './river-geometry'

export interface GroveSpace {
  width: number
  height: number
  /** Líneas de texto de la presentación, por su ancho real */
  texts: Box[]
  pond: Box
  /** Sin río (no hay datos o no hay WebGL), null */
  path: RiverPath | null
  /** Rótulos de la gráfica */
  labels: RiverClearing[]
}

export interface GrovePlacement extends GroveSpot {
  pool: Box
  kind: GroveKind
}

/** Un proyecto por colocar: su sitio y lo que mide el tablón con su nombre */
export interface GroveOrder extends GroveKind {
  sign: number
}

/** Todo lo que ocupa un sitio: captura, tablón y, si lo tiene, su remanso */
export function groveBox({ pool, text, bay = pool }: GrovePlacement): Box {
  const boxes = [pool, text, bay]
  const [left, top] = [Math.min(...boxes.map((box) => box.left)), Math.min(...boxes.map((box) => box.top))]
  return {
    left,
    top,
    width: Math.max(...boxes.map((box) => box.left + box.width)) - left,
    height: Math.max(...boxes.map((box) => box.top + box.height)) - top,
  }
}

/** Solo los últimos: más llenarían el césped y le quitarían aire a la presentación */
export const MAX_GROVES = 3

interface Frame {
  aspect: number
  /** Lo que ocupa alrededor de la captura (px) */
  x: number
  top: number
  bottom: number
  /** Del borde de la captura al tablón: por arriba en el agua, por abajo en la hierba */
  sign: number
  /** Agua que rodea la captura; sin ella, va en tierra */
  water?: { x: number; y: number }
  /** Distancia a la que le gusta estar de la orilla del río, desde su agua o desde la captura */
  shore: number
}
const FRAMES: Record<GroveTheme, Frame> = {
  slab: { aspect: 1.6, x: 48, top: 38, bottom: 8, sign: 28, shore: 104 },
  raft: { aspect: 1.6, x: 62, top: 72, bottom: 30, sign: -44, water: { x: 36, y: 25 }, shore: -4 },
  blanket: { aspect: 1.6, x: 46, top: 26, bottom: 8, sign: 24, shore: 92 },
}
/** Lo mismo, recogido, para ventanas bajas: el tablón pisa la orilla o el borde de la manta */
const SNUG: Record<GroveTheme, Frame> = {
  slab: { aspect: 1.75, x: 34, top: 26, bottom: 0, sign: 14, shore: 46 },
  raft: { aspect: 1.75, x: 42, top: 44, bottom: 14, sign: -17, water: { x: 26, y: 15 }, shore: -6 },
  blanket: { aspect: 1.75, x: 30, top: 18, bottom: 0, sign: 8, shore: 72 },
}
/** El último proyecto es el más grande; los demás van algo menores, para que no parezcan una fila */
const RANK = [1, 0.93, 0.87]
/** Anchos de captura del primero que se prueban, de mayor a menor, y el mínimo de los demás */
const SIZES = [
  ...[214, 200, 186, 172, 158, 144].map((width) => ({ width, frames: FRAMES })),
  ...[158, 144, 132, 120, 108, 98].map((width) => ({ width, frames: SNUG })),
]
const LEAST = 96

/** Lado de la rejilla en la que se busca */
const CELL = 12
const TEXT_AIR = 22
/** Lo que una poza puede subir por encima del final del nombre: más arriba competiría con él */
const TITLE_SLACK = 24
/** Lo más lejos del cauce que puede quedar el agua de un remanso: el paso cubre ese hueco */
const MAX_GAP = 44
/** Hueco que se busca entre dos sitios: cada uno es un rincón distinto de la escena */
const APART = 160
/** Media longitud de la playa a la que baja la senda */
const BEACH_REACH = 56
/** Lo que hay que dejar entre el tablón y el agua para que la playa se vea */
const BEACH_ROOM = 34
/** Sitios que se puntúan como mucho por formato: en pantallas grandes sobran y con una muestra no se nota */
const SAMPLE = 300
/** En tierra se respetan la playa y el talud; un remanso llega hasta el agua */
const BANK = { dry: 1.45, wet: 0.95 }
/** El estanque es más corto por la izquierda que por el desagüe */
const POND_RIM = { left: 0.92, turnsAt: 0.44 }
/** Aire que se busca alrededor de cada poza, en celdas: más no mejora nada */
const MAX_AIR = 4
/** Combinaciones que se guardan en cada paso: las mejores y, repartidas, otras que quizá dejen más sitio a la siguiente */
const BEAM = 60
const SPREAD = 300
/** Hasta esta distancia del agua una lengua de hierba une la poza con la orilla */
const NECK_REACH = 190

/** A la rejilla de píxeles de la escena: si no, entre la captura y lo que la rodea asoma una línea */
const snap = (value: number) => Math.round(value / RIVER_PIXEL) * RIVER_PIXEL

interface Candidate {
  x: number
  y: number
  score: number
}

const isInside = (x: number, y: number, box: Box, air: number) =>
  x > box.left - air && x < box.left + box.width + air && y > box.top - air && y < box.top + box.height + air

/** ¿Lo ocupan las letras, el estanque o un rótulo? */
function isTaken(x: number, y: number, { width, texts, pond, labels }: GroveSpace): boolean {
  const title = texts.reduce((a, b) => (b.height > a.height ? b : a))
  if (y < title.top + title.height - TITLE_SLACK) return true
  if (x > width - 12 || texts.some((box) => isInside(x, y, box, TEXT_AIR))) return true
  const rim = (x - pond.left) / pond.width < POND_RIM.turnsAt ? POND_RIM.left : 1
  if (isInside(x, y, { ...pond, height: pond.height * rim }, 6)) return true
  return labels.some((label) => Math.hypot(x - label.x, y - label.y) < label.radius * 0.7)
}

/** El cauce con un vértice de cada cuatro: para buscar sitio sobra detalle, y se tarda cuatro veces menos */
function thinOut({ vertices }: RiverPath): RiverPath {
  return measureRiver(vertices.filter((_, i) => i % 4 === 0 || i === vertices.length - 1))
}

/**
 * El césped en celdas: qué está libre y a cuánto queda la orilla. La distancia al río se mide una sola vez por
 * celda, que es lo que más cuesta; con sumas acumuladas, mirar si un rectángulo está libre es inmediato.
 */
function survey(space: GroveSpace, from: number, bottom: number) {
  const cols = Math.ceil((space.width - from) / CELL)
  const rows = Math.ceil(bottom / CELL)
  /** Del centro de cada celda a la orilla: negativo en el agua; infinito sin río */
  const gaps = new Float32Array(cols * rows).fill(Infinity)
  const sums = { dry: new Uint32Array((cols + 1) * (rows + 1)), wet: new Uint32Array((cols + 1) * (rows + 1)) }
  for (let row = 0; row < rows; row++) {
    const line = { dry: 0, wet: 0 }
    for (let col = 0; col < cols; col++) {
      const [x, y] = [from + (col + 0.5) * CELL, (row + 0.5) * CELL]
      const taken = isTaken(x, y, space)
      const hit = space.path && y > space.pond.top ? nearestOnRiver(space.path, x, y) : null
      if (hit) gaps[row * cols + col] = hit.distance - hit.half
      // Siempre en el recodo del río (a la derecha de la corriente), nunca en la otra orilla
      const across = Boolean(hit && hit.flowX * (y - hit.y) - hit.flowY * (x - hit.x) <= 0)
      const at = (row + 1) * (cols + 1) + col + 1
      for (const kind of ['dry', 'wet'] as const) {
        if (taken || across || (hit && hit.distance < hit.half * BANK[kind])) line[kind]++
        sums[kind][at] = sums[kind][at - cols - 1] + line[kind]
      }
    }
  }
  /** ¿Está libre el rectángulo de celdas [col0, col1) × [row0, row1)? */
  const isFree = (kind: keyof typeof BANK, col0: number, row0: number, col1: number, row1: number) => {
    if (col0 < 0 || row0 < 0 || col1 > cols || row1 > rows) return false
    const at = (col: number, row: number) => sums[kind][row * (cols + 1) + col]
    return at(col1, row1) - at(col0, row1) - at(col1, row0) + at(col0, row0) === 0
  }
  /** Distancia a la orilla en un punto cualquiera, entre las cuatro celdas que lo rodean */
  const gapAt = (x: number, y: number) => {
    const u = Math.max(0, Math.min(cols - 1.001, (x - from) / CELL - 0.5))
    const v = Math.max(0, Math.min(rows - 1.001, y / CELL - 0.5))
    const [col, row] = [Math.floor(u), Math.floor(v)]
    const index = row * cols + col
    const top = gaps[index] + (gaps[index + 1] - gaps[index]) * (u - col)
    const below = gaps[index + cols] + (gaps[index + cols + 1] - gaps[index + cols]) * (u - col)
    return top + (below - top) * (v - row)
  }
  return { cols, rows, isFree, gapAt }
}

interface Footprint extends Frame {
  kind: GroveKind
  poolWidth: number
  poolHeight: number
  signWidth: number
  /** Hueco entero, con su aire */
  width: number
  height: number
}

function footprint({ sign, ...kind }: GroveOrder, frames: typeof FRAMES, poolWidth: number, hasRiver: boolean): Footprint {
  const frame = frames[kind.theme]
  // Sin río no hay remansos: queda una charca suelta, con el tablón delante
  const { water, ...land } = frame
  const used: Frame = hasRiver || !water ? frame : { ...land, top: 24, bottom: 8, x: 30, sign: 26 }
  const poolHeight = snap(poolWidth / used.aspect)
  const x = Math.max(used.x, Math.round((sign - poolWidth) / 2) + 6)
  const below = used.sign > 0 ? used.sign + SIGN_HEIGHT : 0
  return { ...used, kind, poolWidth, poolHeight, signWidth: sign, x, width: poolWidth + x * 2, height: used.top + poolHeight + below + used.bottom }
}

/** Hueco entre dos sitios; -Infinity si se pisan */
function gapBetween(a: Candidate, one: Footprint, b: Candidate, other: Footprint): number {
  const across = Math.max(b.x - a.x - one.width, a.x - b.x - other.width)
  const down = Math.max(b.y - a.y - one.height, a.y - b.y - other.height)
  return across < 0 && down < 0 ? -Infinity : Math.hypot(Math.max(across, 0), Math.max(down, 0))
}

/** Reparte los rincones por sus sitios libres: con aire, separados y no en fila; null si no caben */
function arrange(prints: Footprint[], options: Candidate[][]): Candidate[] | null {
  let states = options[0].map((candidate) => ({ group: [candidate], score: candidate.score }))
  for (let step = 1; step < prints.length; step++) {
    const next: typeof states = []
    for (const { group, score } of states) {
      for (const candidate of options[step]) {
        // Hueco que queda con cada uno de los ya puestos
        let nearest = Infinity
        let drop = 0
        for (let i = 0; i < step; i++) {
          const other = group[i]
          const apart = gapBetween(candidate, prints[step], other, prints[i])
          if (apart < nearest) {
            nearest = apart
            drop = Math.min(Math.abs(candidate.y - other.y), 56) / 56
          }
        }
        if (nearest < 0) continue
        next.push({ group: [...group, candidate], score: score + candidate.score + drop * 0.8 + Math.min(nearest, APART) / 32 })
      }
    }
    next.sort((a, b) => b.score - a.score)
    const stride = Math.max(1, Math.ceil(next.length / SPREAD))
    states = next.filter((_, i) => i < BEAM || i % stride === 0)
  }
  if (states.length === 0) return null
  return states.reduce((best, state) => (state.score > best.score ? state : best)).group
}

/**
 * Sitio de cada rincón en el césped libre entre la presentación, el estanque y el río, con las capturas tan
 * grandes como quepan. Si no caben todos, van los primeros.
 */
export function placeGroves(orders: GroveOrder[], { path, ...rest }: GroveSpace): GrovePlacement[] {
  const space = { ...rest, path: path && thinOut(path) }
  const wanted = Math.min(orders.length, MAX_GROVES)
  if (wanted < 1 || space.texts.length === 0) return []
  const from = Math.min(...space.texts.map((box) => box.left))
  // Sin río, por encima de la firma del pie
  const bottom = space.path ? space.height : space.height - 110
  const { cols, rows, isFree, gapAt } = survey(space, from, bottom)

  /** De la orilla al borde del agua del remanso (o de la captura, en tierra); negativo si se mete en el cauce */
  const shoreGap = ({ x, y }: { x: number; y: number }, print: Footprint) => {
    if (!space.path) return print.shore
    const { x: growX, y: growY } = print.water ?? { x: 0, y: 0 }
    const [left, top] = [x + print.x - growX, y + print.top - growY]
    const [width, height] = [print.poolWidth + growX * 2, print.poolHeight + growY * 2]
    let gap = Infinity
    for (const [u, v] of [[0.1, 0.9], [0.5, 1], [0.9, 0.9], [1, 0.5], [0, 0.5], [0.9, 0.1]]) {
      gap = Math.min(gap, gapAt(left + width * u, top + height * v))
    }
    return gap
  }

  const candidatesFor = (print: Footprint): Candidate[] => {
    const { width, height } = print
    const ground = print.water ? 'wet' : 'dry'
    const [across, down] = [Math.ceil(width / CELL), Math.ceil(height / CELL)]
    const free: { x: number; y: number; col: number; row: number; gap: number }[] = []
    for (let row = 0; row + down <= rows; row++) {
      for (let col = 0; col + across <= cols; col++) {
        if (!isFree(ground, col, row, col + across, row + down)) continue
        const [x, y] = [from + col * CELL, row * CELL]
        const gap = shoreGap({ x, y }, print)
        // El agua de un remanso tiene que tocar el río, pero no meterse en él
        if (print.water && space.path && (gap < -10 || gap > MAX_GAP)) continue
        // Bajo el tablón de la manta tienen que verse la senda y su playa
        if (print.kind.theme === 'blanket' && gap < print.sign + SIGN_HEIGHT + BEACH_ROOM) continue
        // La losa es de tierra adentro
        if (print.kind.theme === 'slab' && gap < print.shore) continue
        free.push({ x, y, col, row, gap })
      }
    }
    const stride = Math.max(1, Math.ceil(free.length / SAMPLE))
    // La losa, en lo alto del césped; los demás, cerca del agua, que es donde está la vida de la escena
    return free.filter((_, i) => i % stride === 0).map(({ x, y, col, row, gap }) => {
      let air = 0
      while (air < MAX_AIR && isFree(ground, col - air - 1, row - air - 1, col + across + air + 1, row + down + (print.water ? 0 : air + 1))) air++
      if (print.kind.theme === 'slab') return { x, y, score: air - (y / space.height) * 14 }
      const far = Math.abs(gap - print.shore) / (print.water ? 12 : 26)
      return { x, y, score: air - far }
    })
  }

  for (let amount = wanted; amount > 0; amount--) {
    let prints: Footprint[] = []
    let group: Candidate[] | null = null
    for (const { width: widest, frames } of SIZES) {
      prints = orders.slice(0, amount).map((order, i) =>
        footprint(order, frames, Math.max(LEAST, snap(widest * RANK[i])), Boolean(space.path)))
      group = arrange(prints, prints.map(candidatesFor))
      if (group) break
    }
    if (!group) continue
    return group.map(({ x, y }, i) => {
      const { kind, poolWidth: width, poolHeight, signWidth, sign, water, ...print } = prints[i]
      const pool = { left: snap(x + print.x), top: snap(y + print.top), width, height: poolHeight }
      const text = {
        left: Math.round(pool.left + (width - signWidth) / 2),
        top: sign > 0 ? pool.top + poolHeight + sign : pool.top + sign - SIGN_HEIGHT,
        width: signWidth,
        height: SIGN_HEIGHT,
      }
      const center = { x: pool.left + width / 2, y: pool.top + poolHeight / 2 }
      const hit = space.path && nearestOnRiver(space.path, center.x, center.y)
      const side = hit && hit.x < center.x ? 'right' : 'left'
      const bay = water && space.path
        ? { left: pool.left - water.x, top: pool.top - water.y, width: width + water.x * 2, height: poolHeight + water.y * 2 }
        : undefined
      // La losa no necesita bajar al río
      if (kind.theme === 'slab') return { kind, side, pool, text }
      if (!hit || hit.distance > NECK_REACH + print.height / 2) return { kind, side, pool, text, bay }
      // La senda acaba en la orilla: el agua tapa lo que sobra
      const shore = hit.half / Math.max(1, hit.distance)
      const neck = { x: hit.x + (center.x - hit.x) * shore, y: hit.y + (center.y - hit.y) * shore }
      // Donde acaba una senda hay playa, como en la del prado: con talud no se podría bajar
      const beach = (kind.theme === 'blanket' && path && mouthFacing(path, center, BEACH_REACH)) || undefined
      return { kind, side, pool, text, bay, neck: beach ? { x: beach.shoreX, y: beach.shoreY } : neck, beach }
    })
  }
  return []
}
