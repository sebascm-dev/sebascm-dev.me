// Genera los fondos propios del estudio de mockups (/admin/mockups).
//
//   node scripts/mockup-backgrounds.mjs            todos
//   node scripts/mockup-backgrounds.mjs glass-3    solo los que empiecen así
//
// Todo sale de ruido y degradados: no hay fotos ni imágenes de terceros que
// licenciar. Cada fondo tiene su semilla, así que repetir el script da
// exactamente los mismos archivos. Se reparte entre los núcleos disponibles
// dejando dos libres, para no bloquear el equipo.

import { mkdir } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import sharp from 'sharp'

const OUT = process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images', 'mockups', 'fondos')
const W = Number(process.env.WIDTH ?? 2560)
const H = (W * 3) / 4

// ─── Ruido ──────────────────────────────────────────────────────────────────

function mulberry(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ruido de gradiente 2D (Perlin) con su propia permutación; devuelve −1..1. */
function makeNoise(seed) {
  const next = mulberry(seed)
  const p = Uint8Array.from({ length: 256 }, (_, i) => i)
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[p[i], p[j]] = [p[j], p[i]]
  }
  const perm = new Uint8Array(512)
  const gx = new Float32Array(512)
  const gy = new Float32Array(512)
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255]
    const a = (perm[i] / 256) * Math.PI * 2
    gx[i] = Math.cos(a)
    gy[i] = Math.sin(a)
  }
  return (x, y) => {
    const xf0 = Math.floor(x)
    const yf0 = Math.floor(y)
    const xi = xf0 & 255
    const yi = yf0 & 255
    const xf = x - xf0
    const yf = y - yf0
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10)
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10)
    const aa = perm[xi] + yi
    const ba = perm[xi + 1] + yi
    const n00 = gx[aa] * xf + gy[aa] * yf
    const n10 = gx[ba] * (xf - 1) + gy[ba] * yf
    const n01 = gx[aa + 1] * xf + gy[aa + 1] * (yf - 1)
    const n11 = gx[ba + 1] * (xf - 1) + gy[ba + 1] * (yf - 1)
    const a = n00 + u * (n10 - n00)
    const b = n01 + u * (n11 - n01)
    return (a + v * (b - a)) * 1.5
  }
}

function fbm(noise, x, y, octaves) {
  let sum = 0
  let amp = 0.5
  let f = 1
  for (let i = 0; i < octaves; i++) {
    sum += noise(x * f, y * f) * amp
    f *= 2.03
    amp *= 0.5
  }
  return sum
}

// ─── Color ──────────────────────────────────────────────────────────────────
// Los degradados se mezclan en luz lineal: así los cruces entre colores vivos
// no se ensucian de gris como pasa al mezclar en sRGB.

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const parse = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255))

/** Rampa de 1024 pasos a partir de paradas repartidas por igual. */
function ramp(hexes) {
  const stops = hexes.map(parse)
  const table = new Float32Array(1024 * 3)
  for (let i = 0; i < 1024; i++) {
    const t = (i / 1023) * (stops.length - 1)
    const k = Math.min(stops.length - 2, Math.floor(t))
    let f = t - k
    f = f * f * (3 - 2 * f)
    for (let c = 0; c < 3; c++) table[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * f
  }
  return (t, out) => {
    const i = (t <= 0 ? 0 : t >= 1 ? 1023 : (t * 1023) | 0) * 3
    out[0] = table[i]
    out[1] = table[i + 1]
    out[2] = table[i + 2]
  }
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

// ─── Generadores ────────────────────────────────────────────────────────────
// Cada uno devuelve una función (u, v, color) con u y v de 0 a 1.

/** Cristal acanalado: un campo de color suave visto a través de varillas. */
function glass({ seed, colors, ribs = 34, angle = 0, bend = 0, strength = 0.16 }) {
  const noise = makeNoise(seed)
  const color = ramp(colors)
  const cos = Math.cos((angle * Math.PI) / 180)
  const sin = Math.sin((angle * Math.PI) / 180)
  return (u, v, out) => {
    const x = (u - 0.5) * 1.333
    const y = v - 0.5
    const across = x * cos + y * sin + bend * y * y + bend * 0.35 * Math.sin(y * 5)
    const cell = across * ribs
    const local = cell - Math.floor(cell) - 0.5
    // Cada varilla actúa como una lente: comprime lo que hay detrás.
    const shift = local * strength * (1 + local * local * 2)
    const sx = x + shift * cos * 3
    const sy = y + shift * sin * 3
    const warp = fbm(noise, sx * 1.1 + 3, sy * 1.1, 2)
    const field = 0.5 + fbm(noise, sx * 1.3 + warp * 1.4, sy * 1.3 - warp, 3) * 1.25
    color(field, out)
    const edge = 1 - smooth(0.3, 0.5, Math.abs(local)) * 0.42
    const glint = smooth(0.12, 0.0, Math.abs(local + 0.27)) * 0.14
    for (let c = 0; c < 3; c++) out[c] = out[c] * edge + glint * (0.25 + out[c])
  }
}

/** Pliegues de seda: capas onduladas con luz en la cresta y sombra al caer. */
function silk({ seed, colors, layers = 7, amp = 0.16, tilt = 0.25, soft = 0.55 }) {
  const noise = makeNoise(seed)
  const color = ramp(colors)
  const next = mulberry(seed + 99)
  const phases = Array.from({ length: layers }, () => next() * 40)
  const above = [0, 0, 0]
  return (u, v, out) => {
    color(v * 0.22, out)
    for (let i = 0; i < layers; i++) {
      const base = 0.2 + (i / layers) * 0.86
      const line =
        base +
        tilt * (u - 0.5) * (i % 2 ? -0.7 : 1) +
        noise(u * 1.5 + phases[i], i * 3.7) * amp +
        noise(u * 0.7 + phases[i] * 2, i * 1.3) * amp * 1.2
      const depth = v - line
      // Sombra que la capa proyecta sobre la que tiene detrás.
      if (depth < 0) {
        const shade = Math.exp(depth * 16) * 0.34
        for (let c = 0; c < 3; c++) out[c] *= 1 - shade
        continue
      }
      const t = (i + 1) / layers
      const body = clamp01(t * 0.86 + (depth / soft) * 0.32 + noise(u * 2 + phases[i], v * 1.6) * 0.09)
      color(body, above)
      const rim = Math.exp(-depth * 60) * 0.32 + Math.exp(-depth * 9) * 0.2
      const cover = smooth(0, 0.0016, depth)
      for (let c = 0; c < 3; c++) {
        const lit = above[c] * (0.8 + rim * 1.6) + rim * 0.06
        out[c] += (lit - out[c]) * cover
      }
    }
  }
}

/** Fluido: ruido deformado por ruido, iluminado como si tuviera relieve. */
function flow({ seed, colors, scale = 0.85, warp = 1.5, relief = 0.9 }) {
  const noise = makeNoise(seed)
  const color = ramp(colors)
  const height = (x, y) => {
    const qx = fbm(noise, x, y, 2)
    const qy = fbm(noise, x + 5.2, y + 1.3, 2)
    return fbm(noise, x + warp * qx + 1.7, y + warp * qy + 9.2, 2)
  }
  return (u, v, out) => {
    const x = u * 1.333 * scale
    const y = v * scale
    const h = height(x, y)
    const e = 0.012
    const dx = (height(x + e, y) - h) / e
    const dy = (height(x, y + e) - h) / e
    color(0.5 + h * 1.35, out)
    // tanh limita la luz: sin él, los pliegues más cerrados se queman.
    const light = Math.tanh((dx * -0.55 + dy * -0.83) * relief * 0.55)
    const spec = Math.max(0, light - 0.45) ** 2 * 0.5
    for (let c = 0; c < 3; c++) out[c] = out[c] * (1 + light * 0.55) + spec
  }
}

const TAU = Math.PI * 2
/** Ancho de un píxel en la escala de `v`, para suavizar los bordes. */
const PIXEL = 1 / H

/** Pétalos: hojas que giran alrededor de un punto y se tapan unas a otras. */
function petals({ seed, colors, count = 9, at = [0, 0.1], twist = 1.5 }) {
  const noise = makeNoise(seed)
  const color = ramp(colors)
  const next = mulberry(seed + 5)
  const starts = Array.from({ length: count }, (_, i) => ((i + (next() - 0.5) * 0.6) / count) * TAU)
  const tones = Array.from({ length: count }, () => (next() - 0.5) * 0.24)
  const under = [0, 0, 0]
  return (u, v, out) => {
    const x = (u - 0.5) * 1.333 - at[0]
    const y = v - 0.5 - at[1]
    const r = Math.hypot(x, y)
    // Todas se tuercen a la vez: si cada una fuera por libre, se cruzarían.
    const angle = Math.atan2(y, x) - twist * r ** 0.75 + noise(x * 1.5 + 4, y * 1.5 + 7) * Math.min(1, r * 2.2) * 0.85
    // El borde que queda justo detrás es el de la hoja que se ve; el de
    // delante, el de la que la tapa.
    let behind = TAU
    let ahead = TAU
    let top = 0
    for (let i = 0; i < count; i++) {
      const gap = (((angle - starts[i]) % TAU) + TAU) % TAU
      if (gap < behind) {
        behind = gap
        top = i
      }
      if (TAU - gap < ahead) ahead = TAU - gap
    }
    const from = behind * r
    const to = ahead * r
    const across = behind / (behind + ahead)
    color(clamp01(0.1 + across * 0.66 + tones[top] + (r - 0.45) * 0.3), out)
    const rim = Math.exp(-from * 110) * 0.42 + Math.exp(-from * 11) * 0.24
    const shade = 1 - 0.36 * Math.exp(-to * 16) - 0.2 * Math.exp(-to * 4)
    color(0.94, under)
    const cover = smooth(0, PIXEL * 2, from)
    for (let c = 0; c < 3; c++) {
      const lit = (out[c] * (0.84 + rim * 1.1) + rim * 0.07) * shade
      out[c] = under[c] * 0.4 + (lit - under[c] * 0.4) * cover
    }
  }
}

/** Discos enormes, cada uno por encima del anterior y con la luz de arriba. */
function discs({ seed, colors, count = 7, from = [-0.25, 0.9], to = [0.35, 0.35], sizes = [1.25, 0.2] }) {
  const color = ramp(colors)
  const next = mulberry(seed)
  const all = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    return { x: lerp(from[0], to[0], t) + (next() - 0.5) * 0.12, y: lerp(from[1], to[1], t) + (next() - 0.5) * 0.08, r: lerp(sizes[0], sizes[1], t ** 0.85), t }
  })
  const above = [0, 0, 0]
  return (u, v, out) => {
    const x = (u - 0.5) * 1.333
    const y = v - 0.5
    color(0.02 + v * 0.1, out)
    for (const disc of all) {
      const dx = x - disc.x
      const dy = y - disc.y
      const far = Math.hypot(dx, dy)
      const depth = disc.r - far
      if (depth < 0) {
        const shade = Math.exp(depth * 11) * 0.36
        for (let c = 0; c < 3; c++) out[c] *= 1 - shade
        continue
      }
      // La luz llega desde arriba a la izquierda.
      const facing = far > 0 ? (-dx * 0.5 - dy * 0.86) / disc.r : 0
      color(clamp01(0.14 + disc.t * 0.74 - facing * 0.2), above)
      const rim = Math.exp(-depth * 120) * 0.5 * clamp01(0.35 + facing) + Math.exp(-depth * 8) * 0.3 * clamp01(facing)
      const cover = smooth(0, PIXEL * 2, depth)
      for (let c = 0; c < 3; c++) {
        const lit = above[c] * (0.88 + rim * 1.5) + rim * 0.08
        out[c] += (lit - out[c]) * cover
      }
    }
  }
}

/** Haces de luz que salen de un punto y se pierden a lo lejos. */
function beams({ seed, colors, at = [0, -0.75], spread = 2.6, reach = 1.25 }) {
  const noise = makeNoise(seed)
  const color = ramp(colors)
  const ahead = Math.atan2(-at[0], -at[1])
  return (u, v, out) => {
    const x = (u - 0.5) * 1.333 - at[0]
    const y = v - 0.5 - at[1]
    const r = Math.hypot(x, y)
    // Se mide desde el centro del lienzo, para que el corte del ángulo quede detrás.
    let angle = Math.atan2(x, y) - ahead
    if (angle > Math.PI) angle -= TAU
    if (angle < -Math.PI) angle += TAU
    const wide = 0.5 + noise(angle * spread + 20, 1.7 + r * 0.3) * 1.2
    const thin = noise(angle * spread * 3.1 + 40, 4.2 + r * 0.5) * 0.32
    const light = clamp01(wide + thin) ** 1.6 * Math.exp(-((r / reach) ** 2)) * Math.exp(-((angle / 0.95) ** 2))
    color(clamp01(light * 1.5), out)
  }
}

/**
 * Velos: telas translúcidas que se pliegan. Se dibujan hilo a hilo, y donde se
 * juntan muchos, en el canto de un pliegue, brillan. Sobre fondo claro tiñen.
 */
function veil({ seed, colors, back, light = false, sheets = 4, gain = 1 }) {
  const next = mulberry(seed)
  const color = ramp(colors)
  const behind = ramp(back)
  // Por punto, el color de los hilos que pasan y, en el cuarto canal, cuántos.
  const amount = new Float32Array(W * H * 4)
  const threads = Math.round(H * 2.4)
  const tint = [0, 0, 0]
  for (let k = 0; k < sheets; k++) {
    const between = (a, b) => a + next() * (b - a)
    const w = [between(2.2, 4.2), between(4.5, 7.5), between(1.2, 2.4)]
    const p = [between(0, TAU), between(0, TAU), between(0, TAU)]
    const turn = [between(1.6, 3.4), between(-4.2, -2.2), between(0.6, 1.6)]
    const amp = [between(0.14, 0.26), between(0.04, 0.09), between(0.12, 0.24)]
    const middle = lerp(0.16, 0.84, (k + between(0.2, 0.8)) / sheets)
    const lean = between(-0.55, 0.1)
    const wide = between(0.16, 0.38)
    const start = k / sheets
    for (let i = 0; i < threads; i++) {
      const s = (i + next()) / threads
      const fade = Math.sin(Math.PI * s) ** 0.6
      for (let px = 0; px < W; px++) {
        const u = px / W
        const y =
          middle + lean * (u - 0.5) + (s - 0.5) * wide +
          amp[0] * Math.sin(w[0] * u + p[0] + turn[0] * s) +
          amp[1] * Math.sin(w[1] * u + p[1] + turn[1] * s) +
          amp[2] * Math.sin(w[2] * u + p[2] + turn[2] * s) * (s - 0.3)
        const row = y * H
        const r0 = Math.floor(row)
        if (r0 < 0 || r0 >= H - 1) continue
        if ((px & 7) === 0) color(clamp01(start * 0.5 + s * 0.5 + (u - 0.5) * 0.35), tint)
        const f = row - r0
        const a = (r0 * W + px) * 4
        const b = a + W * 4
        for (let c = 0; c < 4; c++) {
          const v = (c < 3 ? tint[c] : 1) * fade
          amount[a + c] += v * (1 - f)
          amount[b + c] += v * f
        }
      }
    }
  }
  const scale = (gain * 0.16 * H) / threads
  return (u, v, out) => {
    behind(v * 0.8 + u * 0.2, out)
    const i = (Math.min(H - 1, (v * H) | 0) * W + Math.min(W - 1, (u * W) | 0)) * 4
    const total = amount[i + 3]
    if (total === 0) return
    const cover = 1 - Math.exp(-total * scale)
    for (let c = 0; c < 3; c++) out[c] = light ? lerp(out[c], amount[i + c] / total, cover) : out[c] + (1 - out[c]) * (1 - Math.exp(-amount[i + c] * scale))
  }
}

/** Paisaje: cielo, sol opcional y cordilleras que se aclaran con la distancia. */
function land({ seed, sky, near, far, sun, ridges = 6, horizon = 0.5, rough = 1, dunes = false }) {
  const noise = makeNoise(seed)
  const skyRamp = ramp(sky)
  const farC = parse(far)
  const nearC = parse(near)
  const sunC = sun ? parse(sun.color) : null
  return (u, v, out) => {
    const cloud = fbm(noise, u * 2.2 + 11, v * 7, 4)
    skyRamp(clamp01(v / (horizon + 0.12) + cloud * 0.12), out)
    if (sunC) {
      const d = Math.hypot((u - sun.x) * 1.333, v - sun.y)
      const disc = smooth(sun.r, sun.r - 0.003, d)
      const glow = Math.exp(-d * 5.5) * 0.55
      for (let c = 0; c < 3; c++) out[c] += (sunC[c] - out[c]) * Math.min(1, disc + glow)
    }
    for (let i = 0; i < ridges; i++) {
      const t = i / (ridges - 1)
      const base = horizon + t ** 1.35 * (1 - horizon) * 0.86
      const size = (0.05 + t * 0.12) * rough
      const f = 1.7 - t * 0.7
      const shape = dunes
        ? 0.6 * noise(u * f * 1.3 + i * 9.1, i * 4.4) + 0.4 * (1 - Math.abs(noise(u * f + i * 5.3, i * 2.2)) * 2)
        : fbm(noise, u * f * 2 + i * 7.3, i * 5.1, 6) * 1.7
      const line = base - shape * size
      const depth = v - line
      if (depth < 0) continue
      const cover = smooth(0, 0.0014, depth)
      // La bruma se acumula en el pie de cada cordillera.
      const haze = smooth(0, 0.3 - t * 0.12, depth) * (1 - t) * 0.6
      const grain = dunes
        ? noise(u * 3 + depth * 6 + i, v * 5) * 0.12
        : fbm(noise, u * 16 + i * 3, v * 22, 3) * 0.2 * t
      const lit = 1 + grain + Math.exp(-depth * 40) * 0.16
      for (let c = 0; c < 3; c++) {
        const body = (farC[c] + (nearC[c] - farC[c]) * t) * lit
        const col = body + (farC[c] * 1.12 - body) * haze
        out[c] += (col - out[c]) * cover
      }
    }
  }
}

/** Mar en calma: reflejo del cielo roto por ondas que crecen al acercarse. */
function sea({ seed, sky, water, horizon = 0.46, sun }) {
  const noise = makeNoise(seed)
  const skyRamp = ramp(sky)
  const waterRamp = ramp(water)
  const sunC = sun ? parse(sun.color) : null
  return (u, v, out) => {
    if (v < horizon) {
      skyRamp(clamp01(v / horizon + fbm(noise, u * 2 + 4, v * 9, 4) * 0.2), out)
      if (sunC) {
        const d = Math.hypot((u - sun.x) * 1.333, v - sun.y)
        const k = Math.min(1, smooth(sun.r, sun.r - 0.003, d) + Math.exp(-d * 6) * 0.5)
        for (let c = 0; c < 3; c++) out[c] += (sunC[c] - out[c]) * k
      }
      return
    }
    const depth = (v - horizon) / (1 - horizon)
    const z = 1 / (depth + 0.045)
    const ripple = fbm(noise, (u - 0.5) * z * 5, z * 9, 4)
    waterRamp(clamp01(depth * 0.95 + ripple * 0.42), out)
    if (sunC) {
      const lane = Math.exp(-(((u - sun.x) * 7) ** 2) / (0.35 + depth * 1.6))
      const spark = smooth(0.08, 0.42, ripple) * lane * (1 - depth * 0.55)
      for (let c = 0; c < 3; c++) out[c] += (sunC[c] - out[c]) * spark * 0.85
    }
  }
}

// ─── Catálogo ───────────────────────────────────────────────────────────────
// El orden y los ids los usa src/lib/mockup/catalog.ts.

const g = (id, make, options, grain = 0.006) => ({ id, make, options, grain })

const JOBS = [
  g('glass-1', 'glass', { seed: 11, colors: ['#0b1540', '#3457d5', '#a9c4ff', '#eef3ff'], ribs: 40, bend: 0.5 }),
  g('glass-2', 'glass', { seed: 23, colors: ['#ff7a00', '#ffb020', '#ffe6a3', '#59c7b8'], ribs: 14, bend: 0.25 }),
  g('glass-3', 'glass', { seed: 37, colors: ['#5b0a0a', '#e2340c', '#ffb703', '#fff0a8'], ribs: 26, angle: 38 }),
  g('glass-4', 'glass', { seed: 41, colors: ['#020617', '#06436b', '#12b5cb', '#c9fff4'], ribs: 44, angle: -28, bend: 0.4 }),
  g('glass-5', 'glass', { seed: 53, colors: ['#12062e', '#5b21b6', '#c084fc', '#fbe8ff'], ribs: 30, angle: 12 }),
  g('glass-6', 'glass', { seed: 67, colors: ['#050505', '#2b2b2f', '#8b8b93', '#f5f5f7'], ribs: 36 }),
  g('glass-7', 'glass', { seed: 71, colors: ['#2a0f0a', '#b4441a', '#f3a56b', '#ffe9d2'], ribs: 22, angle: -14, bend: 0.5 }),
  g('glass-8', 'glass', { seed: 83, colors: ['#1a0420', '#c2185b', '#ff6f91', '#ffd6c9'], ribs: 32, angle: 90 }),
  g('glass-9', 'glass', { seed: 97, colors: ['#1238d6', '#7c5cff', '#ff8fc7', '#fff3d6'], ribs: 28, angle: 24 }),
  g('glass-10', 'glass', { seed: 101, colors: ['#04120d', '#0b5d3f', '#38c48c', '#e2ffe9'], ribs: 38, angle: 8, bend: 0.3 }),
  g('glass-11', 'glass', { seed: 113, colors: ['#e9eef7', '#c5d3ee', '#f7dfe9', '#ffffff'], ribs: 24 }),
  g('glass-12', 'glass', { seed: 127, colors: ['#0a0a0f', '#1d2b64', '#f8766d', '#ffd9a0'], ribs: 48, angle: -45 }),

  g('desktop-1', 'silk', { seed: 5, colors: ['#dff1ff', '#8fc7f5', '#2f7fe0', '#0b3aa6'], tilt: 0.35 }),
  g('desktop-2', 'silk', { seed: 14, colors: ['#8f7bff', '#5a46f0', '#2a1fc4', '#0c0a5a'], tilt: -0.3 }),
  g('desktop-3', 'silk', { seed: 25, colors: ['#ffe9c7', '#ffb27a', '#f2617a', '#7d2a8c'], tilt: 0.3 }),
  g('desktop-4', 'silk', { seed: 33, colors: ['#ffd8e8', '#ff8fb8', '#c94bd6', '#4b1fa8'], tilt: -0.22 }),
  g('desktop-5', 'silk', { seed: 42, colors: ['#e6fff4', '#7fe3c4', '#169c8f', '#064b57'], tilt: 0.28 }),
  g('desktop-6', 'silk', { seed: 58, colors: ['#ffcf5c', '#ff8a2b', '#e5392f', '#5d1030'], tilt: 0.4 }),
  g('desktop-7', 'silk', { seed: 66, colors: ['#2b3350', '#1b2140', '#10132b', '#05060f'], tilt: -0.3 }),
  g('desktop-8', 'silk', { seed: 74, colors: ['#ffffff', '#e8ebf2', '#c8cfdd', '#9aa5bd'], tilt: 0.26 }),
  g('desktop-9', 'silk', { seed: 81, colors: ['#a7f0ff', '#39b8f2', '#6a5cf5', '#d64fd0'], tilt: 0.34 }),
  g('desktop-10', 'silk', { seed: 92, colors: ['#e8f7c8', '#a6d86a', '#3f9a53', '#0f4a3c'], tilt: -0.28 }),
  g('desktop-11', 'silk', { seed: 103, colors: ['#1f1147', '#5b1e8c', '#e0407b', '#ffb36b'], tilt: 0.32 }),
  g('desktop-12', 'silk', { seed: 115, colors: ['#101114', '#24262c', '#3a3d46', '#6b707d'], tilt: 0.2 }),

  g('desktop-13', 'petals', { seed: 131, colors: ['#fff1d6', '#ffa24d', '#e8361f', '#5a0d1e'] }),
  g('desktop-14', 'petals', { seed: 142, colors: ['#e2f1ff', '#6fb2ff', '#2456e6', '#0a1552'] }),
  g('desktop-15', 'petals', { seed: 153, colors: ['#ffe3f1', '#ff8cc3', '#b13fe0', '#341063'], at: [0.35, 0.45], twist: 1.9 }),
  g('desktop-16', 'petals', { seed: 164, colors: ['#eafff2', '#6fe0a8', '#0f9a78', '#043a3d'], at: [-0.4, 0.4], twist: -1.6 }),
  g('desktop-17', 'petals', { seed: 175, colors: ['#4b5063', '#2a2d3b', '#14151d', '#060609'] }),
  g('desktop-18', 'petals', { seed: 186, colors: ['#ffffff', '#eceef4', '#cfd5e2', '#97a1b8'], at: [0.3, 0.5] }),
  g('desktop-19', 'discs', { seed: 197, colors: ['#1a0b3f', '#5a24b8', '#e0559b', '#ffc27a'] }),
  g('desktop-20', 'discs', { seed: 208, colors: ['#04233f', '#0a63b8', '#37b6ea', '#d6fbff'], from: [0.4, 0.95], to: [-0.3, 0.25] }),
  g('desktop-21', 'discs', { seed: 219, colors: ['#fff3e2', '#ffd0a1', '#ff8a66', '#c23a55'], from: [0, 1.05], to: [0, 0.35] }),
  g('desktop-22', 'discs', { seed: 230, colors: ['#0b0c10', '#1d2028', '#353a47', '#6c7488'], from: [0, 1.05], to: [0.1, 0.3] }),
  g('desktop-23', 'discs', { seed: 241, colors: ['#e9fbf1', '#a5e8c6', '#36b48b', '#0c5b58'], from: [-0.5, 0.8], to: [0.4, 0.4] }),
  g('desktop-24', 'beams', { seed: 252, colors: ['#05060f', '#1b2a7a', '#4f7dff', '#e4f0ff'] }),
  g('desktop-25', 'beams', { seed: 263, colors: ['#12040a', '#7a1430', '#ff6a3d', '#ffe6bd'], at: [-0.5, -0.7] }),
  g('desktop-26', 'beams', { seed: 274, colors: ['#030d0c', '#07564f', '#27d3a2', '#e9fff4'], at: [0.45, -0.72] }),
  g('desktop-27', 'beams', { seed: 285, colors: ['#0b0416', '#4b1a9e', '#c36bff', '#ffe6fb'], at: [0, 0.8] }),
  g('desktop-28', 'veil', { seed: 296, colors: ['#3a5bff', '#a04bff', '#ff5fae', '#ffb36b'], back: ['#05060f', '#0b0a22'] }),
  g('desktop-29', 'veil', { seed: 307, colors: ['#00d5ff', '#2f7bff', '#7a4dff'], back: ['#02040a', '#04122b'] }),
  g('desktop-30', 'veil', { seed: 318, colors: ['#ff5a2b', '#ffb02e', '#ff3d77'], back: ['#0c0406', '#220914'] }),
  g('desktop-31', 'veil', { seed: 329, colors: ['#17d99b', '#4be0ff', '#b8ff6a'], back: ['#020a08', '#05211d'] }),
  g('desktop-32', 'veil', { seed: 340, colors: ['#ffffff', '#b9c2d6', '#7c89a6'], back: ['#08090c', '#15171e'], gain: 0.7 }),
  g('desktop-33', 'veil', { seed: 351, colors: ['#5b7cff', '#c06bff', '#ff8fb5'], back: ['#ffffff', '#f3f4fb'], light: true }),
  g('desktop-34', 'veil', { seed: 362, colors: ['#ff8a4d', '#ff5d8f', '#ffc24d'], back: ['#fffaf3', '#ffeede'], light: true }),
  g('desktop-35', 'veil', { seed: 373, colors: ['#1fb6a6', '#4a9dff', '#8be0b0'], back: ['#fbfffd', '#e8f7f4'], light: true }),
  g('desktop-36', 'veil', { seed: 384, colors: ['#5f6780', '#8e97ad', '#3c4256'], back: ['#ffffff', '#eceef3'], light: true, gain: 0.8 }),

  g('abstract-1', 'flow', { seed: 7, colors: ['#120a3a', '#3d2bb8', '#7b6cff', '#d9d4ff'] }),
  g('abstract-2', 'flow', { seed: 18, colors: ['#08254f', '#1f6fb2', '#ff7b2e', '#ffd08a'] }),
  g('abstract-3', 'flow', { seed: 29, colors: ['#0a0508', '#7a0f18', '#ff5a1f', '#ffd166'], warp: 2.4 }),
  g('abstract-4', 'flow', { seed: 36, colors: ['#14100c', '#6b4320', '#d99a4e', '#ffe7bd'] }),
  g('abstract-5', 'flow', { seed: 47, colors: ['#f7f9ff', '#cfdcff', '#f6d5ec', '#ffffff'], relief: 0.6 }),
  g('abstract-6', 'flow', { seed: 59, colors: ['#02110f', '#0a5c4e', '#2dd4a7', '#dcfff1'] }),
  g('abstract-7', 'flow', { seed: 62, colors: ['#ff9ccf', '#c79bff', '#8fc9ff', '#fff2c9'], relief: 0.7 }),
  g('abstract-8', 'flow', { seed: 78, colors: ['#1b0420', '#7a1457', '#e84393', '#ffc6d9'], warp: 2.1 }),
  g('abstract-9', 'flow', { seed: 85, colors: ['#04060d', '#12224f', '#2c67d8', '#a8d8ff'] }),
  g('abstract-10', 'flow', { seed: 96, colors: ['#0b0b0c', '#29292d', '#6d6d75', '#e9e9ee'], warp: 2.2 }),
  g('abstract-11', 'flow', { seed: 108, colors: ['#fff6ea', '#ffd3a8', '#ff9f80', '#ffe9dc'], relief: 0.65 }),
  g('abstract-12', 'flow', { seed: 119, colors: ['#022c43', '#00a8a8', '#ffd23f', '#ff5d5d'], warp: 1.9 }),

  g('earth-1', 'land', { seed: 3, sky: ['#2f7fd1', '#8fc6ef', '#e9f4fb'], far: '#b9cfe0', near: '#1c3550', ridges: 6 }),
  g('earth-2', 'land', { seed: 16, sky: ['#5b4b9a', '#e58aa5', '#ffd3a8'], far: '#e3a3a8', near: '#2a1a3e', sun: { color: '#fff1d0', x: 0.62, y: 0.42, r: 0.055 } }),
  g('earth-3', 'land', { seed: 27, sky: ['#8fc0ea', '#d8e8f2', '#fbeedd'], far: '#efcfa6', near: '#b9743a', ridges: 5, dunes: true, rough: 1.3 }),
  g('earth-4', 'sea', { seed: 38, sky: ['#3f8fd6', '#a7d3f2', '#eef8fd'], water: ['#bfe3f2', '#3a93c4', '#0c4a7a', '#06294a'] }),
  g('earth-5', 'sea', { seed: 49, sky: ['#40295e', '#c9586e', '#ffb070'], water: ['#f7a072', '#8a3f66', '#2c1c46', '#120c26'], sun: { color: '#ffe3b0', x: 0.5, y: 0.37, r: 0.05 } }),
  g('earth-6', 'land', { seed: 57, sky: ['#cfe0dc', '#e8efe9', '#f7f6ee'], far: '#b5cbbd', near: '#16382c', ridges: 7 }),
  g('earth-7', 'land', { seed: 68, sky: ['#e8743b', '#ffb169', '#ffe3b8'], far: '#f0a56c', near: '#6b2313', ridges: 5, dunes: true, rough: 1.4, sun: { color: '#fff4d8', x: 0.34, y: 0.36, r: 0.06 } }),
  g('earth-8', 'land', { seed: 76, sky: ['#060a1f', '#1b2a57', '#4e5f94'], far: '#3d4f80', near: '#060913', sun: { color: '#f2f4ff', x: 0.72, y: 0.2, r: 0.035 } }),
  g('earth-9', 'land', { seed: 88, sky: ['#dfe7ef', '#f1f4f7', '#ffffff'], far: '#dbe4ec', near: '#7f93a8', ridges: 6, rough: 1.2 }),
  g('earth-10', 'sea', { seed: 94, sky: ['#9fb7c9', '#d3dde3', '#f1efe9'], water: ['#dfe6e6', '#9db4bf', '#5d7f90', '#33525f'] }),
  g('earth-11', 'land', { seed: 107, sky: ['#f6b9c4', '#fbd9d3', '#fff1e4'], far: '#eec2c6', near: '#7a4a6b', ridges: 6 }),
  g('earth-12', 'land', { seed: 118, sky: ['#123b3d', '#4f8f84', '#d8e6c4'], far: '#8fb8a0', near: '#0b2622', ridges: 7, sun: { color: '#fdf6d2', x: 0.4, y: 0.4, r: 0.045 } }),
]

const GENERATORS = { glass, silk, petals, discs, beams, veil, flow, land, sea }

async function render({ id, make, options, grain }) {
  const paint = GENERATORS[make](options)
  const random = mulberry(options.seed * 7919)
  const data = Buffer.allocUnsafe(W * H * 3)
  const out = [0, 0, 0]
  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      paint((x + 0.5) / W, (y + 0.5) / H, out)
      // Un grano finísimo evita que los degradados se vean a escalones.
      const dither = (random() - 0.5) * grain * 2
      for (let c = 0; c < 3; c++) data[i++] = Math.round(clamp01(toSrgb(clamp01(out[c])) + dither) * 255)
    }
  }
  const image = sharp(data, { raw: { width: W, height: H, channels: 3 } })
  await Promise.all([
    image.clone().webp({ quality: 80, effort: 4 }).toFile(join(OUT, `${id}.webp`)),
    image.clone().resize(176, 132).webp({ quality: 74 }).toFile(join(OUT, `${id}-mini.webp`)),
  ])
}

if (isMainThread) {
  await mkdir(OUT, { recursive: true })
  const prefix = process.argv[2] ?? ''
  const queue = JOBS.filter((job) => job.id.startsWith(prefix)).map((job) => job.id)
  const total = queue.length
  const threads = Math.min(total, Math.max(1, availableParallelism() - 2))
  const started = Date.now()
  await Promise.all(
    Array.from(
      { length: threads },
      () =>
        new Promise((resolve, reject) => {
          const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { child: true } })
          const feed = () => {
            const id = queue.shift()
            if (id) worker.postMessage(id)
            else worker.terminate().then(resolve)
          }
          worker.on('message', feed)
          worker.on('error', reject)
        }),
    ),
  )
  console.log(`${total} fondos en ${((Date.now() - started) / 1000).toFixed(1)} s con ${threads} hilos`)
} else if (workerData?.child) {
  sharp.concurrency(1)
  parentPort.on('message', async (id) => {
    await render(JOBS.find((job) => job.id === id))
    parentPort.postMessage('ready')
  })
  parentPort.postMessage('ready')
}
