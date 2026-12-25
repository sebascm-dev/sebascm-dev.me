// Lo que alguien ha dejado en los sitios de proyecto: la losa con su musgo, la manta con su cesta y su senda hasta el río, la balsa
// y los recuerdos de cada uno. Módulo puro (sin DOM), en píxeles de arte.

import type { GroveKind } from './grove-theme'
import { BLADE_LIGHT, createBrush, EARTH, GRASS, noise, noiseField, pack, ROCK, SAND, type Color } from './terrain-brush'

/** Rectángulo en píxeles del lienzo; `right` y `bottom` quedan fuera */
export interface Area {
  left: number
  top: number
  right: number
  bottom: number
}

export interface Plot {
  /** Va en el suelo, debajo del río */
  floor: Uint32Array
  /** Va encima de la captura, transparente donde no se pinta */
  front: Uint32Array
  cols: number
  rows: number
  pool: Area
  /** Tablón con el nombre */
  text: Area
  /** Punto de la orilla al que baja la senda */
  shore?: { x: number; y: number }
  /** Playa que lo recibe: hacia dónde queda la tierra, media longitud y media anchura del río */
  beach?: { normalX: number; normalY: number; reach: number; half: number }
  seed: number
}

type Brush = ReturnType<typeof createBrush>

const SHADOW: Color = [20, 30, 30]
const BALL: Color[] = [[214, 222, 92], [160, 172, 56]]
const WOOD: Color[] = [[52, 37, 30], [98, 70, 48], [130, 95, 63], [160, 121, 80]]
/** Sombra en el suelo, sin verde: donde lo hay, el viento siembra hierba */
const DUSK: Color = [15, 20, 22]
/** Cara de la losa, algo más clara que las piedras de la orilla porque le da el sol, y su canto */
const SLAB: Color[] = [[122, 113, 107], [137, 128, 119], [152, 143, 132]]
const SLAB_SIDE: Color = [80, 70, 67]
const CAP: Color[] = [[132, 58, 46], [186, 86, 62], [236, 218, 190]]
const CLOTH: Color[] = [[168, 154, 126], [208, 196, 166], [226, 216, 190]]
const GINGHAM: Color[] = [[206, 192, 162], [168, 100, 82], [132, 56, 50]]

const grow = ({ left, top, right, bottom }: Area, x: number, y = x): Area => ({ left: left - x, top: top - y, right: right + x, bottom: bottom + y })
const holds = ({ left, top, right, bottom }: Area, x: number, y: number) => x >= left && x < right && y >= top && y < bottom

/** Recorre un rectángulo; `skip` es el hueco que se deja libre para la captura */
function fill({ set }: Brush, area: Area, paint: (x: number, y: number) => Color | null, skip?: Area) {
  for (let y = area.top; y < area.bottom; y++) {
    for (let x = area.left; x < area.right; x++) {
      const color = skip && holds(skip, x, y) ? null : paint(x, y)
      if (color) set(x, y, color)
    }
  }
}

/** Velo translúcido de un píxel, para pliegues y sombras que dejan ver lo de debajo */
function veil(pixels: Uint32Array, cols: number, rows: number, x: number, y: number, color: Color, alpha: number) {
  if (x < 0 || y < 0 || x >= cols || y >= rows) return
  pixels[y * cols + x] = ((pack(color) & 0xffffff) | (alpha << 24)) >>> 0
}

function ball({ set }: Brush, x: number, y: number) {
  set(x + 1, y + 2, SHADOW)
  set(x, y + 2, SHADOW)
  for (const [ox, oy] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) set(x + ox, y + oy, BALL[ox + oy > 0 ? 1 : 0])
}

/** Pala de pádel tumbada en la hierba, con sus agujeros y su sombra; `turn` en radianes */
function racket(brush: Brush, x: number, y: number, turn: number, face: Color, edge: Color) {
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
  for (const pass of ['shadow', 'racket'] as const) {
    const drop = pass === 'shadow' ? 1 : 0
    for (let oy = -15; oy <= 15; oy++) {
      for (let ox = -15; ox <= 15; ox++) {
        const along = ox * ux + oy * uy
        const across = -ox * uy + oy * ux
        const head = Math.hypot(along / 6.6, across / 5.4)
        const grip = along > 5.5 && along < 13 && Math.abs(across) < 1.4
        if (head > 1 && !grip) continue
        const hole = Math.abs(along) < 4 && Math.abs(across) < 3.2 && (ox + 40) % 3 === 0 && (oy + 40) % 3 === 0
        const color = pass === 'shadow' ? SHADOW : head > 1 ? (along > 8 ? WOOD[(ox + oy) % 3 ? 1 : 0] : edge) : head > 0.8 ? edge : hole ? SHADOW : face
        brush.set(x + ox + drop, y + oy + drop * 2, color)
      }
    }
  }
}

/** Cesta de mimbre vista desde arriba */
function basket({ set }: Brush, x: number, y: number) {
  for (let oy = -8; oy <= 10; oy++) {
    for (let ox = -11; ox <= 12; ox++) {
      const distance = Math.hypot(ox / 10, oy / 7)
      if (distance <= 1) {
        const weave = (Math.floor((ox + 40) / 2) + Math.floor((oy + 40) / 2)) % 2
        set(x + ox, y + oy, distance > 0.84 ? WOOD[oy < 0 ? 3 : 0] : distance > 0.7 ? WOOD[2] : oy < 0 ? GINGHAM[weave ? 2 : 0] : WOOD[weave ? 3 : 1])
      } else if (Math.hypot((ox - 1) / 10, (oy - 2) / 7) <= 1) set(x + ox, y + oy, SHADOW)
    }
  }
  for (let oy = -8; oy <= 7; oy++) {
    set(x, y + oy, WOOD[3])
    set(x + 1, y + oy, WOOD[0])
  }
}

/** Senda pisada que baja de la manta a la orilla, como la del prado de los patos */
function trail({ set }: Brush, { cols, rows, pool, shore, seed }: Plot) {
  if (!shore) return
  const from = { x: (pool.left + pool.right) / 2, y: (pool.top + pool.bottom) / 2 }
  const [dx, dy] = [shore.x - from.x, shore.y - from.y]
  const length = Math.hypot(dx, dy) || 1
  const [wide, fine] = [noiseField(cols, rows, 11, seed + 3), noiseField(cols, rows, 4, seed + 9)]
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (length * length)))
      // Serpentea un poco y se abre al llegar al agua
      const bend = Math.sin(t * Math.PI) * 5
      const off = Math.hypot(x - from.x - dx * t + (dy / length) * bend, y - from.y - dy * t - (dx / length) * bend)
      const index = y * cols + x
      const edge = 6 + t * t * 7 - off + (wide[index] - 0.5) * 7 + (fine[index] - 0.5) * 4
      if (edge < 0 || (edge < 1.5 && (x + y) % 2)) continue
      const speck = noise(x, y, 5)
      set(x, y, EARTH[speck > 0.965 ? 3 : edge < 1.5 ? 0 : edge < 4 || speck < 0.05 ? 1 : 2])
    }
  }
}

/** Lo que sube la arena desde la orilla */
const FAN_HEIGHT = 28

/** Abanico de arena al final de la senda, como el del prado de los patos: la tierra se deshace en arena con cordones */
function sandFan({ set, pebble }: Brush, { cols, rows, shore, beach, seed }: Plot) {
  if (!shore || !beach) return
  const { normalX, normalY, reach, half } = beach
  const [wide, middle, fine] = [18, 9, 4].map((scale, i) => noiseField(cols, rows, scale, seed + 20 + i))
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const [dx, dy] = [x + 0.5 - shore.x, y + 0.5 - shore.y]
      const up = dx * normalX + dy * normalY
      const side = (dx * normalY - dy * normalX) / (reach * 1.05)
      // Sigue por debajo del agua, que la tapa, para que no quede un hueco en la orilla
      if (Math.abs(side) >= 1.2 || up < -half * 0.8) continue
      const index = y * cols + x
      const sand = FAN_HEIGHT * (1 - side * side) - up + (wide[index] - 0.5) * 12 + (middle[index] - 0.5) * 8 + (fine[index] - 0.5) * 4
      if (sand <= 0) continue
      const checker = (x + y) % 2
      const ripple = (up + wide[index] * 16) / 8.5
      const crest = ripple - Math.floor(ripple)
      const speck = noise(x, y, 5)
      const dune = middle[index] < 0.42 ? 2 : crest < 0.13 ? 1 : crest < 0.25 && checker ? 3 : 2
      set(x, y, sand < 1.6 ? EARTH[1] : sand < 3.4 ? EARTH[checker ? 2 : 1] : sand < 6 ? EARTH[checker ? 3 : 2]
        : sand < 9 ? (checker ? SAND[0] : EARTH[3]) : SAND[speck > 0.975 ? 0 : speck < 0.03 ? 3 : dune])
    }
  }
  // Guijarros a los lados, lejos del paso
  for (const [along, up, radius] of [[-0.62, 9, 1.9], [0.7, 8, 1.6], [0.52, 13, 1.3]]) {
    pebble(Math.round(shore.x + normalX * up + normalY * along * reach), Math.round(shore.y + normalY * up - normalX * along * reach), radius, radius * 0.84)
  }
}

/** Manta de cuadros con la web en el centro: sus dobleces, piedras en las esquinas y la cesta */
function paintBlanket(floor: Brush, front: Brush, plot: Plot, keepsake: GroveKind['keepsake']) {
  const { pool, text, cols, rows, seed } = plot
  trail(floor, plot)
  sandFan(floor, plot)
  const cloth = grow(pool, 8, 7)
  // El borde ondea: ninguna manta queda recta sobre la hierba
  const wave = (at: number, salt: number) => Math.round((noise(at >> 3, seed, salt) - 0.5) * 2.4)
  const onCloth = (x: number, y: number) =>
    x >= cloth.left + wave(y, 401) && x < cloth.right + wave(y, 402) && y >= cloth.top + wave(x, 403) && y < cloth.bottom + wave(x, 404)
  const around = grow(cloth, 4)
  for (let y = around.top; y < around.bottom; y++) {
    for (let x = around.left; x < around.right; x++) {
      if (!onCloth(x, y) && onCloth(x - 1, y - 2)) veil(plot.front, cols, rows, x, y, [8, 16, 14], 150)
    }
  }
  fill(front, around, (x, y) => {
    if (!onCloth(x, y)) {
      // Flecos en los lados cortos
      return y % 2 === 0 && (onCloth(x + 2, y) || onCloth(x - 2, y)) && y > cloth.top + 1 && y < cloth.bottom - 2 ? CLOTH[1] : null
    }
    const stripe = (Math.floor((x - cloth.left + 200) / 3) % 2) + (Math.floor((y - cloth.top + 200) / 3) % 2)
    const base = GINGHAM[stripe]
    const shade = y > cloth.bottom - 3 || x > cloth.right - 3 ? 0.82 : 1
    return [base[0] * shade, base[1] * shade, base[2] * shade].map(Math.round) as unknown as Color
  }, pool)
  // Marcas de haber estado doblada
  const [width, height] = [cloth.right - cloth.left, cloth.bottom - cloth.top]
  for (const part of [1 / 3, 2 / 3]) {
    const x = Math.round(cloth.left + width * part)
    for (let y = pool.top; y < pool.bottom; y++) {
      veil(plot.front, cols, rows, x, y, [10, 14, 20], 46)
      veil(plot.front, cols, rows, x + 1, y, [255, 250, 230], 22)
    }
  }
  const fold = Math.round(cloth.top + height / 2)
  for (let x = pool.left; x < pool.right; x++) {
    veil(plot.front, cols, rows, x, fold, [10, 14, 20], 46)
    veil(plot.front, cols, rows, x, fold + 1, [255, 250, 230], 22)
  }
  front.pebble(cloth.left + 2, cloth.top + 2, 4, 3.4)
  front.pebble(cloth.left + 3, cloth.bottom - 2, 3.4, 2.9)
  basket(front, cloth.right - 1, cloth.top + 3)
  if (keepsake === 'rackets') {
    racket(front, cloth.right + 5, cloth.bottom - 8, 1.25, [190, 88, 58], [218, 200, 172])
    racket(front, cloth.right + 1, text.top + 6, 0.35, [52, 142, 142], [196, 214, 204])
    ball(front, cloth.right + 9, cloth.top + 24)
    ball(front, cloth.left - 6, cloth.bottom - 10)
  }
}

/** Seta vista desde arriba, con su sombra */
function mushroom({ set }: Brush, x: number, y: number, radius: number) {
  for (let oy = -radius; oy <= radius + 1; oy++) {
    for (let ox = -radius; ox <= radius + 1; ox++) {
      const [inCap, inShade] = [Math.hypot(ox, oy) <= radius + 0.3, Math.hypot(ox - 1, oy - 1) <= radius + 0.3]
      if (inCap) set(x + ox, y + oy, ox + oy > radius * 0.7 ? CAP[0] : noise(x + ox, y + oy, 431) > 0.8 ? CAP[2] : CAP[1])
      else if (inShade) set(x + ox, y + oy, DUSK)
    }
  }
}

/**
 * Gran losa plana al sol, de la misma piedra que las de la orilla. La web está pintada en ella: el musgo y
 * los desconchones le comen el borde y las grietas la cruzan.
 */
function paintSlab(floor: Brush, front: Brush, plot: Plot) {
  const { pool, cols, rows, seed } = plot
  const [cx, cy] = [(pool.left + pool.right) / 2, (pool.top + pool.bottom) / 2]
  const [hw, hh] = [(pool.right - pool.left) / 2, (pool.bottom - pool.top) / 2]
  const [broad, middle, fine] = [16, 7, 3].map((scale, i) => noiseField(cols, rows, scale, seed + 40 + i))
  const at = (x: number, y: number) => Math.max(0, Math.min(rows - 1, y)) * cols + Math.max(0, Math.min(cols - 1, x))
  // Distancia al borde de la losa, con las esquinas rotas y el contorno mellado: positiva dentro
  const inside = (x: number, y: number) => {
    const [dx, dy] = [Math.abs(x - cx) - hw - 11, Math.abs(y - cy) - hh - 9]
    const corner = (dx + dy + 11) * 0.72
    return -Math.max(dx, dy, corner) + (broad[at(x, y)] - 0.5) * 4.6 + (middle[at(x, y)] - 0.5) * 2.4
  }
  /** Lo que el borde de la pintura ha perdido, en píxeles hacia dentro */
  const worn = (x: number, y: number) => {
    const edge = Math.min(x - pool.left, pool.right - 1 - x, y - pool.top, pool.bottom - 1 - y)
    const corner = Math.max(0, 9 - Math.min(x - pool.left, pool.right - 1 - x) - Math.min(y - pool.top, pool.bottom - 1 - y))
    return edge - corner - middle[at(x, y)] * 4.4 - fine[at(x, y)] * 3 + 2.2
  }
  const THICK = 5
  const stone = (x: number, y: number): Color => {
    const slope = inside(x + 2, y + 2) - inside(x - 2, y - 2)
    const depth = inside(x, y)
    const tone = broad[at(x, y)] * 0.6 + middle[at(x, y)] * 0.4 + (fine[at(x, y)] - 0.5) * 0.35 + ((x + y) % 2 ? 0.03 : -0.03)
    if (depth < 1) return ROCK.outline
    if (depth < 3.4) return slope > 0 ? ROCK.light : ROCK.dark
    return tone > 0.6 ? SLAB[2] : tone > 0.4 ? SLAB[1] : SLAB[0]
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const depth = inside(x, y)
      if (depth > 0) floor.set(x, y, stone(x, y))
      // El canto, y la sombra que echa en la hierba
      else if (inside(x, y - THICK) > 0) floor.set(x, y, inside(x, y - THICK) < 1 || depth > -1 ? ROCK.outline : noise(x >> 1, y, 432) > 0.7 ? ROCK.dark : SLAB_SIDE)
      else if (inside(x - 3, y - THICK - 3) > 0) floor.set(x, y, DUSK)
    }
  }

  // Encima de la pintura: grano de la piedra, desconchones y musgo
  for (let y = pool.top; y < pool.bottom; y++) {
    for (let x = pool.left; x < pool.right; x++) {
      const left = worn(x, y)
      const base = stone(x, y)
      // La pintura se va perdiendo: piedra viva, luego un velo de piedra
      if (left < 0) front.set(x, y, base)
      else if (left < 2.6) veil(plot.front, cols, rows, x, y, base, left < 1.2 ? 170 : 95)
      else if (middle[at(x, y)] * 0.6 + fine[at(x, y)] * 0.4 > 0.66) veil(plot.front, cols, rows, x, y, base, 70)
    }
  }
  // Grietas: entran desde el canto y se afinan hacia dentro
  for (const [fromX, fromY, turn, length] of [[pool.right + 9, cy + hh * 0.35, Math.PI * 0.93, hw * 0.75], [cx - hw * 0.45, pool.top - 8, Math.PI * 0.38, hh * 0.8], [cx + hw * 0.2, pool.bottom + 8, -Math.PI * 0.36, hh * 0.55]]) {
    let [x, y, angle] = [fromX, fromY, turn]
    for (let step = 0; step < length; step++) {
      if (step % 5 === 0) angle = turn + (noise(step, fromX, seed + 44) - 0.5) * 1.5
      x += Math.cos(angle)
      y += Math.sin(angle)
      const [px, py] = [Math.round(x), Math.round(y)]
      const alpha = Math.round(190 * (1 - (step / length) * 0.7))
      veil(plot.front, cols, rows, px, py, [40, 33, 33], alpha)
      veil(plot.front, cols, rows, px, py + 1, [214, 206, 194], alpha >> 2)
    }
  }
  // Musgo: almohadillas en dos esquinas, que trepan por el canto y se deshacen en motas
  const pads = [[-1.04, -1, 16], [-0.5, -1.2, 9], [1.06, 0.72, 17], [0.55, 1.16, 12], [-1.1, 0.35, 9]]
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (inside(x, y) < -2 || worn(x, y) > 6) continue
      let depth = -9
      for (const [u, v, radius] of pads) depth = Math.max(depth, radius - Math.hypot(x - cx - u * hw, (y - cy - v * hh) * 1.25))
      depth += (middle[at(x, y)] - 0.5) * 13 + (fine[at(x, y)] - 0.5) * 7
      if (depth < 0 || (depth < 2.5 && noise(x, y, 434) < 0.45)) continue
      const lit = depth * 0.09 + (fine[at(x, y)] - 0.5) * 1.5 + noise(x, y, 435) * 0.5
      front.set(x, y, depth < 1.6 ? GRASS[1] : lit > 1.45 ? BLADE_LIGHT : lit > 1 ? GRASS[5] : lit > 0.55 ? GRASS[4] : lit > 0.2 ? GRASS[3] : GRASS[2])
    }
  }
  // Lo que crece al pie
  for (const [u, v, size] of [[-1, -0.5, 6], [-0.62, -1, 5], [1, 0.55, 7], [0.55, -1, 4.5], [-1, 0.45, 5], [0.86, 1, 6]]) {
    front.tuft(Math.round(cx + u * (hw + 13)), Math.round(cy + v * (hh + 12)), size)
  }
  for (const [u, v, x, y, radius] of [[-1, 1, -4, 6, 3], [-1, 1, 3, 10, 2], [-1, 1, -10, 10, 2], [1, -1, 15, -4, 2], [1, -1, 11, -9, 3]]) {
    mushroom(front, Math.round(cx + u * hw + x), Math.round(cy + v * hh + y), radius)
  }
}

/** Troncos atados, con la web tensada encima como un toldo */
function paintRaft(front: Brush, { front: pixels, cols, rows, pool, seed }: Plot) {
  const deck = grow(pool, 8, 5)
  const LOG = 6
  const count = Math.ceil((deck.bottom - deck.top) / LOG)
  const ends = (row: number) => {
    const at = Math.floor((row - deck.top) / LOG)
    return { left: deck.left - Math.floor(noise(at, seed, 411) * 4), right: deck.right + Math.floor(noise(at, seed, 412) * 4) }
  }
  const bottom = deck.top + count * LOG
  for (let y = deck.top; y < bottom + 4; y++) {
    const { left, right } = ends(Math.min(y, bottom - 1))
    for (let x = left + 1; x < right + 3; x++) if (!holds(pool, x, y)) veil(pixels, cols, rows, x, y, [8, 34, 46], 130)
  }
  for (let y = deck.top; y < bottom; y++) {
    const { left, right } = ends(y)
    const v = (y - deck.top) % LOG
    fill(front, { left, right, top: y, bottom: y + 1 }, (x) => {
      if (v === LOG - 1) return WOOD[0]
      if (x < left + 2 || x >= right - 2) return v === 0 ? WOOD[1] : WOOD[3]
      return WOOD[Math.min(3, (v < 2 ? 2 : 1) + (noise(x >> 2, y, 413) > 0.82 ? 1 : 0))]
    }, pool)
  }
  // Cuerdas que atan los troncos
  for (const x of [deck.left + 3, deck.right - 5]) {
    fill(front, { left: x, right: x + 2, top: deck.top, bottom }, (px, y) => CLOTH[(px + y) % 2 ? 0 : 1])
  }
  fill(front, grow(pool, 1), (x, y) => CLOTH[noise(x >> 1, y >> 1, 414) > 0.7 ? 1 : 2], pool)
  // Cabo del ancla
  front.line(deck.left + 2, bottom - 3, deck.left - 9, bottom + 5, (t) => CLOTH[t > 0.5 ? 0 : 1])
}

/** Piedras planas apiladas en la orilla */
function stones({ pebble }: Brush, x: number, y: number) {
  pebble(x, y, 7, 5.4)
  pebble(x - 0.5, y - 2.5, 5, 3.8)
  pebble(x, y - 5, 3.2, 2.5)
  pebble(x - 0.5, y - 7, 1.7, 1.4)
}

export function paintPlot({ theme, keepsake }: GroveKind, plot: Plot) {
  const [floor, front] = [plot.floor, plot.front].map((pixels) => createBrush(pixels, plot.cols, plot.rows))
  if (theme === 'blanket') paintBlanket(floor, front, plot, keepsake)
  if (theme === 'raft') paintRaft(front, plot)
  if (theme === 'slab') paintSlab(floor, front, plot)
  if (keepsake === 'stones') {
    stones(front, plot.pool.right + 7, plot.pool.top + 4)
    stones(front, plot.pool.left - 8, plot.pool.bottom - 3)
  }
}
