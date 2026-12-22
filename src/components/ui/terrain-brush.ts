// Paleta, ruido y pinceles con los que se pinta la tierra: los comparten el prado de los patos y las
// pozas de proyecto, para que toda la hierba sea la misma. Módulo puro (sin DOM).

export type Color = readonly [number, number, number]

// Verdes de tree.webp y bush.webp, del más oscuro (borde) al más claro
export const GRASS: Color[] = [[28, 47, 49], [39, 68, 63], [51, 90, 71], [64, 110, 72], [76, 125, 73], [92, 141, 74]]
export const BLADE_LIGHT: Color = [123, 165, 82]
export const BLADE_TIP: Color = [160, 185, 92]
export const EARTH: Color[] = [[79, 66, 55], [107, 87, 66], [128, 105, 76], [146, 122, 87]]
/** Los mismos tonos de arena que pinta el shader del río, para que no se note dónde acaba uno y empieza el otro */
export const SAND: Color[] = [[168, 138, 94], [184, 153, 104], [199, 168, 115], [212, 184, 132]]
export const ROCK = { outline: [59, 49, 48], dark: [90, 80, 77], base: [117, 107, 102], light: [140, 131, 122] } as const
export const FLOWERS: { petal: Color; heart: Color }[] = [
  { petal: [233, 240, 234], heart: [229, 184, 74] },
  { petal: [232, 196, 84], heart: [185, 120, 46] },
  { petal: [217, 138, 164], heart: [241, 217, 160] },
]

export function noise(x: number, y: number, seed = 0): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return n - Math.floor(n)
}

export function smoothNoise(x: number, y: number, scale: number, seed = 0): number {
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
export function noiseField(cols: number, rows: number, scale: number, seed: number): Float32Array {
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
export function blendMax(a: number, b: number, softness: number): number {
  const h = Math.max(softness - Math.abs(a - b), 0) / softness
  return Math.max(a, b) + (h * h * softness) / 4
}

/** Color en el orden de bytes de ImageData (todos los navegadores actuales son little-endian) */
export const pack = ([r, g, b]: Color) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0

/** Pinceles sobre un lienzo de `cols` × `rows` píxeles de arte */
export function createBrush(pixels: Uint32Array, cols: number, rows: number) {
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

  return { set, line, tuft, pebble }
}
