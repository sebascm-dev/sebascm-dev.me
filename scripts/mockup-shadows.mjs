// Genera las sombras de escena del estudio de mockups (/admin/mockups).
//
//   node scripts/mockup-shadows.mjs            todas
//   node scripts/mockup-shadows.mjs palm       solo las que empiecen así
//
// Cada sombra es la luz del sol que llega a una pared: blanco donde pega y gris
// oscuro donde algo la tapa. El sol no es un punto, así que la penumbra crece
// con la distancia a la pared; por eso las siluetas se reparten en capas, cada
// una con su desenfoque, y lo que dejan pasar se multiplica. Todo se dibuja
// aquí con semillas fijas: no hay fotos ni recursos de terceros.

import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'images', 'mockups', 'sombras')
const W = 1600
const H = 1200
/** Margen dibujado alrededor, para que el desenfoque no vea el borde. */
const PAD = 160
const FULL_W = W + PAD * 2
const FULL_H = H + PAD * 2

// ─── Herramientas ───────────────────────────────────────────────────────────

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

const rad = (degrees) => (degrees * Math.PI) / 180
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (v) => {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}
const n = (value) => Math.round(value * 10) / 10

/** Número al azar entre dos, y su versión con signo. */
const between = (next, min, max) => min + next() * (max - min)

/** Desenfoque gaussiano en coma flotante: tres pasadas de caja por eje. */
function blur(data, w, h, sigma) {
  if (sigma < 0.6) return data
  const radius = Math.max(1, Math.round((Math.sqrt(4 * sigma * sigma + 1) - 1) / 2))
  const size = radius * 2 + 1
  let from = data
  let to = new Float32Array(data.length)
  const pass = (length, count, step, jump) => {
    for (let line = 0; line < count; line++) {
      const start = line * jump
      let sum = 0
      for (let i = -radius; i <= radius; i++) sum += from[start + clamp(i, 0, length - 1) * step]
      for (let i = 0; i < length; i++) {
        to[start + i * step] = sum / size
        sum += from[start + Math.min(length - 1, i + radius + 1) * step] - from[start + Math.max(0, i - radius) * step]
      }
    }
    ;[from, to] = [to, from]
  }
  for (let k = 0; k < 3; k++) {
    pass(w, h, 1, w)
    pass(h, w, w, 1)
  }
  return from
}

/** Cobertura (0..1) de un dibujo SVG, con el margen incluido. */
async function coverage(shapes) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${FULL_W}" height="${FULL_H}" viewBox="${-PAD} ${-PAD} ${FULL_W} ${FULL_H}"><g fill="#000" stroke="#000" stroke-width="0" stroke-linecap="round" stroke-linejoin="round">${shapes}</g></svg>`
  const raw = await sharp(Buffer.from(svg)).ensureAlpha().extractChannel(3).raw().toBuffer()
  return Float32Array.from(raw, (v) => v / 255)
}

/**
 * Siluetas repartidas por distancia a la pared. `depth` va de 0 (pegada, casi
 * nítida) a 1 (lejos, muy difusa).
 */
class Plant {
  static SIGMAS = [3.2, 5.2, 8.5, 13.5, 21, 32]
  layers = Plant.SIGMAS.map(() => [])

  add(depth, shape) {
    this.layers[Math.round(clamp(depth) * (Plant.SIGMAS.length - 1))].push(shape)
  }

  /** Luz que dejan pasar todas las capas juntas. */
  async light(density = 0.94) {
    const light = new Float32Array(FULL_W * FULL_H).fill(1)
    for (const [i, shapes] of this.layers.entries()) {
      if (!shapes.length) continue
      const cover = blur(await coverage(shapes.join('')), FULL_W, FULL_H, Plant.SIGMAS[i])
      for (let p = 0; p < light.length; p++) light[p] *= 1 - density * cover[p]
    }
    return light
  }
}

// ─── Hojas ──────────────────────────────────────────────────────────────────

/** Traza el contorno de una hoja a partir de su nervio y de su anchura en cada punto. */
function blade(points, halfWidth) {
  const left = []
  const right = []
  points.forEach(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)]
    const [bx, by] = points[Math.min(points.length - 1, i + 1)]
    const length = Math.hypot(bx - ax, by - ay) || 1
    const [nx, ny] = [-(by - ay) / length, (bx - ax) / length]
    const w = halfWidth(i / (points.length - 1))
    left.push(`${n(x + nx * w)} ${n(y + ny * w)}`)
    right.push(`${n(x - nx * w)} ${n(y - ny * w)}`)
  })
  return `M${left.join('L')}L${right.reverse().join('L')}Z`
}

/** Puntos de una curva que avanza girando poco a poco. */
function curve(x, y, angle, length, bend, steps) {
  const points = [[x, y]]
  for (let i = 1; i <= steps; i++) {
    const heading = rad(angle + (bend * i) / steps)
    x += (Math.cos(heading) * length) / steps
    y += (Math.sin(heading) * length) / steps
    points.push([x, y])
  }
  return points
}

const headingAt = (points, i) => {
  const [ax, ay] = points[Math.max(0, i - 1)]
  const [bx, by] = points[Math.min(points.length - 1, i + 1)]
  return (Math.atan2(by - ay, bx - ax) * 180) / Math.PI
}

const filled = (path) => `<path d="${path}"/>`
const line = (points, width) => `<path d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}" fill="none" stroke-width="${n(width)}"/>`

/** Hoja con punta. `belly` dice a qué altura es más ancha. */
function leaf(x, y, angle, length, width, bend = 0, belly = 0.42) {
  const power = Math.log(0.5) / Math.log(belly)
  return filled(blade(curve(x, y, angle, length, bend, 16), (t) => width * Math.sin(Math.PI * t ** power) ** 0.85))
}

/**
 * Rama con hojas a los lados.
 *
 * @param opposite Hojas enfrentadas de dos en dos, y no alternas.
 */
function branch(plant, next, { x, y, angle, length, bend = 0, size, slim = 0.3, spacing = 0.5, depth, spread = [35, 65], opposite = false, stem = 5, belly = 0.42, taper = 0.45 }) {
  const steps = Math.max(6, Math.round(length / (size * spacing)))
  const points = curve(x, y, angle, length, bend, steps)
  plant.add(depth, line(points, stem))
  points.forEach(([px, py], i) => {
    if (i === 0) return
    const t = i / steps
    const heading = headingAt(points, i)
    for (const side of opposite ? [-1, 1] : [i % 2 ? 1 : -1]) {
      const scale = (1.1 - t * taper) * between(next, 0.8, 1.15)
      // Vistas de canto unas y de frente otras: la anchura cambia mucho.
      const roll = between(next, 0.45, 1)
      const own = clamp(depth + between(next, -0.16, 0.16))
      const [ex, ey] = [px + Math.cos(rad(heading + side * 50)) * size * 0.08, py + Math.sin(rad(heading + side * 50)) * size * 0.08]
      plant.add(own, leaf(ex, ey, heading + side * between(next, ...spread), size * scale, size * slim * scale * roll, side * between(next, -28, 8), belly))
    }
    if (i === steps) plant.add(depth, leaf(px, py, heading, size * 0.85, size * slim * 0.8, between(next, -15, 15), belly))
  })
}

/** Hoja de palmera: foliolos finos a los dos lados de un nervio arqueado. */
function frond(plant, next, { x, y, angle, length, bend, depth, reach = 0.42, count = 46, width = 9 }) {
  const rib = curve(x, y, angle, length, bend, count)
  plant.add(depth, line(rib.slice(0, Math.round(count * 0.55)), 9))
  plant.add(depth, line(rib, 5))
  rib.forEach(([px, py], i) => {
    const t = i / count
    if (t < 0.1) return
    const heading = headingAt(rib, i)
    // Más largos a un tercio del nervio y recogidos hacia la punta.
    const size = length * reach * Math.sin(Math.PI * clamp(0.14 + t * 0.82)) ** 0.8
    for (const side of [-1, 1]) {
      if (next() < 0.05) continue
      const open = lerp(74, 20, t) + between(next, -6, 6)
      plant.add(clamp(depth + between(next, -0.08, 0.14)), leaf(px, py, heading + side * open, size * between(next, 0.85, 1.08), width * between(next, 0.55, 1), side * between(next, -4, 22), 0.36))
    }
  })
}

/** Palmito: foliolos en abanico que nacen de un punto y se separan al alejarse. */
function fan(plant, next, { x, y, angle, size, depth, open = 230, count = 26, stalk = true }) {
  if (stalk) plant.add(depth, line(curve(x, y, angle + 180, size * 1.8, between(next, -14, 14), 10), 10))
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1) - 0.5
    const length = size * (1 - Math.abs(t) * 0.45) * between(next, 0.92, 1.06)
    plant.add(clamp(depth + between(next, -0.05, 0.08)), leaf(x, y, angle + t * open, length, size * 0.05, between(next, -7, 7), 0.62))
  }
}

/** Medio contorno de una hoja en forma de corazón, de la punta al tallo. */
const HEART = [
  [[1.06, 0], [0.88, 0.07], [0.7, 0.44], [0.26, 0.6]],
  [[0.26, 0.6], [-0.04, 0.71], [-0.44, 0.66], [-0.5, 0.36]],
  [[-0.5, 0.36], [-0.53, 0.18], [-0.42, 0.06], [-0.24, 0.03]],
]
const heartAt = (u) => {
  const segment = Math.min(HEART.length - 1, Math.floor(u * HEART.length))
  const t = u * HEART.length - segment
  const k = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
  return [0, 1].map((axis) => HEART[segment].reduce((sum, p, i) => sum + p[axis] * k[i], 0))
}

/** Hoja de monstera: un corazón con cortes que entran hacia el nervio y algún agujero junto a él. */
function monstera(plant, next, { x, y, angle, size, depth, tilt = 1, cuts = 6 }) {
  const [cos, sin] = [Math.cos(rad(angle)), Math.sin(rad(angle))]
  const place = ([px, py], side = 1) => {
    const [ax, ay] = [px * size, py * size * side * tilt]
    return `${n(x + ax * cos - ay * sin)} ${n(y + ax * sin + ay * cos)}`
  }
  let holes = ''
  const half = (side) => {
    const path = []
    const centres = Array.from({ length: cuts }, (_, i) => lerp(0.13, 0.54, i / (cuts - 1)) + between(next, -0.012, 0.012))
    let u = 0
    for (const centre of [...centres, 1]) {
      const wide = 0.016
      const until = centre === 1 ? 1 : centre - wide
      for (; u < until; u += 0.012) path.push(place(heartAt(u), side))
      if (centre === 1) break
      const [ox, oy] = heartAt(centre)
      // Las venas salen hacia atrás, y el corte las sigue con una curva.
      const [mx, my] = [ox * 0.8 - 0.16, 0]
      const reach = between(next, 0.58, 0.7)
      const inner = [lerp(ox, mx, reach), lerp(oy, my, reach)]
      const bow = [lerp(ox, mx, reach * 0.55) + 0.045, lerp(oy, my, reach * 0.55)]
      const [bx, by] = heartAt(centre + wide)
      const [ax, ay] = heartAt(centre - wide)
      const steps = 12
      const run = (from, turn) => Array.from({ length: steps + 1 }, (_, i) => {
        const t = turn ? 1 - i / steps : i / steps
        // Un poco más ancho por dentro que en el borde: termina redondo.
        const swell = (turn ? -1 : 1) * 0.02 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.6
        return place([(1 - t) ** 2 * from[0] + 2 * t * (1 - t) * bow[0] + t * t * inner[0] + swell, (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * bow[1] + t * t * inner[1]], side)
      })
      path.push(...run([ax, ay], false), ...run([bx, by], true))
      u = centre + wide
      // Junto al tallo no queda hoja donde abrirlos.
      if (centre < 0.42 && next() < 0.6) {
        const [hx, hy] = [lerp(ox, mx, 0.84) - 0.05, lerp(oy, my, 0.84)]
        holes += `M${Array.from({ length: 14 }, (_, i) => place([hx + Math.cos((i / 14) * Math.PI * 2) * 0.026, hy + Math.sin((i / 14) * Math.PI * 2) * 0.05], side)).join('L')}Z`
      }
    }
    return path
  }
  const outline = [...half(1), ...half(-1).reverse()]
  plant.add(depth, `<path fill-rule="evenodd" d="M${outline.join('L')}Z${holes}"/>`)
  const [sx, sy] = place([-0.24, 0]).split(' ').map(Number)
  plant.add(depth, line(curve(sx, sy, angle + 180, size * 2.4, between(next, -22, 22), 12), size * 0.05))
}

/** Helecho: foliolos dentados, muy juntos, a los dos lados del nervio. */
function fern(plant, next, { x, y, angle, length, bend, depth }) {
  const count = 34
  const rib = curve(x, y, angle, length, bend, count)
  plant.add(depth, line(rib, 6))
  rib.forEach(([px, py], i) => {
    const t = i / count
    if (t < 0.04) return
    const heading = headingAt(rib, i)
    const size = length * 0.28 * (1 - t) ** 0.72 * Math.min(1, 0.5 + t * 4)
    const teeth = Math.max(4, Math.round(size / 26))
    for (const side of [-1, 1]) {
      const pinna = curve(px, py, heading + side * (70 - t * 20) + between(next, -4, 4), size * between(next, 0.92, 1.05), side * between(next, -22, -6), teeth * 6)
      const tooth = (v) => 0.5 + 0.5 * (1 - ((v * teeth) % 1)) ** 0.7
      plant.add(clamp(depth + between(next, -0.05, 0.1)), filled(blade(pinna, (v) => (length / count) * 0.44 * (1 - v) ** 0.55 * tooth(v) + 1)))
    }
  })
}

// ─── Ventanas y persianas ───────────────────────────────────────────────────

/** Pasa un rectángulo unidad a cuatro esquinas cualesquiera. */
const quad = (corners) => (u, v) => {
  const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = corners
  return [lerp(lerp(ax, bx, u), lerp(dx, cx, u), v), lerp(lerp(ay, by, u), lerp(dy, cy, u), v)]
}
const patch = (place, u0, v0, u1, v1) => {
  const p = [place(u0, v0), place(u1, v0), place(u1, v1), place(u0, v1)]
  return `<path d="M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z"/>`
}

/** Luz que entra por unas aberturas: lo contrario de una silueta. */
async function opening(shapes, sigma, farSigma = sigma, along = (x, y) => y / H) {
  const near = await coverage(shapes)
  const sharp = blur(near, FULL_W, FULL_H, sigma)
  if (farSigma === sigma) return sharp
  // El borde se ablanda hacia el lado más alejado de la ventana.
  const soft = blur(near.slice(), FULL_W, FULL_H, farSigma)
  const light = new Float32Array(sharp.length)
  for (let y = 0; y < FULL_H; y++) for (let x = 0; x < FULL_W; x++) {
    const i = y * FULL_W + x
    light[i] = lerp(sharp[i], soft[i], smooth(along(x - PAD, y - PAD)))
  }
  return light
}

/** Cristales de una ventana, con sus montantes. */
function panes(place, columns, rows, bar = 0.035) {
  let shapes = ''
  for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) shapes += patch(place, (c + bar) / columns, (r + bar) / rows, (c + 1 - bar) / columns, (r + 1 - bar) / rows)
  return shapes
}

/** Rendijas de una persiana. `ratio` es la parte que deja pasar. */
function slats(place, count, ratio, next) {
  let shapes = ''
  for (let i = 0; i < count; i++) {
    const v = i / count
    const open = ratio * between(next, 0.88, 1.06)
    shapes += patch(place, 0, v, 1, v + open / count)
  }
  return shapes
}

const multiply = (...maps) => {
  const out = Float32Array.from(maps[0])
  for (const map of maps.slice(1)) for (let i = 0; i < out.length; i++) out[i] *= map[i]
  return out
}

/** Llena el lienzo con una función de la posición. */
const field = (value) => {
  const out = new Float32Array(FULL_W * FULL_H)
  for (let y = 0; y < FULL_H; y++) for (let x = 0; x < FULL_W; x++) out[y * FULL_W + x] = value(x - PAD, y - PAD)
  return out
}

// ─── Escenas ────────────────────────────────────────────────────────────────

const SCENES = {
  blinds(next) {
    const place = quad([[-420, 120], [1500, -620], [2060, 980], [140, 1720]])
    return opening(slats(place, 17, 0.56, next), 7, 13, (x) => 1 - x / W)
  },
  'blinds-steep'(next) {
    const place = quad([[-200, 1500], [330, -300], [1960, -300], [1430, 1500]])
    return opening(slats(place, 13, 0.6, next), 8, 17)
  },
  foliage(next) {
    const plant = new Plant()
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 360 + between(next, -9, 9)
      const [x, y] = [W / 2 + Math.cos(rad(a)) * 1080, H / 2 + Math.sin(rad(a)) * 860]
      branch(plant, next, { x, y, angle: a + 180 + between(next, -30, 30), length: between(next, 420, 640), bend: between(next, -40, 40), size: between(next, 95, 150), slim: 0.27, spacing: 0.42, depth: between(next, 0.16, 0.9) })
    }
    return plant.light()
  },
  dappled(next) {
    // Los huecos de un árbol alto proyectan el disco del sol, no su propia forma.
    const layers = [0, 1, 2].map(() => new Float32Array(FULL_W * FULL_H))
    const disc = (map, cx, cy, r, power) => {
      const soft = r * 0.34
      for (let y = Math.max(0, Math.floor(cy - r - soft)); y < Math.min(FULL_H, cy + r + soft); y++) {
        for (let x = Math.max(0, Math.floor(cx - r * 1.25 - soft)); x < Math.min(FULL_W, cx + r * 1.25 + soft); x++) {
          const d = Math.hypot((x - cx) / 1.25, y - cy)
          map[y * FULL_W + x] += power * smooth((r + soft / 2 - d) / soft)
        }
      }
    }
    for (let i = 0; i < 170; i++) {
      const [cx, cy] = [between(next, 0, FULL_W), between(next, 0, FULL_H)]
      const crowd = 0.5 + 0.5 * Math.sin(cx / 260 + 1.4) * Math.cos(cy / 210 - 0.6)
      if (crowd < 0.34) continue
      const spots = 1 + Math.floor(next() * 6 * crowd)
      for (let k = 0; k < spots; k++) disc(layers[i % 3], cx + between(next, -110, 110), cy + between(next, -90, 90), between(next, 26, 58), between(next, 0.25, 0.8))
    }
    const light = new Float32Array(FULL_W * FULL_H)
    for (const [i, map] of layers.entries()) {
      const soft = blur(map, FULL_W, FULL_H, [4, 8, 14][i])
      for (let p = 0; p < light.length; p++) light[p] += soft[p]
    }
    for (let p = 0; p < light.length; p++) light[p] = 1 - Math.exp(-1.35 * light[p])
    return light
  },
  'leaves-large'(next) {
    const plant = new Plant()
    branch(plant, next, { x: 1760, y: 140, angle: 168, length: 1150, bend: -34, size: 420, slim: 0.27, spacing: 0.36, depth: 0.5, stem: 11, spread: [38, 62] })
    branch(plant, next, { x: -160, y: 1240, angle: -26, length: 900, bend: 22, size: 380, slim: 0.27, spacing: 0.38, depth: 0.72, stem: 11, spread: [38, 62] })
    return plant.light()
  },
  'leaves-soft'(next) {
    const plant = new Plant()
    branch(plant, next, { x: -140, y: -60, angle: 34, length: 1250, bend: 26, size: 520, slim: 0.3, spacing: 0.4, depth: 0.94, stem: 14 })
    branch(plant, next, { x: 1800, y: 1000, angle: 200, length: 800, bend: 24, size: 460, slim: 0.3, spacing: 0.42, depth: 1, stem: 14 })
    return plant.light(0.9)
  },
  monstera(next) {
    const plant = new Plant()
    monstera(plant, next, { x: 250, y: 320, angle: 38, size: 400, depth: 0.42, tilt: 0.94 })
    monstera(plant, next, { x: 1350, y: 210, angle: 128, size: 340, depth: 0.72, tilt: 0.8, cuts: 5 })
    monstera(plant, next, { x: 1290, y: 930, angle: 212, size: 440, depth: 0.22, tilt: 1 })
    monstera(plant, next, { x: 330, y: 1130, angle: -38, size: 330, depth: 0.86, tilt: 0.84, cuts: 5 })
    return plant.light()
  },
  window() {
    const place = quad([[330, 90], [1330, 90], [1330, 1130], [330, 1130]])
    return opening(panes(place, 2, 3), 8, 15)
  },
  'window-skewed'() {
    const place = quad([[210, 330], [1130, -70], [1500, 760], [580, 1220]])
    return opening(panes(place, 2, 3), 8, 20, (x, y) => (x + y) / (W + H))
  },
  'window-panes'() {
    const place = quad([[-260, -190], [1760, -420], [1980, 1330], [-120, 1560]])
    return opening(panes(place, 6, 4, 0.045), 9, 15)
  },
  'window-blinds'(next) {
    const place = quad([[260, 300], [1210, -40], [1470, 900], [520, 1240]])
    const light = await2(opening(slats(place, 19, 0.55, next), 6, 12), opening(patch(place, 0, 0, 0.485, 1) + patch(place, 0.515, 0, 1, 1), 7, 13))
    return light
  },
  async 'window-leaves'(next) {
    const place = quad([[250, 60], [1290, 60], [1380, 1160], [340, 1160]])
    const plant = new Plant()
    branch(plant, next, { x: 1700, y: 250, angle: 172, length: 980, bend: -30, size: 210, slim: 0.27, spacing: 0.42, depth: 0.55, stem: 7 })
    branch(plant, next, { x: 60, y: 1300, angle: -46, length: 760, bend: 24, size: 200, slim: 0.27, spacing: 0.42, depth: 0.4, stem: 7 })
    return multiply(await opening(panes(place, 2, 3), 9, 15), await plant.light())
  },
  branch(next) {
    const plant = new Plant()
    branch(plant, next, { x: 260, y: -90, angle: 58, length: 1230, bend: -40, size: 165, slim: 0.24, spacing: 0.48, depth: 0.38, stem: 9 })
    branch(plant, next, { x: 620, y: 250, angle: 8, length: 760, bend: 26, size: 150, slim: 0.24, spacing: 0.5, depth: 0.55, stem: 6 })
    branch(plant, next, { x: 1330, y: -80, angle: 112, length: 620, bend: 24, size: 160, slim: 0.24, spacing: 0.48, depth: 0.7, stem: 6 })
    return plant.light()
  },
  leaves(next) {
    const plant = new Plant()
    branch(plant, next, { x: -80, y: 960, angle: -30, length: 1130, bend: 22, size: 230, slim: 0.25, spacing: 0.42, depth: 0.34, stem: 8 })
    branch(plant, next, { x: -120, y: 430, angle: 6, length: 760, bend: 34, size: 200, slim: 0.25, spacing: 0.44, depth: 0.58, stem: 7 })
    branch(plant, next, { x: 1720, y: 1180, angle: 204, length: 760, bend: 28, size: 220, slim: 0.25, spacing: 0.42, depth: 0.76, stem: 8 })
    branch(plant, next, { x: 1700, y: 60, angle: 158, length: 560, bend: -24, size: 190, slim: 0.25, spacing: 0.44, depth: 0.9, stem: 7 })
    return plant.light()
  },
  palm(next) {
    const plant = new Plant()
    frond(plant, next, { x: -150, y: 500, angle: 2, length: 1500, bend: 44, depth: 0.32, reach: 0.38 })
    frond(plant, next, { x: -120, y: 260, angle: -20, length: 1380, bend: 34, depth: 0.6, reach: 0.36 })
    frond(plant, next, { x: -170, y: 860, angle: 26, length: 1050, bend: 30, depth: 0.78, reach: 0.4 })
    return plant.light()
  },
  'palm-corner'(next) {
    const plant = new Plant()
    frond(plant, next, { x: 1780, y: 1190, angle: 206, length: 1500, bend: 34, depth: 0.36, reach: 0.36 })
    frond(plant, next, { x: 1700, y: 1370, angle: 236, length: 1380, bend: 22, depth: 0.55, reach: 0.36 })
    frond(plant, next, { x: 1810, y: 860, angle: 184, length: 1180, bend: -26, depth: 0.8, reach: 0.4 })
    return plant.light()
  },
  'palm-fan'(next) {
    const plant = new Plant()
    fan(plant, next, { x: 300, y: 860, angle: -42, size: 700, depth: 0.4 })
    fan(plant, next, { x: 1500, y: 330, angle: 168, size: 560, depth: 0.7, open: 250 })
    fan(plant, next, { x: 1250, y: 1330, angle: -96, size: 520, depth: 0.9, open: 210 })
    return plant.light()
  },
  olive(next) {
    const plant = new Plant()
    const twig = { size: 150, slim: 0.12, spacing: 0.34, opposite: true, spread: [30, 52], stem: 4.5, belly: 0.5, taper: 0.5 }
    branch(plant, next, { ...twig, x: 1500, y: -100, angle: 118, length: 1050, bend: 26, depth: 0.3 })
    branch(plant, next, { ...twig, x: 1130, y: -80, angle: 104, length: 820, bend: 30, depth: 0.5 })
    branch(plant, next, { ...twig, x: 1720, y: 420, angle: 160, length: 820, bend: 24, depth: 0.42 })
    branch(plant, next, { ...twig, x: 520, y: -90, angle: 84, length: 560, bend: 30, depth: 0.74 })
    branch(plant, next, { ...twig, x: -90, y: 1190, angle: -34, length: 720, bend: 18, depth: 0.62 })
    return plant.light()
  },
  fern(next) {
    const plant = new Plant()
    fern(plant, next, { x: -100, y: 1260, angle: -46, length: 1480, bend: 36, depth: 0.3 })
    fern(plant, next, { x: 340, y: 1330, angle: -84, length: 1120, bend: 46, depth: 0.56 })
    fern(plant, next, { x: 1720, y: -120, angle: 134, length: 1000, bend: -30, depth: 0.78 })
    return plant.light()
  },
  curtain() {
    // Pliegues: la tela deja pasar menos luz donde se junta.
    return field((x, y) => {
      const u = x / W + 0.035 * Math.sin(y / 340 + 0.6)
      const fold = 0.5 + 0.27 * Math.sin(u * 27 + 0.4) + 0.16 * Math.sin(u * 48 + 2.1) + 0.1 * Math.sin(u * 91 + 4)
      return clamp(0.1 + 0.9 * smooth(fold) * lerp(1, 0.86, y / H))
    })
  },
  async arch() {
    const x0 = 430
    const x1 = 1130
    const top = 460
    const r = (x1 - x0) / 2
    const door = `<g transform="translate(150 0) skewX(-9)"><path d="M${x0} 1500V${top}A${r} ${r} 0 0 1 ${x1} ${top}V1500Z"/></g>`
    return opening(door, 9, 20, (x, y) => 1 - y / H)
  },
  corner: () => field((x, y) => lerp(0, 1, smooth((Math.hypot((x + 90) / W, ((y + 90) / H) * 0.8) - 0.18) / 0.72))),
  diagonal() {
    const beam = (a, b) => `<path d="M${a} -300L${b} -300L${b - 900} 1500L${a - 900} 1500Z"/>`
    return opening(beam(1050, 1560) + beam(1640, 1790), 12, 34, (x, y) => y / H)
  },
}

/** Combina dos cálculos de luz que se tapan el uno al otro. */
async function await2(a, b) {
  return multiply(await a, await b)
}

// ─── Salida ─────────────────────────────────────────────────────────────────

/** Luz del cielo que llega también a las zonas de sombra. */
const AMBIENT = 0.13

async function render(id, index) {
  const next = mulberry(1000 + index * 97)
  const light = await SCENES[id](next)
  const grain = mulberry(7)
  const pixels = Buffer.alloc(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const value = AMBIENT + (1 - AMBIENT) * clamp(light[(y + PAD) * FULL_W + x + PAD])
    // Medio nivel de grano: sin él, los degradados tan lentos hacen escalones.
    pixels[y * W + x] = clamp(Math.round(value * 255 + (grain() - 0.5)), 0, 255)
  }
  const image = sharp(pixels, { raw: { width: W, height: H, channels: 1 } }).toColourspace('b-w')
  const { size } = await image.clone().webp({ quality: 72, effort: 6 }).toFile(join(OUT, `${id}.webp`))
  await image.clone().resize({ width: 160 }).webp({ quality: 74, effort: 6 }).toFile(join(OUT, `${id}-mini.webp`))
  return size
}

const filter = process.argv[2] ?? ''
await mkdir(OUT, { recursive: true })
let total = 0
for (const [index, id] of Object.keys(SCENES).entries()) {
  if (!id.startsWith(filter)) continue
  const size = await render(id, index)
  total += size
  console.log(`${id.padEnd(16)} ${(size / 1024).toFixed(1).padStart(6)} KB`)
}
console.log(`Total: ${(total / 1024).toFixed(0)} KB`)
