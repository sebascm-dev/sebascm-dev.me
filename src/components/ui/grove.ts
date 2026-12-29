// Poza de proyecto, en el recorrido móvil y en el césped del escritorio: un claro de hierba pegado al río con una charca en la que se ve
// la captura de la web. Se pinta píxel a píxel con la misma tierra que el prado de los patos, a la
// medida de cada texto y hasta la orilla que le toque. Módulo puro (sin DOM).
// Las cajas entran en píxeles CSS relativos al Hero; por dentro todo va en píxeles de arte.

import { paintPlot } from './grove-plots'
import type { GroveKind } from './grove-theme'
import type { Side } from './journey-path'
import { RIVER_PIXEL, type Point, type RiverBay, type RiverMouth } from './river-geometry'
import {
  BLADE_LIGHT, blendMax, createBrush, EARTH, FLOWERS, GRASS, noise, noiseField, pack, SAND, type Color,
} from './terrain-brush'

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

export interface GroveSpot {
  side: Side
  /** Hueco de la captura; sin captura no hay charca, solo el claro */
  pool: Box | null
  text: Box
  /** Punto de la orilla hasta el que llega una lengua de hierba, si el río no pasa por su lado */
  neck?: Point
  /** Qué sitio es; sin él, una charca suelta */
  kind?: GroveKind
  /** El agua la pone el propio río, que se ensancha hasta aquí */
  bay?: RiverBay
  /** Playa que se abre en la orilla, al final de la senda */
  beach?: RiverMouth
  /** Cuánto más de cerca se ve que en el Hero; lo usan los dibujos de la ficha (make-plot-closeups) */
  zoom?: number
  isPrinted?: boolean
}

export interface PixelLayer {
  /** Esquina superior izquierda, en píxeles de arte */
  left: number
  top: number
  cols: number
  rows: number
  pixels: Uint8ClampedArray<ArrayBuffer>
}

export interface GrovePlant extends Point {
  kind: 'rock' | 'cattails' | 'flowers'
  /** Lado del sprite, en píxeles CSS */
  size: number
  variant: number
  rotation: number
}

export interface Grove {
  /** Va debajo del río, que le recorta la orilla */
  ground: PixelLayer
  /** Tierra pisada, aparte para que no lo tape la hierba del rincón de al lado */
  floor: PixelLayer | null
  /** Va encima de la captura: la orilla que le come las esquinas o las piezas de su rincón */
  rim: PixelLayer | null
  /** Piedras y matas del borde de la charca, de arriba abajo */
  plants: GrovePlant[]
}

/** Aire alrededor del claro para las briznas que rebosan; los rincones con más piezas necesitan más */
const PAD = 22
const PLOT_PAD = 44
/** Lo que sobresale la orilla de la charca de la caja de la captura */
export const RIM_PAD = 14

/** Media anchura de la lengua de hierba que baja a la orilla */
const NECK_HALF = 17

// Los tonos del agua en la orilla del río
const FOAM: Color = [214, 243, 232]
const SHALLOW: Color = [94, 196, 186]
const WATER: Color = [38, 132, 142]
const DEEP: Color = [24, 92, 116]

const toArt = (box: Box, growX = 0, growY = growX) => ({
  cx: (box.left + box.width / 2) / RIVER_PIXEL,
  cy: (box.top + box.height / 2) / RIVER_PIXEL,
  hw: box.width / RIVER_PIXEL / 2 + growX,
  hh: box.height / RIVER_PIXEL / 2 + growY,
})

/** Distancia de un punto a un tramo recto */
function distanceToSegment(x: number, y: number, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(x - a.x - dx * t, y - a.y - dy * t)
}

/** Píxeles que hay hasta el borde de un rectángulo redondeado (positivo dentro) */
function insideBox(x: number, y: number, box: ReturnType<typeof toArt>, radius: number): number {
  const r = Math.min(radius, box.hw, box.hh)
  const qx = Math.abs(x - box.cx) - box.hw + r
  const qy = Math.abs(y - box.cy) - box.hh + r
  return r - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0)
}

/**
 * `axisX` da el eje del río a cada altura (px CSS): la hierba llega hasta él y el agua tapa lo que sobra.
 * Con null (escritorio) el claro va suelto y solo lo une al río su `neck`.
 */
export function paintGrove(spot: GroveSpot, axisX: ((y: number) => number) | null, seed = 1): Grove {
  const { pool, text, side, kind, bay, beach, zoom = 1, isPrinted } = spot
  // Sin río que se ensanche, la balsa se queda en charca
  const isPond = !kind || (kind.theme === 'raft' && !bay)
  const pad = isPond ? PAD : PLOT_PAD * zoom
  const neck = spot.neck && { x: spot.neck.x / RIVER_PIXEL, y: spot.neck.y / RIVER_PIXEL }
  const boxes = pool ? [pool, text] : [text]
  /** La hierba se abre para abrazar la arena */
  const neckHalf = beach ? beach.reach / RIVER_PIXEL + 5 : NECK_HALF
  const toRiver = side === 'left' ? 1 : -1
  const top = Math.floor(Math.min(...boxes.map((b) => b.top / RIVER_PIXEL), neck?.y ?? Infinity)) - pad
  const bottom = Math.ceil(Math.max(...boxes.map((b) => (b.top + b.height) / RIVER_PIXEL), neck?.y ?? 0)) + pad
  const rows = bottom - top
  const axis = axisX && Float32Array.from({ length: rows }, (_, y) => axisX((top + y + 0.5) * RIVER_PIXEL) / RIVER_PIXEL)
  const near = Math.min(...boxes.map((b) => b.left / RIVER_PIXEL), neck?.x ?? Infinity) - pad
  const far = Math.max(...boxes.map((b) => (b.left + b.width) / RIVER_PIXEL), neck?.x ?? 0) + pad
  const left = Math.floor(side === 'left' || !axis ? near : Math.min(near, ...axis))
  const right = Math.ceil(side === 'left' && axis ? Math.max(far, ...axis) : far)
  const cols = right - left
  const size = cols * rows

  const shape15 = noiseField(cols, rows, 15, seed)
  const shape5 = noiseField(cols, rows, 5, seed + 1)
  const patch23 = noiseField(cols, rows, 23, seed + 2)
  const patch8 = noiseField(cols, rows, 8, seed + 3)

  const poolArea = pool && toArt(bay ?? pool, isPond ? 13 : (bay ? 17 : kind?.theme === 'slab' ? 25 : 21) * zoom)
  const poolShape = pool && isPond ? toArt(pool, -1) : null
  const poolRadius = poolShape ? poolShape.hh * 0.68 : 0
  const textArea = isPond ? toArt(text, 11, 9) : toArt(text, 5, 8)
  const textShade = toArt(text, 3, 2)
  // Lengua de hierba que une el claro con la orilla
  const middle = (poolArea ?? textArea).cy
  const reach = pool ? 30 : 20
  const start = { x: textArea.cx, y: middle }

  const depths = new Float32Array(size)
  /** Distancia al borde de la charca: negativa dentro del agua */
  const banks = new Float32Array(size).fill(1e3)
  const shades = new Float32Array(size)
  const pixels = new Uint32Array(size)

  for (let row = 0; row < rows; row++) {
    const y = top + row + 0.5
    for (let col = 0; col < cols; col++) {
      const x = left + col + 0.5
      const index = row * cols + col
      const wobble = (shape15[index] - 0.5) * 13 + (shape5[index] - 0.5) * 5
      let depth = insideBox(x, y, textArea, 16)
      if (poolArea) depth = blendMax(depth, insideBox(x, y, poolArea, 30), 14)
      if (neck) depth = blendMax(depth, NECK_HALF - distanceToSegment(x, y, start, neck), 18)
      if (neck && beach) depth = blendMax(depth, neckHalf - Math.hypot(x - neck.x, y - neck.y), 14)
      if (axis) {
        const beyond = (x - (poolArea ?? textArea).cx) * toRiver
        if (beyond > 0) depth = blendMax(depth, reach - Math.abs(y - middle), 18)
        const toAxis = (axis[row] - x) * toRiver
        depth = Math.min(depth + wobble, toAxis + 2)
      } else {
        depth += wobble
      }
      depths[index] = depth
      if (poolShape) banks[index] = -insideBox(x, y, poolShape, poolRadius) - (shape5[index] - 0.5) * 3.4 - (shape15[index] - 0.5) * 3
      shades[index] = isPond || axis ? insideBox(x, y, textShade, 10) + (shape5[index] - 0.5) * 5 : -1e3
      if (depth <= 0) continue

      const checker = (col + row) % 2 ? 1 : 0
      const bank = banks[index]
      if (bank < 4.2) {
        pixels[index] = pack(bankColor(bank, checker, noise(col, row, 5)))
        continue
      }
      const rim = Math.min(depth / 3.6, 3.7)
      const patches = ((patch23[index] - 0.5) * 2.6 + (patch8[index] - 0.5) * 1.3) * Math.min(1, depth / 18)
      const dither = (checker ? 0.16 : -0.16) + (noise(col, row, 4) - 0.5) * 0.3
      let level = rim + (depth > 6 ? patches : 0)
      // Bajo las letras la hierba está en sombra, para que se lean
      if (shades[index] > -6) level = Math.min(level, 1.35 + patches * 0.45 + Math.max(0, -shades[index]) * 0.35)
      pixels[index] = pack(GRASS[Math.max(0, Math.min(GRASS.length - 1, Math.round(level + dither)))])
    }
  }

  const { set, line, tuft, pebble } = createBrush(pixels, cols, rows)
  const isFree = (index: number) => shades[index] < -4 && banks[index] > 7
  for (let y = 2; y < rows - 2; y++) {
    for (let x = 2; x < cols - 2; x++) {
      const index = y * cols + x
      const depth = depths[index]
      const roll = noise(x, y, 21)
      // Bajo las letras, solo briznas oscuras: dan textura sin estorbar
      if (depth > 6 && shades[index] >= -4 && banks[index] > 7 && roll < 0.06) {
        set(x, y, GRASS[roll < 0.03 ? 0 : 2])
        set(x, y + 1, GRASS[roll < 0.03 ? 0 : 2])
        continue
      }
      if (depth <= 0.2 || !isFree(index)) continue
      if (depth <= 2 && roll < 0.2) {
        const gx = depths[index + 2] - depths[index - 2]
        const gy = depths[index + cols * 2] - depths[index - cols * 2]
        const slope = Math.hypot(gx, gy) || 1
        const length = 2 + noise(x, y, 22) * 4
        const lean = (noise(x, y, 23) - 0.5) * 5
        const color = GRASS[noise(x, y, 24) > 0.55 ? 3 : 2]
        line(x, y, x - (gx / slope) * length - (gy / slope) * lean, y - (gy / slope) * length + (gx / slope) * lean, () => color)
      } else if (depth > 4 && roll < 0.07) {
        set(x, y, noise(x, y, 25) > 0.4 ? BLADE_LIGHT : GRASS[2])
        set(x + (roll > 0.03 ? 1 : 0), y + 1, GRASS[noise(x, y, 25) > 0.4 ? 5 : 2])
      }
    }
  }
  const scatter = (cell: number, salt: number, place: (x: number, y: number, depth: number, roll: number) => void) => {
    for (let gy = 0; gy * cell < rows; gy++) {
      for (let gx = 0; gx * cell < cols; gx++) {
        const x = Math.round((gx + 0.15 + noise(gx, gy, salt + seed) * 0.7) * cell)
        const y = Math.round((gy + 0.15 + noise(gx, gy, salt + seed + 1) * 0.7) * cell)
        if (x >= cols || y >= rows) continue
        const index = y * cols + x
        if (depths[index] > 2.5 && isFree(index)) place(x, y, depths[index], noise(gx, gy, salt + seed + 2))
      }
    }
  }
  scatter(9, 50, (x, y, depth, roll) => {
    if (depth < 5 || roll > 0.34) return
    const flower = FLOWERS[Math.floor(noise(Math.floor(x / 24), Math.floor(y / 24), 55) * 2.99)]
    set(x, y + 1, GRASS[2])
    if (roll < 0.2) for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) set(x + ox, y + oy, flower.petal)
    set(x, y, roll < 0.2 ? flower.heart : flower.petal)
  })
  scatter(8, 60, (x, y, depth, roll) => {
    if (roll < (depth < 8 ? 0.42 : 0.12)) tuft(x, y, 3 + noise(x, y, 63) * 3)
  })
  scatter(17, 70, (x, y, depth, roll) => {
    if (depth < 10 && roll < 0.4) pebble(x, y, 2 + noise(x, y, 73) * 2.6, 1.8 + noise(x, y, 73) * 2)
  })

  const ground = { left, top, cols, rows, pixels: new Uint8ClampedArray(pixels.buffer) }
  if (pool && !isPond) {
    const onCanvas = (box: Box) => ({
      left: Math.round(box.left / RIVER_PIXEL) - left,
      top: Math.round(box.top / RIVER_PIXEL) - top,
      right: Math.round((box.left + box.width) / RIVER_PIXEL) - left,
      bottom: Math.round((box.top + box.height) / RIVER_PIXEL) - top,
    })
    const [floor, front] = [new Uint32Array(size), new Uint32Array(size)]
    paintPlot(kind, {
      floor, front, cols, rows, seed, zoom, isPrinted,
      pool: onCanvas(pool),
      text: onCanvas(text),
      shore: neck && { x: neck.x - left, y: neck.y - top },
      beach: beach && { normalX: beach.normalX, normalY: beach.normalY, reach: beach.reach / RIVER_PIXEL, half: beach.half / RIVER_PIXEL },
    })
    // También en el claro: si no, el viento sembraría briznas donde hay suelo
    floor.forEach((color, i) => {
      if (color) pixels[i] = color
    })
    const layer = (source: Uint32Array<ArrayBuffer>) => ({ left, top, cols, rows, pixels: new Uint8ClampedArray(source.buffer) })
    return { ground, floor: layer(floor), rim: layer(front), plants: [] }
  }
  return pool && poolShape
    ? { ground, floor: null, rim: paintRim(pool, ground, pixels, banks), plants: placePlants(poolShape, poolRadius, side, seed) }
    : { ground, floor: null, rim: null, plants: [] }
}

/** De dentro afuera: agua honda, agua clara, espuma, arena mojada y tierra */
function bankColor(bank: number, checker: number, speck: number): Color {
  if (bank < -9) return DEEP
  if (bank < -5) return checker ? DEEP : WATER
  if (bank < -2.6) return WATER
  if (bank < -1) return SHALLOW
  if (bank < 0.4) return speck < 0.16 ? SHALLOW : FOAM
  if (bank < 1.8) return SAND[checker ? 2 : 1]
  if (bank < 3) return speck > 0.8 ? SAND[0] : EARTH[2]
  return EARTH[checker]
}

/** Lo que tapa la captura: transparente en el centro, agua clara en el borde y la hierba en las esquinas */
function paintRim(pool: Box, ground: PixelLayer, source: Uint32Array, banks: Float32Array): PixelLayer {
  const left = Math.floor(pool.left / RIVER_PIXEL) - RIM_PAD
  const top = Math.floor(pool.top / RIVER_PIXEL) - RIM_PAD
  const cols = Math.ceil(pool.width / RIVER_PIXEL) + RIM_PAD * 2
  const rows = Math.ceil(pool.height / RIVER_PIXEL) + RIM_PAD * 2
  const pixels = new Uint32Array(cols * rows)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      // Fuera de la captura ya se ve el claro de abajo
      const outside = x < RIM_PAD - 1 || y < RIM_PAD - 1 || x > cols - RIM_PAD || y > rows - RIM_PAD
      const gx = left + x - ground.left
      const gy = top + y - ground.top
      if (gx < 0 || gy < 0 || gx >= ground.cols || gy >= ground.rows) continue
      const index = gy * ground.cols + gx
      const bank = banks[index]
      if (outside && bank > 4.2) continue
      if (bank < -1) {
        // El agua se aclara hacia dentro hasta dejar ver la web
        // y la franja de agua es casi opaca, para que una web blanca no se confunda con la espuma
        const alpha = bank < -8.5 ? 0 : bank < -6.5 ? 64 : bank < -4.6 ? 150 : bank < -2.4 ? 225 : 255
        const tone = bank < -4.6 ? DEEP : bank < -2.4 ? WATER : SHALLOW
        if (alpha) pixels[y * cols + x] = ((pack(tone) & 0xffffff) | (alpha << 24)) >>> 0
        continue
      }
      pixels[y * cols + x] = source[index]
    }
  }
  return { left, top, cols, rows, pixels: new Uint8ClampedArray(pixels.buffer) }
}

/** Piedras a rachas por toda la orilla, juncos arriba y flores abajo */
function placePlants(shape: ReturnType<typeof toArt>, radius: number, side: Side, seed: number): GrovePlant[] {
  const plants: GrovePlant[] = []
  const STEPS = 34
  const r = Math.min(radius, shape.hw, shape.hh)
  for (let i = 0; i < STEPS; i++) {
    const roll = noise(i, seed, 200)
    const angle = ((i + noise(i, seed, 201) * 0.5) / STEPS) * Math.PI * 2
    // Del centro hacia fuera hasta topar con la orilla
    const [dx, dy] = [Math.cos(angle) * (shape.hw / shape.hh), Math.sin(angle)]
    const length = Math.hypot(dx, dy)
    let reach = 0
    while (insideBox(shape.cx + (dx / length) * reach, shape.cy + (dy / length) * reach, shape, r) > -3) reach += 1
    const spot = {
      x: (shape.cx + (dx / length) * reach) * RIVER_PIXEL,
      y: (shape.cy + (dy / length) * reach) * RIVER_PIXEL,
      variant: Math.floor(noise(i, seed, 202) * 24),
    }
    const inland = side === 'left' ? -dx : dx
    const [isTop, isBottom] = [dy < -0.55, dy > 0.55]
    if (isTop && inland > 0.3 && roll > 0.35) plants.push({ ...spot, kind: 'cattails', size: 38, rotation: (roll - 0.7) * 0.6 })
    else if (roll > 0.8) plants.push({ ...spot, kind: 'flowers', size: 28, rotation: (roll - 0.9) * 2 })
    // El borde de abajo queda más despejado: ahí empieza el nombre
    else if (noise(Math.floor(i / 3), seed, 203) > (isBottom ? 0.5 : 0.28)) {
      plants.push({ ...spot, kind: 'rock', size: 20 + noise(i, seed, 204) * 11, rotation: Math.floor(roll * 5) * (Math.PI / 2) })
    }
  }
  return plants.sort((a, b) => a.y - b.y)
}
