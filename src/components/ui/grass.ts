// Briznas de hierba para la GPU: dónde nace cada una, hacia dónde mira en reposo y cuánto cede al viento.
// Cada brizna son dos trazos (raíz → mitad → punta) que el shader dobla. Módulo puro (sin DOM ni WebGL).

/** Vértices de cada brizna */
export const BLADE_VERTICES = 4
/** Lo que alcanza una brizna tumbada, en píxeles de arte: aire que hay que dejar alrededor */
export const BLADE_REACH = 10
/** Precisión con la que se guarda la postura de reposo: 1/16 de píxel */
export const REST_SCALE = 16

export interface Blades {
  count: number
  /** Raíz (x, y) en píxeles de arte, por vértice */
  roots: Int16Array<ArrayBuffer>
  /** Postura en reposo (x, y) desde la raíz, por vértice, en 1/REST_SCALE de píxel */
  rests: Int8Array<ArrayBuffer>
  /** Por vértice: altura en la brizna (0..255), brillo, azar de su mata y cuánto cede al viento */
  traits: Uint8Array<ArrayBuffer>
  /** Primera brizna de cada fila de píxeles, más el total al final: permite pintar solo lo que se ve */
  rows: Uint32Array
}

export interface Tuft {
  x: number
  y: number
  blades: number
  /** Largo de las briznas, en píxeles de arte */
  length: number
  /** Giro de la mata (radianes) */
  turn: number
  /** Azar propio (0..1) */
  own: number
  /** Cuánto destaca (0..1) y cuánto cede al viento (0..1) */
  glow: number
  give: number
}

type Noise = (i: number, seed: number) => number

/** Junta matas y las convierte en los datos que lee el shader. `height`, filas del trozo que cubren */
export function plantTufts(tufts: Tuft[], height: number, noise: Noise): Blades {
  const count = tufts.reduce((sum, tuft) => sum + tuft.blades, 0)
  const rows = new Uint32Array(height + 1)
  const rowOf = (tuft: Tuft) => Math.max(0, Math.min(height - 1, tuft.y))
  for (const tuft of tufts) rows[rowOf(tuft) + 1] += tuft.blades
  for (let y = 0; y < height; y++) rows[y + 1] += rows[y]

  const next = rows.slice(0, height)
  const roots = new Int16Array(count * BLADE_VERTICES * 2)
  const rests = new Int8Array(count * BLADE_VERTICES * 2)
  const traits = new Uint8Array(count * BLADE_VERTICES * 4)
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 255)))
  tufts.forEach((tuft, index) => {
    for (let b = 0; b < tuft.blades; b++) {
      const angle = tuft.turn + (b / tuft.blades) * Math.PI * 2 + (noise(index * 7 + b, 1) - 0.5) * 0.9
      const length = tuft.length * (0.72 + noise(index * 7 + b, 2) * 0.5)
      const rest = [Math.cos(angle) * length, Math.sin(angle) * length].map((v) => Math.max(-127, Math.min(127, Math.round(v * REST_SCALE))))
      const blade = next[rowOf(tuft)]++
      for (let i = 0; i < BLADE_VERTICES; i++) {
        const vertex = blade * BLADE_VERTICES + i
        roots.set([tuft.x, tuft.y], vertex * 2)
        rests.set(rest, vertex * 2)
        // Dos trazos seguidos: 0 → ½ y ½ → 1
        traits.set([byte((i + 1 >> 1) / 2), byte(tuft.glow), byte(tuft.own), byte(tuft.give)], vertex * 4)
      }
    }
  })
  return { count, roots, rests, traits, rows }
}

/** Briznas (primera y cuántas) que asoman entre dos filas */
export function bladesBetween({ rows }: Blades, from: number, to: number): { first: number; count: number } {
  const last = rows.length - 1
  const start = rows[Math.max(0, Math.min(last, Math.floor(from) - BLADE_REACH))]
  const end = rows[Math.max(0, Math.min(last, Math.ceil(to) + BLADE_REACH))]
  return { first: start, count: Math.max(0, end - start) }
}

/** ¿Es hierba este color? Los verdes: tierra, arena, piedras y flores se quedan quietas */
export const isGrassColor = (r: number, g: number, b: number, a: number) => a > 0 && g > r + 6 && g >= b - 3

/** Lado de la celda en la que cabe una mata del prado */
const MEADOW_CELL = 3.4

/** Siembra briznas en lo verde de un dibujo ya pintado (prado y pozas) */
export function plantOnGreen(pixels: Uint8ClampedArray, cols: number, rows: number, noise: (x: number, y: number, seed: number) => number): Blades {
  const tufts: Tuft[] = []
  for (let gy = 0; gy * MEADOW_CELL < rows; gy++) {
    for (let gx = 0; gx * MEADOW_CELL < cols; gx++) {
      const x = Math.floor((gx + noise(gx, gy, 81)) * MEADOW_CELL)
      const y = Math.floor((gy + noise(gx, gy, 82)) * MEADOW_CELL)
      if (x >= cols || y >= rows) continue
      const i = (y * cols + x) * 4
      if (!isGrassColor(pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]) || noise(gx, gy, 83) > 0.85) continue
      tufts.push({
        x,
        y,
        blades: noise(gx, gy, 84) > 0.7 ? 2 : 1,
        length: 3 + noise(gx, gy, 85) * 2.4,
        turn: noise(gx, gy, 86) * Math.PI * 2,
        own: noise(gx, gy, 87),
        glow: 0.7 + noise(gx, gy, 88) * 0.3,
        give: 1,
      })
    }
  }
  return plantTufts(tufts, rows, (i, seed) => noise(i, seed, 89))
}
