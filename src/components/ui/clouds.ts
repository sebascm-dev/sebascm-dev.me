// Sombras de nubes grandes: su dibujo y por dónde pasan. Módulo puro (sin DOM).

import { seededRandom } from './ambience'
import { noise, noiseField } from './terrain-brush'
import { RIVER_PIXEL } from './river-geometry'

export interface CloudLane {
  /** Borde de arriba, en píxeles CSS relativos al Hero */
  top: number
  /** Segundos que tarda en cruzar de lado a lado */
  seconds: number
  /** Por dónde va al entrar (0..1) */
  phase: number
  shape: number
}

/** Dos siluetas bastan: nunca pasan seguidas por el mismo sitio */
export const CLOUD_SHAPES = 2
/** Píxeles por segundo */
const DRIFT = 34

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** Una nube tapa más de media pantalla: en píxeles CSS y siempre múltiplo del píxel de arte */
export function cloudSize(width: number): { width: number; height: number } {
  const wide = Math.round(clamp(width * 0.62, 640, 1500) / RIVER_PIXEL) * RIVER_PIXEL
  return { width: wide, height: Math.round((wide * 0.58) / RIVER_PIXEL) * RIVER_PIXEL }
}

/**
 * Reparte las nubes a lo alto de la página, desfasadas para que siempre haya sol y sombra a la vez.
 * Siempre sale lo mismo para el mismo tamaño: así las capas que las pintan van a la par.
 */
export function planClouds(width: number, height: number): CloudLane[] {
  const size = cloudSize(width)
  const count = Math.max(2, Math.round(height / (size.height * 0.95)))
  const random = seededRandom(11)
  return Array.from({ length: count }, (_, i) => {
    const middle = ((i + 0.5) / count) * height + (random() - 0.5) * size.height * 0.3
    return {
      top: Math.round((middle - size.height / 2) / RIVER_PIXEL) * RIVER_PIXEL,
      seconds: (width + size.width) / (DRIFT * (0.88 + random() * 0.24)),
      phase: (0.36 + i * 0.47) % 1,
      shape: i % CLOUD_SHAPES,
    }
  })
}

/** Tinta de la sombra: azulada, como toda sombra a pleno sol */
const INK = [6, 16, 24]
/** Lo opaca que es la orla; dentro, del todo */
const RIM_ALPHA = 0.55

/** Sombra de una nube vista desde arriba: cuerpo entero y orla tramada. Medidas en píxeles de arte */
export function paintCloud(cols: number, rows: number, shape: number): Uint8ClampedArray<ArrayBuffer> {
  const random = seededRandom(31 + shape * 7)
  // Bultos encadenados a lo largo del viento: los del medio, mayores
  const lumps = Array.from({ length: 8 }, (_, i) => {
    const t = (i + 0.5) / 8
    const bulk = Math.sin(t * Math.PI)
    return {
      x: cols * (0.13 + t * 0.74),
      y: rows * (0.5 + (random() - 0.5) * 0.34 * bulk),
      radius: rows * (0.17 + bulk * (0.15 + random() * 0.12)),
    }
  })
  const [n46, n17, n6] = [noiseField(cols, rows, 46, 61 + shape), noiseField(cols, rows, 17, 63 + shape), noiseField(cols, rows, 6, 65 + shape)]
  const pixels = new Uint8ClampedArray(cols * rows * 4)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      let depth = -Infinity
      for (const lump of lumps) depth = Math.max(depth, lump.radius - Math.hypot(x - lump.x, y - lump.y))
      depth += (n46[i] - 0.5) * 46 + (n17[i] - 0.5) * 20 + (n6[i] - 0.5) * 7
      // Nada llega al borde del lienzo: se vería el corte
      depth = Math.min(depth, (Math.min(x, y, cols - 1 - x, rows - 1 - y) - 6) * 1.5)
      const dither = ((x + y) % 2 ? 3.5 : -3.5) + (noise(x, y, 67) - 0.5) * 4
      const alpha = depth + dither > 15 ? 1 : depth + dither > 0 ? RIM_ALPHA : 0
      if (!alpha) continue
      pixels.set(INK, i * 4)
      pixels[i * 4 + 3] = Math.round(alpha * 255)
    }
  }
  return pixels
}
