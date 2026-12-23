// Suelo de toda la escena: hierba en penumbra que se aclara junto al agua y el prado, y se apaga detrás de
// los textos. Es la misma tierra que pinta terrain.ts, varios tonos por debajo, para que el prado sea un
// claro y no una isla. Módulo puro (sin DOM).
// Se pinta por trozos sueltos (`paint`) y cada píxel depende solo de su sitio: así el lienzo entero se
// reparte entre varios fotogramas y se puede repintar una zona sin que se note la junta.
// Las cajas entran en píxeles CSS relativos al Hero; por dentro todo va en píxeles de arte.

import { RIVER_PIXEL, type RiverPath } from './river-geometry'
import { createBrush, noise, pack, smoothNoise, type Color } from './terrain-brush'
import { plantTufts, type Blades, type Tuft } from './grass'

export interface GroundBox {
  left: number
  top: number
  width: number
  height: number
}

export interface GroundSpec {
  width: number
  height: number
  /** Textos: ahí la hierba es más oscura y más rala */
  quiet: GroundBox[]
  /** Estanque y prado: el suelo se aclara al acercarse a ellos */
  glades: GroundBox[]
  /** Cuánto de noche es (0..1) */
  night: number
  /** Deja las matas sin pintar: las pondrá `sprout`, para que las mueva el viento */
  bare?: boolean
}

/** Trozo del lienzo, en píxeles de arte */
export interface GroundArea {
  x: number
  y: number
  width: number
  height: number
}

export interface Ground {
  cols: number
  rows: number
  /** Traza el río que reverdece su ribera; null lo quita. Devuelve lo que hay que repintar */
  flood: (path: RiverPath | null) => GroundArea | null
  /** Hasta dónde ha llegado el agua: la ribera reverdece a su paso. Devuelve lo que hay que repintar */
  advance: (front: number) => GroundArea | null
  /** Píxeles RGBA de un trozo */
  paint: (area: GroundArea) => Uint8ClampedArray<ArrayBuffer>
  /** La hierba de todo el suelo, brizna a brizna */
  sprout: () => Blades
}

// Del más hondo al más claro. El quinto es casi el borde del prado (GRASS[0]); los dos últimos, solo briznas
const DAY: Color[] = [[17, 26, 25], [22, 34, 32], [28, 43, 39], [34, 54, 47], [40, 64, 54], [49, 79, 62], [62, 97, 69]]
const NIGHT: Color[] = [[13, 20, 21], [17, 26, 27], [20, 33, 33], [25, 41, 39], [29, 48, 45], [36, 60, 53], [45, 73, 62]]
/** Las briznas nacen del color del suelo y, al tumbarse, tiran hacia el verde del prado */
export const BLADE_LOOK: { lift: number; tip: [number, number, number] } = { lift: 1.3, tip: [160, 310, 130] }
/** Tono más claro del suelo liso */
const TOP_LEVEL = 4

/** Lado de la rejilla en la que se calculan las manchas grandes, que cambian despacio */
const NODE = 8
/** Lado de la rejilla de las manchas pequeñas */
const SPOT = 9
/** Una mata como mucho en cada celda de este lado: pintada en el suelo o, más tupida, con briznas sueltas */
const TUFT_CELL = 7
const SPROUT_CELL = 3.2
/** Chinas, hojas caídas y tréboles: una celda mayor */
const LITTER_CELL = 26
/** Lo más que se sale una mata o un adorno de su celda */
const SPILL = 5
/** Ancho de la ribera verde, desde la orilla (px CSS) */
const BANK = 150
/** Distancia (px CSS) que recorre el agua mientras un punto de la ribera termina de reverdecer */
const GREENING = 170
/** Cuánto se pierde el efecto de cada caja hacia fuera (px CSS) */
const GLADE_FADE = 130
const QUIET_FADE = 90

// Grano del tramado: un mosaico basta, a un píxel no se ve que se repite
const GRAIN = 128
const grain = Float32Array.from({ length: GRAIN * GRAIN }, (_, i) => noise(i % GRAIN, Math.floor(i / GRAIN), 5) - 0.5)

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const soften = (t: number) => t * t * (3 - 2 * t)

/** 1 dentro de la caja y 0 a partir de `fade` píxeles de ella */
function nearness(x: number, y: number, box: GroundBox, fade: number): number {
  const dx = Math.max(box.left - x, 0, x - box.left - box.width)
  const dy = Math.max(box.top - y, 0, y - box.top - box.height)
  return soften(clamp(1 - Math.hypot(dx, dy) / fade, 0, 1))
}

export function createGround({ width, height, quiet, glades, night, bare = false }: GroundSpec): Ground {
  const cols = Math.max(1, Math.ceil(width / RIVER_PIXEL))
  const rows = Math.max(1, Math.ceil(height / RIVER_PIXEL))
  const across = Math.ceil(cols / NODE) + 2
  const nodes = across * (Math.ceil(rows / NODE) + 2)
  const spotsAcross = Math.ceil(cols / SPOT) + 2
  const spots = Float32Array.from(
    { length: spotsAcross * (Math.ceil(rows / SPOT) + 2) },
    (_, i) => (noise(i % spotsAcross, Math.floor(i / spotsAcross), 3) - 0.5) * 0.7
  )

  const tones = DAY.map((day, i) => day.map((channel, c) => Math.round(channel + (NIGHT[i][c] - channel) * night)) as unknown as Color)
  const packed = tones.map(pack)
  const dim = 1 - night * 0.25

  /** Nivel sin río, cuánto lo aclara la ribera, cuándo le llega el agua y nivel que se pinta */
  const base = new Float32Array(nodes)
  const calm = new Float32Array(nodes)
  const lift = new Float32Array(nodes)
  const along = new Float32Array(nodes)
  for (let i = 0; i < nodes; i++) {
    const x = (i % across) * NODE
    const y = Math.floor(i / across) * NODE
    const [px, py] = [x * RIVER_PIXEL, y * RIVER_PIXEL]
    for (const box of quiet) calm[i] = Math.max(calm[i], nearness(px, py, box, QUIET_FADE))
    let glade = 0
    for (const box of glades) glade = Math.max(glade, nearness(px, py, box, GLADE_FADE))
    base[i] =
      1.45 + (smoothNoise(x, y, 90, 1) - 0.5) * 1.6 + (smoothNoise(x, y, 31, 2) - 0.5) * 1.5 + glade * 0.7 - calm[i] * 0.6
  }
  const level = base.slice()

  const spanOf = (from: { x: number; y: number }, to: { x: number; y: number }): GroundArea => {
    const x = clamp((from.x - 1) * NODE - SPILL, 0, cols)
    const y = clamp((from.y - 1) * NODE - SPILL, 0, rows)
    return { x, y, width: clamp((to.x + 1) * NODE + SPILL, 0, cols) - x, height: clamp((to.y + 1) * NODE + SPILL, 0, rows) - y }
  }

  const advance = (front: number) => {
    const from = { x: Infinity, y: Infinity }
    const to = { x: -Infinity, y: -Infinity }
    for (let i = 0; i < nodes; i++) {
      const growth = lift[i] > 0 ? soften(clamp((front - along[i]) / GREENING, 0, 1)) : 0
      // `level` guarda 32 bits: sin redondear, lo ya terminado parecería cambiar siempre
      const next = Math.fround(base[i] + lift[i] * growth)
      // Los cambios que no moverían ni un píxel esperan a juntarse, salvo el último
      if (next === level[i] || (growth < 1 && lift[i] > 0 && Math.abs(next - level[i]) < 0.05)) continue
      level[i] = next
      const x = i % across
      const y = Math.floor(i / across)
      from.x = Math.min(from.x, x)
      from.y = Math.min(from.y, y)
      to.x = Math.max(to.x, x)
      to.y = Math.max(to.y, y)
    }
    if (to.x < 0) return null
    const area = spanOf(from, to)
    return area.width > 0 && area.height > 0 ? area : null
  }

  const flood = (path: RiverPath | null) => {
    lift.fill(0)
    const step = NODE * RIVER_PIXEL
    let last = -Infinity
    path?.vertices.forEach((vertex, v) => {
      if (path.lengths[v] - last < step) return
      last = path.lengths[v]
      const reach = vertex.half * 1.5 + BANK
      const [x0, x1] = [vertex.x - reach, vertex.x + reach].map((x) => clamp(Math.round(x / step), 0, across - 1))
      const [y0, y1] = [vertex.y - reach, vertex.y + reach].map((y) => clamp(Math.round(y / step), 0, nodes / across - 1))
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const distance = Math.hypot(x * step - vertex.x, y * step - vertex.y)
          const near = soften(clamp((reach - distance) / BANK, 0, 1)) * 1.5
          const i = y * across + x
          if (near <= lift[i]) continue
          lift[i] = near
          // De la orilla hacia fuera: lo más lejano reverdece un poco después
          along[i] = last + distance * 0.4
        }
      }
    })
    return advance(-Infinity)
  }

  const between = (field: Float32Array, stride: number, cell: number, x: number, y: number) => {
    const gx = Math.floor(x / cell)
    const gy = Math.floor(y / cell)
    const tx = x / cell - gx
    const i = gy * stride + gx
    const top = field[i] + (field[i + 1] - field[i]) * tx
    const bottom = field[i + stride] + (field[i + stride + 1] - field[i + stride]) * tx
    return top + (bottom - top) * (y / cell - gy)
  }
  const levelAt = (x: number, y: number) => between(level, across, NODE, x, y) + between(spots, spotsAcross, SPOT, x, y)

  /** Un punto al azar en cada celda que pueda asomar en un trozo */
  const scatter = (area: GroundArea, cell: number, seed: number, place: (x: number, y: number, gx: number, gy: number) => void) => {
    for (let gy = Math.max(0, Math.floor((area.y - SPILL) / cell)); gy * cell < area.y + area.height + SPILL; gy++) {
      for (let gx = Math.max(0, Math.floor((area.x - SPILL) / cell)); gx * cell < area.x + area.width + SPILL; gx++) {
        const x = Math.floor((gx + noise(gx, gy, seed)) * cell)
        const y = Math.floor((gy + noise(gx, gy, seed + 1)) * cell)
        if (x < cols && y < rows) place(x, y, gx, gy)
      }
    }
  }

  // Matas vistas desde arriba, apretadas en corros y con calvas entre ellos
  const eachTuft = (area: GroundArea, cell: number, thick: number, place: (tuft: Tuft, hush: number, gx: number, gy: number) => void) =>
    scatter(area, cell, 6, (x, y, gx, gy) => {
      const hush = between(calm, across, NODE, x, y)
      if (noise(gx, gy, 8) > (thick + smoothNoise(x, y, 46, 4) * 0.85) * (1 - hush * 0.45)) return
      const tuft = {
        x,
        y,
        blades: 3 + Math.floor(noise(gx, gy, 9) * 4),
        length: 2 + noise(gx, gy, 11) * 2.4,
        turn: noise(gx, gy, 10) * Math.PI * 2,
        own: noise(gx, gy, 13),
        glow: 1 - hush * 0.35,
        give: 1 - hush * 0.3,
      }
      place(tuft, hush, gx, gy)
    })

  const sprout = () => {
    const tufts: Tuft[] = []
    eachTuft({ x: 0, y: 0, width: cols, height: rows }, SPROUT_CELL, 0.42, (tuft) =>
      tufts.push({ ...tuft, blades: tuft.blades > 4 ? 2 : 1, length: tuft.length + 1.2 })
    )
    return plantTufts(tufts, rows, (i, seed) => noise(i, seed, 14))
  }

  const paint = (area: GroundArea) => {
    const pixels = new Uint32Array(area.width * area.height)
    const { set } = createBrush(pixels, area.width, area.height)
    const dot = (x: number, y: number, color: Color) => set(x - area.x, y - area.y, color)
    const right = area.x + area.width
    const bottom = area.y + area.height

    // Las dos rejillas se cruzan una vez por fila: dentro de ella solo queda interpolar a lo ancho
    const levels = new Float32Array(across)
    const patches = new Float32Array(spotsAcross)
    const crossRow = (field: Float32Array, row: Float32Array, cell: number, y: number) => {
      const gy = Math.floor(y / cell)
      const start = Math.floor(area.x / cell)
      const end = Math.min(row.length - 1, Math.ceil(right / cell) + 1)
      for (let gx = start; gx <= end; gx++) {
        const i = gy * row.length + gx
        row[gx] = field[i] + (field[i + row.length] - field[i]) * (y / cell - gy)
      }
    }
    for (let y = area.y; y < bottom; y++) {
      crossRow(level, levels, NODE, y)
      crossRow(spots, patches, SPOT, y)
      for (let x = area.x; x < right; x++) {
        const gx = (x / NODE) | 0
        const sx = (x / SPOT) | 0
        const tone =
          levels[gx] + (levels[gx + 1] - levels[gx]) * (x / NODE - gx) +
          patches[sx] + (patches[sx + 1] - patches[sx]) * (x / SPOT - sx) +
          0.45 + grain[(y % GRAIN) * GRAIN + (x % GRAIN)] * 0.55
        pixels[(y - area.y) * area.width + x - area.x] = packed[tone <= 0 ? 0 : tone >= TOP_LEVEL ? TOP_LEVEL : tone | 0]
      }
    }

    if (!bare) {
      eachTuft(area, TUFT_CELL, 0.12, ({ x, y, blades, length, turn }, hush, gx, gy) => {
        const ground = levelAt(x, y)
        const tone = (rise: number) => tones[clamp(Math.round(ground + rise * (1 - hush * 0.3)), 0, tones.length - 1)]
        for (let b = 0; b < blades; b++) {
          const angle = turn + (b / blades) * Math.PI * 2 + (noise(gx + b, gy, 12) - 0.5) * 0.8
          // La luz entra por arriba a la izquierda, como en el resto de la escena
          const lit = Math.cos(angle + Math.PI * 0.75) > -0.1
          for (let t = 0.8; t <= length; t += 0.8) {
            dot(Math.round(x + Math.cos(angle) * t), Math.round(y + Math.sin(angle) * t), tone(lit ? (t > length - 1 ? 2.3 : 1.7) : 0.8))
          }
        }
        dot(x, y, tone(-0.8))
      })
    }

    // Adornos solo en la ribera: sueltos sobre el fondo oscuro parecerían estrellas
    scatter(area, LITTER_CELL, 21, (x, y, gx, gy) => {
      const ground = levelAt(x, y)
      if (ground < 2.3 || between(calm, across, NODE, x, y) > 0.05) return
      const shade = (r: number, g: number, b: number): Color => {
        const light = clamp(0.5 + ground * 0.12, 0, 1) * dim
        return [Math.round(r * light), Math.round(g * light), Math.round(b * light)]
      }
      const roll = noise(gx, gy, 20)
      if (roll < 0.2) {
        const size = 2 + Math.floor(noise(gx, gy, 23) * 3)
        for (let i = 0; i < size; i++) {
          for (let j = 0; j < size - 1; j++) dot(x + i, y + j, j ? shade(62, 58, 57) : shade(92, 88, 84))
          dot(x + i, y + size - 1, tones[0])
        }
      } else if (roll > 0.92) {
        dot(x, y, shade(116, 82, 46))
        dot(x + 1, y, shade(98, 68, 40))
        dot(x + 1, y + 1, shade(78, 54, 32))
      } else if (roll > 0.8) {
        for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) dot(x + ox, y + oy, tones[6])
        dot(x, y, tones[5])
      }
    })
    return new Uint8ClampedArray(pixels.buffer)
  }

  return { cols, rows, flood, advance, paint, sprout }
}

/** Parte una zona en franjas de `pixels` píxeles como mucho, para repartirlas entre fotogramas */
export function sliceArea(area: GroundArea, pixels: number): GroundArea[] {
  const height = Math.max(1, Math.floor(pixels / area.width))
  return Array.from({ length: Math.ceil(area.height / height) }, (_, i) => ({
    ...area,
    y: area.y + i * height,
    height: Math.min(height, area.height - i * height),
  }))
}
