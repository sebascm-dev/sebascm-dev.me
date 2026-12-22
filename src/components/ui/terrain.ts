// Terreno de la casa de los patos: el prado y su bajada al río son UNA sola superficie, calculada píxel a
// píxel a la misma densidad que el agua. Como el cauce sale de los commits y cambia con cada pantalla, la
// bajada se genera desde el borde del prado hasta la orilla que toque. Módulo puro (sin DOM).
// Todas las medidas internas van en píxeles de arte (RIVER_PIXEL píxeles CSS).

import { RIVER_PIXEL, type RiverMouth, type RiverPath } from './river-geometry'

export interface TerrainBox {
  /** Centro y tamaño en píxeles CSS, relativos al Hero */
  x: number
  y: number
  width: number
  height: number
}

export interface Terrain {
  /** Esquina superior izquierda, en píxeles de arte */
  left: number
  top: number
  cols: number
  rows: number
  /** Solo el prado, tal como se ve antes de que llegue el agua */
  meadow: Uint8ClampedArray
  /** El prado con la bajada al río (igual que `meadow` si no hay río) */
  full: Uint8ClampedArray
  /** Turno (0..1) en el que cada píxel de la bajada sale a la luz: del agua hacia el prado */
  order: Float32Array
}

type Color = readonly [number, number, number]

// Verdes de tree.webp y bush.webp, del más oscuro (borde) al más claro
const GRASS: Color[] = [[28, 47, 49], [39, 68, 63], [51, 90, 71], [64, 110, 72], [76, 125, 73], [92, 141, 74]]
const BLADE_LIGHT: Color = [123, 165, 82]
const BLADE_TIP: Color = [160, 185, 92]
const EARTH: Color[] = [[79, 66, 55], [107, 87, 66], [128, 105, 76], [146, 122, 87]]
/** Los mismos tonos de arena que pinta el shader del río, para que no se note dónde acaba uno y empieza el otro */
const SAND: Color[] = [[168, 138, 94], [184, 153, 104], [199, 168, 115], [212, 184, 132]]
const ROCK = { outline: [59, 49, 48], dark: [90, 80, 77], base: [117, 107, 102], light: [140, 131, 122] } as const
const FLOWERS: { petal: Color; heart: Color }[] = [
  { petal: [233, 240, 234], heart: [229, 184, 74] },
  { petal: [232, 196, 84], heart: [185, 120, 46] },
  { petal: [217, 138, 164], heart: [241, 217, 160] },
]

/** Lienzo de referencia del prado: nido, comida y charco se colocan con estas coordenadas */
export const MEADOW_ART = { width: 220, height: 170 }
const NEST = { x: 80, y: 70 }
const FOOD = { x: 152, y: 108 }
const PUDDLE = { x: 100, y: 130 }
/** Lóbulos que forman el prado: [cx, cy, rx, ry] */
const LOBES = [
  [76, 70, 62, 55], [150, 104, 57, 50], [112, 100, 60, 48],
  [48, 98, 34, 32], [172, 78, 30, 30], [158, 126, 44, 32],
]
/** Dónde mira cada brizna si tiene arena al lado */
const NEIGHBOURS = [[3, 0], [-3, 0], [0, 3], [0, -3]] as const
/** Aire alrededor del prado para las briznas y matas que rebosan */
const PAD = 10

function noise(x: number, y: number, seed = 0): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return n - Math.floor(n)
}

function smoothNoise(x: number, y: number, scale: number, seed = 0): number {
  const gx = Math.floor(x / scale)
  const gy = Math.floor(y / scale)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const tx = ease(x / scale - gx)
  const ty = ease(y / scale - gy)
  const top = noise(gx, gy, seed) * (1 - tx) + noise(gx + 1, gy, seed) * tx
  const bottom = noise(gx, gy + 1, seed) * (1 - tx) + noise(gx + 1, gy + 1, seed) * tx
  return top * (1 - ty) + bottom * ty
}

/**
 * `smoothNoise` para todos los píxeles de una vez: el azar se calcula solo en los nodos de la rejilla.
 * Píxel a píxel, el terreno tardaba 600 ms y paraba la animación del río.
 */
function noiseField(cols: number, rows: number, scale: number, seed: number): Float32Array {
  const across = Math.ceil(cols / scale) + 2
  const nodes = new Float32Array(across * (Math.ceil(rows / scale) + 2))
  for (let i = 0; i < nodes.length; i++) nodes[i] = noise(i % across, Math.floor(i / across), seed)
  const field = new Float32Array(cols * rows)
  for (let y = 0; y < rows; y++) {
    const gy = Math.floor(y / scale)
    const fy = y / scale - gy
    const ty = fy * fy * (3 - 2 * fy)
    for (let x = 0; x < cols; x++) {
      const gx = Math.floor(x / scale)
      const fx = x / scale - gx
      const tx = fx * fx * (3 - 2 * fx)
      const node = gy * across + gx
      const top = nodes[node] + (nodes[node + 1] - nodes[node]) * tx
      const bottom = nodes[node + across] + (nodes[node + across + 1] - nodes[node + across]) * tx
      field[y * cols + x] = top + (bottom - top) * ty
    }
  }
  return field
}

/** Máximo suave: funde dos masas de tierra sin que quede marcada la junta */
function blendMax(a: number, b: number, softness: number): number {
  const h = Math.max(softness - Math.abs(a - b), 0) / softness
  return Math.max(a, b) + (h * h * softness) / 4
}

/** Color en el orden de bytes de ImageData (todos los navegadores actuales son little-endian) */
const pack = ([r, g, b]: Color) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0

function distanceToSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  const ox = x - ax - dx * t
  const oy = y - ay - dy * t
  return { t, distance: Math.sqrt(ox * ox + oy * oy) }
}

/** Pinta el prado y, si se conoce la boca del río, el terreno que baja hasta ella */
export function paintTerrain(box: TerrainBox, path: RiverPath | null, mouth: RiverMouth | null): Terrain {
  const artLeft = (box.x - box.width / 2) / RIVER_PIXEL
  const artTop = (box.y - box.height / 2) / RIVER_PIXEL
  const k = box.width / RIVER_PIXEL / MEADOW_ART.width
  // Nido y comida menguan menos que el prado: su tierra pisada, también
  const piece = Math.max(0.68, k)
  const shore = mouth && { x: mouth.shoreX / RIVER_PIXEL, y: mouth.shoreY / RIVER_PIXEL }
  const reach = mouth ? mouth.reach / RIVER_PIXEL : 0

  const left = Math.floor(Math.min(artLeft, shore ? shore.x - reach * 2.2 : Infinity) - PAD)
  const right = Math.ceil(Math.max(artLeft + box.width / RIVER_PIXEL, shore ? shore.x + reach * 2.2 : -Infinity) + PAD)
  const top = Math.floor(artTop - PAD)
  const bottom = Math.ceil(Math.max(artTop + box.height / RIVER_PIXEL, shore ? shore.y + reach * 1.6 : -Infinity) + PAD)
  const cols = right - left
  const rows = bottom - top
  const size = cols * rows

  /** Coordenada del sprite de referencia → lienzo */
  const spot = (p: { x: number; y: number }) => ({ x: artLeft - left + p.x * k, y: artTop - top + p.y * k })
  const nest = spot(NEST)
  const food = spot(FOOD)
  const puddle = spot(PUDDLE)
  const target = shore && { x: shore.x - left, y: shore.y - top }
  const descent = target ? Math.max(20, Math.hypot(target.x - food.x, target.y - food.y)) : 0

  // ------------------------------------------------- Distancia al agua ---
  // `up`: distancia a la orilla tierra adentro (negativa sobre el agua); `drift`: desvío a lo largo del cauce
  const up = new Float32Array(size).fill(1e3)
  const drift = new Float32Array(size).fill(1e3)
  if (path && mouth) {
    // Plano: inicio, vector, longitud², media anchura y distancia recorrida de cada tramo
    const SEGMENT_SIZE = 7
    const segments: number[] = []
    for (let i = 1; i < path.vertices.length; i++) {
      const a = path.vertices[i - 1]
      const b = path.vertices[i]
      if (Math.abs(path.lengths[i] - mouth.along) > (cols + rows) * RIVER_PIXEL) continue
      const dx = (b.x - a.x) / RIVER_PIXEL
      const dy = (b.y - a.y) / RIVER_PIXEL
      if (dx === 0 && dy === 0) continue
      segments.push(
        a.x / RIVER_PIXEL - left, a.y / RIVER_PIXEL - top, dx, dy, dx * dx + dy * dy,
        a.half / RIVER_PIXEL, (path.lengths[i - 1] - mouth.along) / RIVER_PIXEL
      )
    }
    // El tramo más cercano a un píxel está al lado del de su vecino: solo se busca en todo el cauce al
    // empezar cada fila
    const WINDOW = 8 * SEGMENT_SIZE
    for (let y = 0; y < rows; y++) {
      let nearest = -1
      for (let x = 0; x < cols; x++) {
        let best = Infinity
        const from = nearest < 0 ? 0 : Math.max(0, nearest - WINDOW)
        const to = nearest < 0 ? segments.length : Math.min(segments.length, nearest + WINDOW + SEGMENT_SIZE)
        for (let s = from; s < to; s += SEGMENT_SIZE) {
          const ax = segments[s]
          const ay = segments[s + 1]
          const dx = segments[s + 2]
          const dy = segments[s + 3]
          const lengthSq = segments[s + 4]
          const t = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / lengthSq))
          const ox = x + 0.5 - ax - dx * t
          const oy = y + 0.5 - ay - dy * t
          const distanceSq = ox * ox + oy * oy
          if (distanceSq >= best) continue
          best = distanceSq
          nearest = s
          const inland = ox * mouth.normalX + oy * mouth.normalY >= 0 ? 1 : -1
          up[y * cols + x] = Math.sqrt(distanceSq) * inland - segments[s + 5]
          drift[y * cols + x] = segments[s + 6] + Math.sqrt(lengthSq) * t
        }
      }
    }
  }

  const field = (scale: number, seed: number) => noiseField(cols, rows, scale, seed)
  const [shape19, shape5, bulge27] = [field(19, 1), field(5, 2), field(27, 12)]
  const [earth11, earth4] = [field(11, 3), field(4, 9)]
  const [grass23, grass8] = [field(23, 6), field(8, 7)]
  const [sand18, sand9, sand4] = [field(18, 15), field(9, 13), field(4, 14)]
  const [ripple17, broken8] = [field(17, 17), field(8, 18)]
  const grain = new Float32Array(size)
  for (let i = 0; i < size; i++) grain[i] = noise(i % cols, Math.floor(i / cols), 4)

  // ------------------------------------------------------ Forma del suelo ---
  const roughness = Math.max(0.6, k)
  const fanHeight = Math.max(17, Math.min(34, descent * 0.36))
  // La bajada sale del corazón del prado, no de su borde, y se abre al llegar al agua
  const root = spot({ x: 140, y: 112 })
  const rootRadius = MEADOW_ART.width * k * 0.24
  const shoreRadius = reach + Math.max(12, reach * 0.55)
  // La ladera hace una panza hacia fuera a media bajada, y la senda la acompaña desde la comida a la arena
  const sway = Math.min(18, descent * 0.17)
  const waist = target && { x: (root.x + target.x) / 2 - sway, y: (root.y + target.y) / 2 }
  const bend = target && { x: (food.x + target.x) / 2 - sway * 0.8, y: (food.y + target.y) / 2 }

  const depthAt = (index: number, x: number, y: number, withDescent: boolean) => {
    let depth = -Infinity
    for (const [cx, cy, rx, ry] of LOBES) {
      const ox = (x - (artLeft - left) - cx * k) / (rx * k)
      const oy = (y - (artTop - top) - cy * k) / (ry * k)
      depth = Math.max(depth, (1 - Math.sqrt(ox * ox + oy * oy)) * Math.min(rx, ry) * k)
    }
    if (withDescent && target && waist) {
      const upper = distanceToSegment(x, y, root.x, root.y, waist.x, waist.y)
      const lower = distanceToSegment(x, y, waist.x, waist.y, target.x, target.y)
      const waistRadius = Math.max(rootRadius, shoreRadius) * 0.88
      const slope =
        Math.max(
          rootRadius + (waistRadius - rootRadius) * upper.t - upper.distance,
          waistRadius + (shoreRadius - waistRadius) * lower.t * lower.t - lower.distance
        ) + (bulge27[index] - 0.5) * 20
      depth = blendMax(depth, slope, 22 * roughness)
    }
    return (
      depth +
      ((shape19[index] - 0.5) * 11 + (shape5[index] - 0.5) * 5) * roughness - 1
    )
  }

  const claimA = spot({ x: 44, y: 116 })
  const claimB = spot({ x: 178, y: 70 })
  const earthAt = (index: number, x: number, y: number, withDescent: boolean) => {
    const patch = (c: { x: number; y: number }, rx: number, ry: number) =>
      1 - Math.sqrt(((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2)
    const t = Math.max(0, Math.min(1, (x - nest.x) / (food.x - nest.x)))
    const linkY = nest.y + (food.y - nest.y) * t * t * (3 - 2 * t) + 4 * k
    const link = x > nest.x && x < food.x ? 1 - Math.abs(y - linkY) / (8 * piece) : -1
    let shape = Math.max(
      patch({ x: nest.x, y: nest.y + 2 }, Math.min(31 * piece, 46 * k), Math.min(28 * piece, 42 * k)),
      patch({ x: food.x - 2, y: food.y + 1 }, 25 * piece, 17 * piece),
      link * 0.4,
      // En pantallas estrechas el prado es pequeño y estos claros se comerían la hierba
      k < 0.6 ? -1 : patch(claimA, 12 * k, 8 * k),
      k < 0.6 ? -1 : patch(claimB, 11 * k, 8 * k)
    )
    if (withDescent && target && bend) {
      const first = distanceToSegment(x, y, food.x, food.y, bend.x, bend.y)
      const second = distanceToSegment(x, y, bend.x, bend.y, target.x, target.y)
      const width = first.distance < second.distance ? 8 * piece : (8 + second.t * 8) * piece
      shape = Math.max(shape, (1 - Math.min(first.distance, second.distance) / width) * 0.55)
    }
    return shape + (earth11[index] - 0.5) * 0.5 + (earth4[index] - 0.5) * 0.3 + (grain[index] - 0.5) * 0.12
  }

  /** Abanico de arena en la boca: positivo dentro, en píxeles hasta su borde */
  const sandAt = (index: number) => {
    const side = drift[index] / (reach * 1.05)
    if (Math.abs(side) >= 1.3) return -1
    return (
      fanHeight * (1 - side * side) - up[index] +
      (sand18[index] - 0.5) * 12 + (sand9[index] - 0.5) * 8 + (sand4[index] - 0.5) * 4
    )
  }

  // --------------------------------------------------------------- Pintura ---
  const paint = (withDescent: boolean) => {
    const pixels = new Uint32Array(size)
    const depths = new Float32Array(size)
    const earths = new Float32Array(size)
    const sands = new Float32Array(size).fill(-1)
    const set = (x: number, y: number, color: Color) => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return
      pixels[y * cols + x] = pack(color)
    }
    const line = (x0: number, y0: number, x1: number, y1: number, colorAt: (t: number) => Color) => {
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        set(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), colorAt(t))
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const index = y * cols + x
        let depth = depthAt(index, x, y, withDescent)
        // El terreno llega hasta el eje del río; el agua, que va por encima, tapa lo que sobra
        if (withDescent && target) depth = Math.min(depth, up[index] + mouth!.half / RIVER_PIXEL)
        depths[index] = depth
        if (depth <= 0) continue
        const earth = (earths[index] = earthAt(index, x, y, withDescent))
        const checker = (x + y) % 2 ? 1 : 0
        const speck = noise(x, y, 5)

        const sand = withDescent ? (sands[index] = sandAt(index)) : -1
        if (sand > 0) {
          // El canto de hierba da sombra; luego la tierra se va deshaciendo en arena
          if (sand < 1.6) set(x, y, EARTH[1])
          else if (sand < 3.4) set(x, y, checker ? EARTH[2] : EARTH[1])
          else if (sand < 6) set(x, y, checker ? EARTH[3] : EARTH[2])
          else if (sand < 9) set(x, y, checker ? SAND[0] : EARTH[3])
          else {
            // Cordones que dejó el agua, paralelos a la orilla
            const ripple = (up[index] + ripple17[index] * 16) / 8.5
            const crest = ripple - Math.floor(ripple)
            const broken = broken8[index] > 0.42
            const tone = !broken ? 2 : crest < 0.13 ? 1 : crest < 0.25 && checker ? 3 : 2
            set(x, y, SAND[speck > 0.975 ? 0 : speck < 0.03 ? 3 : tone])
          }
          continue
        }
        if (earth > 0 && depth > 7 * roughness) {
          const tone = earth < 0.07 ? 0 : earth < 0.2 ? 1 : 2
          set(x, y, EARTH[speck > 0.965 ? 3 : speck < 0.05 ? Math.max(0, tone - 1) : tone])
          continue
        }
        const patches = (grass23[index] - 0.5) * 2.6 + (grass8[index] - 0.5) * 1.3
        const rim = Math.min(depth / (4.2 * Math.max(0.6, Math.min(1, k * 1.3))), 3.7)
        const dither = (checker ? 0.16 : -0.16) + (grain[index] - 0.5) * 0.3
        const level = Math.round(rim + (depth > 6 ? patches * Math.min(1, depth / 18) : 0) + dither)
        set(x, y, GRASS[Math.max(0, Math.min(GRASS.length - 1, level))])
      }
    }

    const at = (x: number, y: number) => {
      const cx = Math.max(0, Math.min(cols - 1, Math.round(x)))
      const cy = Math.max(0, Math.min(rows - 1, Math.round(y)))
      return cy * cols + cx
    }
    const isGrass = (index: number) => depths[index] > 0 && sands[index] <= 0 && earths[index] <= 0

    // Briznas: rebosan la orilla del prado y asoman sobre la tierra y la arena, para que nada quede recortado
    for (let y = 2; y < rows - 2; y++) {
      for (let x = 2; x < cols - 2; x++) {
        const index = y * cols + x
        const depth = depths[index]
        if (depth <= 0.2 || !isGrass(index)) continue
        const roll = noise(x, y, 21)
        if (depth <= 2 && roll < 0.17) {
          const gx = depths[index + 2] - depths[index - 2]
          const gy = depths[index + cols * 2] - depths[index - cols * 2]
          const slope = Math.hypot(gx, gy) || 1
          const length = 2 + noise(x, y, 22) * 3
          const lean = (noise(x, y, 23) - 0.5) * 5
          const color = GRASS[noise(x, y, 24) > 0.55 ? 3 : 2]
          line(x, y, x - (gx / slope) * length - (gy / slope) * lean, y - (gy / slope) * length + (gx / slope) * lean, () => color)
        } else if (depth > 4 && roll < (depth > 22 ? 0.035 : 0.075)) {
          const isLight = noise(x, y, 25) > 0.4
          set(x, y, isLight ? BLADE_LIGHT : GRASS[2])
          set(x + (roll > 0.02 ? 1 : 0), y + 1, isLight ? GRASS[5] : GRASS[2])
        } else if (roll > 0.72) {
          // Junto a un claro de tierra o arena, la hierba se vence hacia él
          const near = NEIGHBOURS.find(([ox, oy]) => {
            const other = at(x + ox, y + oy)
            return sands[other] > 0 && depths[other] > 0
          })
          if (near) line(x, y, x + near[0] * 0.9, y + near[1] * 0.9, (t) => (t > 0.6 ? BLADE_LIGHT : GRASS[3]))
        }
      }
    }

    const isReserved = (x: number, y: number) =>
      Math.hypot((x - nest.x) / 31, (y - nest.y) / 30) < piece ||
      Math.hypot((x - food.x) / 33, (y - food.y) / 26) < piece ||
      Math.hypot((x - puddle.x) / 30, (y - puddle.y) / 23) < piece

    // Mata vista desde arriba: hojas en estrella
    const tuft = (cx: number, cy: number, radius: number) => {
      const blades = Math.round(radius * 2.2)
      const offset = noise(cx, cy, 30) * Math.PI
      for (const layer of [0, 1]) {
        for (let i = 0; i < blades; i++) {
          const angle = offset + ((i + layer * 0.5) / blades) * Math.PI * 2 + (noise(cx + i, cy, 31 + layer) - 0.5) * 0.3
          const length = radius * (layer ? 0.72 : 1) * (0.75 + noise(cx, cy + i, 33 + layer) * 0.35)
          const lit = Math.cos(angle + Math.PI * 0.75) > -0.2
          line(cx, cy, cx + Math.cos(angle) * length, cy + Math.sin(angle) * length, (t) => {
            if (!layer) return t > 0.75 && lit ? GRASS[5] : GRASS[3]
            return t < 0.3 ? GRASS[2] : t > 0.75 && lit ? BLADE_TIP : lit ? BLADE_LIGHT : GRASS[5]
          })
        }
      }
    }
    // Piedra con el sombreado de las del estanque: luz arriba a la izquierda
    const pebble = (cx: number, cy: number, rx: number, ry: number) => {
      for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 2; y++) {
        for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
          const nx = (x - cx) / rx
          const ny = (y - cy) / ry
          const distance = Math.hypot(nx, ny) + (noise(x, y, 40) - 0.5) * 0.1
          if (distance > 1 + 0.9 / Math.min(rx, ry)) continue
          const light = -nx * 0.5 - ny * 0.8
          set(x, y, distance > 1 ? ROCK.outline : light > 0.22 ? ROCK.light : light > -0.35 ? ROCK.base : ROCK.dark)
        }
      }
    }

    // Adornos sobre una rejilla con azar propio de cada celda: no cambian de sitio al añadir la bajada
    const scatter = (cell: number, seed: number, place: (x: number, y: number, index: number, roll: number) => void) => {
      for (let gy = 0; gy * cell < rows; gy++) {
        for (let gx = 0; gx * cell < cols; gx++) {
          const x = Math.round((gx + 0.15 + noise(gx, gy, seed) * 0.7) * cell)
          const y = Math.round((gy + 0.15 + noise(gx, gy, seed + 1) * 0.7) * cell)
          if (x >= cols || y >= rows) continue
          const index = y * cols + x
          if (!isGrass(index) || isReserved(x, y)) continue
          // Bajo el cauce y sus taludes no se planta nada
          if (withDescent && up[index] < 9) continue
          place(x, y, index, noise(gx, gy, seed + 2))
        }
      }
    }
    const bySand = (index: number) => sands[index] > -7 && Math.abs(drift[index]) < reach * 1.5
    scatter(12, 50, (x, y, index, roll) => {
      if (depths[index] < 8 || roll > 0.3 || earths[index] > -0.05) return
      const flower = FLOWERS[Math.floor(smoothNoise(x, y, 40, 55) * 2.99)]
      set(x, y + 1, GRASS[2])
      if (roll < 0.13) {
        set(x + 1, y + 1, GRASS[2])
        for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) set(x + ox, y + oy, flower.petal)
        set(x, y, flower.heart)
      } else set(x, y, flower.petal)
    })
    scatter(9, 60, (x, y, index, roll) => {
      const depth = depths[index]
      const chance = bySand(index) ? 0.62 : depth > 2.5 && depth < 8 ? 0.3 : depth >= 8 ? 0.05 : 0
      if (roll < chance) tuft(x, y, depth >= 8 && !bySand(index) ? 3 : 3 + noise(x, y, 63) * 3)
    })
    scatter(16, 70, (x, y, index, roll) => {
      const depth = depths[index]
      const chance = bySand(index) ? 0.5 : depth > 3 && depth < 9 ? 0.55 : 0
      if (roll > chance) return
      const radius = (2 + noise(x, y, 73) * 4) * piece
      pebble(x, y, radius, radius * 0.84)
      if (roll < chance * 0.5) pebble(x + radius + 1, y + radius * 0.5, radius * 0.5, radius * 0.45)
    })
    // Guijarros sueltos en la arena, lejos del paso
    for (let i = 0; withDescent && target && i < 7; i++) {
      const x = Math.round(target.x + (noise(i, 1, 80) - 0.5) * reach * 1.7)
      const y = Math.round(target.y - noise(i, 2, 80) * fanHeight)
      const index = at(x, y)
      if (sands[index] > 7 && up[index] > 9 && Math.abs(drift[index]) > reach * 0.35) pebble(x, y, 1.6, 1.3)
    }
    return new Uint8ClampedArray(pixels.buffer)
  }

  const meadow = paint(false)
  const full = mouth && path ? paint(true) : meadow
  const order = new Float32Array(size)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const climb = Math.max(0, Math.min(1, up[y * cols + x] / (descent || 1)))
      order[y * cols + x] = climb * 0.72 + noise(Math.floor(x / 3), Math.floor(y / 3), 90) * 0.28
    }
  }
  return { left, top, cols, rows, meadow, full, order }
}

/** Mezcla prado y bajada según lo que se haya descubierto ya (0 = solo prado, 1 = terreno completo) */
export function composeTerrain(terrain: Terrain, progress: number, target: Uint8ClampedArray): void {
  if (progress >= 1) return target.set(terrain.full)
  target.set(terrain.meadow)
  if (progress <= 0) return
  const from = new Uint32Array(terrain.full.buffer)
  const to = new Uint32Array(target.buffer, target.byteOffset, target.length / 4)
  for (let i = 0; i < to.length; i++) if (terrain.order[i] < progress) to[i] = from[i]
}
