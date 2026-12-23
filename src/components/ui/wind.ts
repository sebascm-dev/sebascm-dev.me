// Ráfagas de viento sobre la hierba: una mancha que avanza con la misma dirección que las nubes y, dentro
// de ella, olas que doblan las briznas y les enseñan el envés, más claro. Módulo puro (sin DOM).
// Posiciones en píxeles CSS relativos al Hero; las zonas a repintar, en píxeles de arte.

import type { GroundArea, GroundBox } from './ground'
import { RIVER_PIXEL } from './river-geometry'
import { smoothNoise } from './terrain-brush'

type Random = () => number

/** Hacia dónde sopla: a la derecha y un poco hacia abajo */
export const WIND = { x: 0.985, y: 0.174 }

export interface Gust {
  /** Centro al nacer */
  x: number
  y: number
  /** Medio largo en la dirección del viento y medio ancho de través */
  along: number
  across: number
  /** Píxeles por segundo */
  speed: number
  /** Segundos */
  born: number
  life: number
  seed: number
}

export interface Breeze {
  /** Cuánto se vence la hierba (0..1) y cuánto brilla (0..1) en un punto */
  sample: (x: number, y: number) => { lean: number; shine: number }
  /** Zonas donde sopla, en píxeles de arte */
  areas: GroundArea[]
}

/** Distancia entre dos olas de una misma ráfaga, y lo que corren por delante de ella (px/s) */
const WAVE = 92
const WAVE_SPEED = 60
const FADE_IN = 0.55
const FADE_OUT = 1
/** Aire de más en cada zona, para las puntas que se salen */
const MARGIN = 10

const between = (random: Random, min: number, max: number) => min + random() * (max - min)
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const soften = (t: number) => t * t * (3 - 2 * t)

/** Cuántas ráfagas pueden coincidir: en el móvil, una; en un monitor ancho, tres en zonas distintas */
export const gustLanes = (width: number) => clamp(Math.round(width / 760), 1, 3)
/** Segundos de calma entre una ráfaga y la siguiente de su misma zona */
export const nextGustDelay = (random: Random) => between(random, 1.8, 6)

/** Una ráfaga que cruza la parte del suelo que se ve */
export function planGust(view: GroundBox, now: number, random: Random): Gust {
  const scale = clamp(view.width / 1300, 0.55, 1)
  const life = between(random, 2.8, 4)
  const speed = between(random, 190, 270) * scale
  const travel = speed * life
  return {
    // Nace a contraviento de su zona, para que el centro del recorrido caiga dentro de la vista
    x: view.left + between(random, 0.08, 0.92) * view.width - (WIND.x * travel) / 2,
    y: view.top + between(random, 0.08, 0.92) * view.height - (WIND.y * travel) / 2,
    along: between(random, 150, 210) * scale,
    across: between(random, 120, 200) * scale,
    speed,
    born: now,
    life,
    seed: Math.floor(random() * 1000),
  }
}

export const isGustOver = (gust: Gust, now: number) => now >= gust.born + gust.life

function placeGust(gust: Gust, now: number) {
  const age = now - gust.born
  const power = soften(clamp(Math.min(age / FADE_IN, (gust.life - age) / FADE_OUT), 0, 1))
  return { age, power, x: gust.x + WIND.x * gust.speed * age, y: gust.y + WIND.y * gust.speed * age }
}

function gustArea(gust: Gust, now: number): GroundArea {
  const { x, y } = placeGust(gust, now)
  const reach = { x: gust.along * WIND.x + gust.across * WIND.y, y: gust.along * WIND.y + gust.across * WIND.x }
  const left = Math.floor((x - reach.x) / RIVER_PIXEL) - MARGIN
  const top = Math.floor((y - reach.y) / RIVER_PIXEL) - MARGIN
  return {
    x: left,
    y: top,
    width: Math.ceil((x + reach.x) / RIVER_PIXEL) + MARGIN - left,
    height: Math.ceil((y + reach.y) / RIVER_PIXEL) + MARGIN - top,
  }
}

/** El viento que hace en un instante; null si está en calma */
export function createBreeze(gusts: Gust[], now: number): Breeze | null {
  const live = gusts.filter((gust) => now >= gust.born && !isGustOver(gust, now))
  if (live.length === 0) return null
  const placed = live.map((gust) => ({ ...gust, ...placeGust(gust, now) }))
  return {
    areas: live.map((gust) => gustArea(gust, now)),
    sample(x, y) {
      let lean = 0
      let shine = 0
      for (const gust of placed) {
        const dx = x - gust.x
        const dy = y - gust.y
        const u = dx * WIND.x + dy * WIND.y
        const v = dy * WIND.x - dx * WIND.y
        const distance = Math.hypot(u / gust.along, v / gust.across)
        if (distance >= 1) continue
        // Borde deshilachado y olas curvas: que no se adivine el óvalo
        const ragged = smoothNoise(x + gust.seed, y, 58, 11)
        const envelope = gust.power * soften(clamp((1 - distance) * 1.7 + (ragged - 0.5) * 0.7, 0, 1)) * soften(clamp((1 - distance) * 6, 0, 1))
        const crest = 0.5 + 0.5 * Math.sin(((u - gust.age * WAVE_SPEED) / WAVE) * Math.PI * 2 + (smoothNoise(v + gust.seed, u * 0.25, 74, 12) - 0.5) * 6)
        lean = Math.max(lean, envelope * (0.35 + 0.65 * crest))
        shine = Math.max(shine, envelope * crest * crest)
      }
      return { lean, shine }
    },
  }
}

/** Lado (píxeles de arte) de la rejilla en la que se muestrea el viento */
const CELL = 4

/** El viento de una zona ya muestreado: leerlo píxel a píxel sale barato. Entra en píxeles de arte */
export function breezeOver(area: GroundArea, breeze: Breeze) {
  const across = Math.ceil(area.width / CELL) + 2
  const down = Math.ceil(area.height / CELL) + 2
  const lean = new Float32Array(across * down)
  const shine = new Float32Array(across * down)
  for (let i = 0; i < lean.length; i++) {
    const wind = breeze.sample((area.x + (i % across) * CELL) * RIVER_PIXEL, (area.y + Math.floor(i / across) * CELL) * RIVER_PIXEL)
    lean[i] = wind.lean
    shine[i] = wind.shine
  }
  const read = (field: Float32Array) => (x: number, y: number) => {
    const fx = clamp((x - area.x) / CELL, 0, across - 1.001)
    const fy = clamp((y - area.y) / CELL, 0, down - 1.001)
    const gx = fx | 0
    const gy = fy | 0
    const i = gy * across + gx
    const top = field[i] + (field[i + 1] - field[i]) * (fx - gx)
    const bottom = field[i + across] + (field[i + across + 1] - field[i + across]) * (fx - gx)
    return top + (bottom - top) * (fy - gy)
  }
  return { lean: read(lean), shine: read(shine) }
}

/** Trozo común de dos zonas, o null si no se tocan */
export function overlap(a: GroundArea, b: GroundArea): GroundArea | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const width = Math.min(a.x + a.width, b.x + b.width) - x
  const height = Math.min(a.y + a.height, b.y + b.height) - y
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

/* ------------------------------------------ Hierba ya pintada (prado y pozas) --- */

/** Marca los píxeles que son hierba: los verdes. Tierra, arena, piedras y flores se quedan quietas */
export function grassMask(pixels: Uint8ClampedArray): Uint8Array {
  return Uint8Array.from({ length: pixels.length / 4 }, (_, i) => {
    const [r, g, b, a] = [pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2], pixels[i * 4 + 3]]
    if (a === 0) return HOLLOW
    return g > r + 6 && g >= b - 3 ? GRASS : FIRM
  })
}

const FIRM = 0
const GRASS = 1
/** Transparente: hasta ahí pueden asomar las briznas del borde */
const HOLLOW = 2
/** Lo más que se desplaza una brizna, en píxeles de arte */
const SWAY = 2.4

/**
 * Mueve la hierba de una capa ya pintada: cada píxel se lee un poco a contraviento, y en la cresta de la
 * ola se aclara. `layer` va en píxeles de arte relativos al Hero, igual que `area`, que ha de caber en ella.
 */
export function swayGrass(
  source: Uint8ClampedArray,
  mask: Uint8Array,
  layer: GroundArea,
  area: GroundArea,
  breeze: Breeze
): Uint8ClampedArray<ArrayBuffer> {
  const from = new Uint32Array(source.buffer, source.byteOffset, source.length / 4)
  const out = new Uint32Array(area.width * area.height)
  const { lean, shine } = breezeOver(area, breeze)
  for (let y = area.y; y < area.y + area.height; y++) {
    for (let x = area.x; x < area.x + area.width; x++) {
      const i = (y - layer.y) * layer.width + x - layer.x
      const o = (y - area.y) * area.width + x - area.x
      out[o] = from[i]
      if (mask[i] === FIRM) continue
      const push = lean(x, y) * SWAY
      const shift = Math.round(push)
      const column = x - layer.x - shift
      if (shift > 0 && column >= 0) {
        const upwind = i - shift
        if (mask[upwind] !== FIRM) out[o] = from[upwind]
      }
      // En dos escalones y con tramado, para que el brillo sea de píxel y no un degradado
      const light = shine(x, y) + ((x + y) % 2 ? 0.1 : -0.1)
      if (light < 0.34 || out[o] >>> 24 === 0) continue
      const gain = light > 0.68 ? 1.3 : 1.15
      const color = out[o]
      const lift = (shiftBits: number) => Math.min(255, Math.round(((color >>> shiftBits) & 255) * gain)) << shiftBits
      out[o] = ((color & 0xff000000) | lift(16) | lift(8) | lift(0)) >>> 0
    }
  }
  return new Uint8ClampedArray(out.buffer)
}
