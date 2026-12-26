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
  /** Cuánto más de cerca se ve que en el Hero (1): las piezas crecen, pero el píxel sigue igual de fino */
  zoom: number
  /** En la ficha: la captura se funde con lo que la sostiene, con su grano y sus desconchones */
  isPrinted?: boolean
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

/** De cerca, la captura deja de ser una pantalla: está estampada en la tela, con su hilo, sus arrugas y el borde gastado */
/** Cuánto se nota lo que hay debajo de la captura: del todo en el canto y casi nada en el centro, que es lo que se lee */
const grip = (inward: number, reach: number) => 1 - 0.82 * Math.min(1, Math.max(0, inward / reach))

function printOnCloth({ front, cols, rows, pool, seed, zoom }: Plot) {
  const [folds, creases, fine] = [26, 11, 3].map((scale, i) => noiseField(cols, rows, scale, seed + 70 + i))
  for (let y = pool.top; y < pool.bottom; y++) {
    for (let x = pool.left; x < pool.right; x++) {
      const i = y * cols + x
      const back = Math.max(0, i - cols * 3 - 3)
      // La luz viene de arriba a la izquierda, como en el resto del paisaje
      const slope = (folds[i] - folds[back]) * 95 + (creases[i] - creases[back]) * 48
      const edge = Math.min(x - pool.left, pool.right - 1 - x, y - pool.top, pool.bottom - 1 - y)
      const thread = (x + y) % 2 ? 9 : y % 2 ? -7 : 0
      if (edge < fine[i] * 3.4 * zoom - zoom) veil(front, cols, rows, x, y, CLOTH[(x + y) % 2 ? 1 : 0], edge < fine[i] * 2 * zoom - zoom ? 215 : 110)
      else {
        const light = slope + thread
        veil(front, cols, rows, x, y, light > 0 ? CLOTH[2] : [22, 20, 30], Math.round(Math.min(70, 20 + Math.abs(light) * (light > 0 ? 1.1 : 1.9)) * grip(edge, 9 * zoom)))
      }
    }
  }
}

function ball({ set }: Brush, x: number, y: number, zoom: number) {
  if (zoom > 1) {
    const radius = 1.7 * zoom
    for (let oy = -Math.ceil(radius); oy <= radius * 2; oy++) {
      for (let ox = -Math.ceil(radius); ox <= radius * 2; ox++) {
        const seam = Math.abs(Math.hypot(ox - radius * 1.1, oy + radius * 0.5) - radius) < 0.5
        if (Math.hypot(ox, oy) <= radius) set(x + ox, y + oy, seam ? CLOTH[2] : BALL[ox + oy > radius * 0.5 ? 1 : 0])
        else if (Math.hypot(ox - zoom * 0.6, oy - zoom) <= radius) set(x + ox, y + oy, SHADOW)
      }
    }
    return
  }
  set(x + 1, y + 2, SHADOW)
  set(x, y + 2, SHADOW)
  for (const [ox, oy] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) set(x + ox, y + oy, BALL[ox + oy > 0 ? 1 : 0])
}

/** Separación entre los agujeros de una pala */
const PITCH = 3

/** Pala de pádel tumbada en la hierba, con sus agujeros y su sombra; `turn` en radianes */
function racket(brush: Brush, x: number, y: number, turn: number, face: Color, edge: Color, zoom: number) {
  const span = Math.ceil(15 * zoom)
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
  for (const pass of ['shadow', 'racket'] as const) {
    const drop = pass === 'shadow' ? 1 : 0
    for (let oy = -span; oy <= span; oy++) {
      for (let ox = -span; ox <= span; ox++) {
        const along = (ox * ux + oy * uy) / zoom
        const across = (-ox * uy + oy * ux) / zoom
        const head = Math.hypot(along / 6.6, across / 5.4)
        const grip = along > 5.5 && along < 13 && Math.abs(across) < 1.4
        if (head > 1 && !grip) continue
        const hole = Math.abs(along) < 4 && Math.abs(across) < 3.2 && (ox + 61) % PITCH === 0 && (oy + 61) % PITCH === 0
        const color = pass === 'shadow' ? SHADOW : head > 1 ? (along > 8 ? WOOD[(ox + oy) % 3 ? 1 : 0] : edge) : head > 0.8 ? edge : hole ? SHADOW : face
        brush.set(x + ox + drop * zoom, y + oy + drop * 2 * zoom, color)
      }
    }
  }
}

/** Cesta de mimbre vista desde arriba */
function basket({ set }: Brush, x: number, y: number, zoom: number) {
  const [rx, ry] = [10 * zoom, 7 * zoom]
  for (let oy = -8 * zoom; oy <= 10 * zoom; oy++) {
    for (let ox = -11 * zoom; ox <= 12 * zoom; ox++) {
      const distance = Math.hypot(ox / rx, oy / ry)
      if (distance <= 1) {
        const weave = (Math.floor((ox + 40) / 2) + Math.floor((oy + 40) / 2)) % 2
        set(x + ox, y + oy, distance > 0.84 ? WOOD[oy < 0 ? 3 : 0] : distance > 0.7 ? WOOD[2] : oy < 0 ? GINGHAM[weave ? 2 : 0] : WOOD[weave ? 3 : 1])
      } else if (Math.hypot((ox - zoom) / rx, (oy - 2 * zoom) / ry) <= 1) set(x + ox, y + oy, SHADOW)
    }
  }
  for (let oy = -8 * zoom; oy <= 7 * zoom; oy++) {
    for (let ox = 0; ox < zoom; ox++) set(x + ox, y + oy, WOOD[ox % 2 && oy % 3 ? 2 : 3])
    set(x + zoom, y + oy, WOOD[0])
  }
}

/** Senda pisada que baja de la manta a la orilla, como la del prado de los patos */
function trail({ set }: Brush, { cols, rows, pool, shore, seed, zoom }: Plot) {
  if (!shore) return
  const from = { x: (pool.left + pool.right) / 2, y: (pool.top + pool.bottom) / 2 }
  const [dx, dy] = [shore.x - from.x, shore.y - from.y]
  const length = Math.hypot(dx, dy) || 1
  const [wide, fine] = [noiseField(cols, rows, 11, seed + 3), noiseField(cols, rows, 4, seed + 9)]
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const t = Math.max(0, Math.min(1, ((x - from.x) * dx + (y - from.y) * dy) / (length * length)))
      // Serpentea un poco y se abre al llegar al agua
      const bend = Math.sin(t * Math.PI) * 5 * zoom
      const off = Math.hypot(x - from.x - dx * t + (dy / length) * bend, y - from.y - dy * t - (dx / length) * bend)
      const index = y * cols + x
      const edge = (6 + t * t * 7) * zoom - off + (wide[index] - 0.5) * 7 * zoom + (fine[index] - 0.5) * 4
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
  const { pool, text, cols, rows, seed, zoom } = plot
  trail(floor, plot)
  sandFan(floor, plot)
  const cloth = grow(pool, 8 * zoom, 7 * zoom)
  // El borde ondea: ninguna manta queda recta sobre la hierba
  const wave = (at: number, salt: number) => Math.round((noise(Math.floor(at / 8 / zoom), seed, salt) - 0.5) * 2.4 * zoom)
  const onCloth = (x: number, y: number) =>
    x >= cloth.left + wave(y, 401) && x < cloth.right + wave(y, 402) && y >= cloth.top + wave(x, 403) && y < cloth.bottom + wave(x, 404)
  const around = grow(cloth, 4 * zoom)
  for (let y = around.top; y < around.bottom; y++) {
    for (let x = around.left; x < around.right; x++) {
      if (!onCloth(x, y) && onCloth(x - zoom, y - 2 * zoom)) veil(plot.front, cols, rows, x, y, [8, 16, 14], 150)
    }
  }
  fill(front, around, (x, y) => {
    if (!onCloth(x, y)) {
      // Flecos en los lados cortos
      return y % 2 === 0 && (onCloth(x + 2 * zoom, y) || onCloth(x - 2 * zoom, y)) && y > cloth.top + 1 && y < cloth.bottom - 2 ? CLOTH[1] : null
    }
    const check = 3 * zoom
    const stripe = (Math.floor((x - cloth.left + 200 * zoom) / check) % 2) + (Math.floor((y - cloth.top + 200 * zoom) / check) % 2)
    const base = GINGHAM[stripe]
    // De cerca se ve el hilo
    const thread = zoom > 1 && (x + y) % 2 ? 0.94 : 1
    const shade = (y > cloth.bottom - 3 * zoom || x > cloth.right - 3 * zoom ? 0.82 : 1) * thread
    return [base[0] * shade, base[1] * shade, base[2] * shade].map(Math.round) as unknown as Color
  }, pool)
  if (plot.isPrinted) printOnCloth(plot)
  // Marcas de haber estado doblada
  const [width, height] = [cloth.right - cloth.left, cloth.bottom - cloth.top]
  for (const part of [1 / 3, 2 / 3]) {
    const x = Math.round(cloth.left + width * part)
    for (let y = pool.top; y < pool.bottom; y++) {
      veil(plot.front, cols, rows, x, y, [10, 14, 20], plot.isPrinted ? 16 : 46)
      veil(plot.front, cols, rows, x + 1, y, [255, 250, 230], plot.isPrinted ? 8 : 22)
    }
  }
  const fold = Math.round(cloth.top + height / 2)
  for (let x = pool.left; x < pool.right; x++) {
    veil(plot.front, cols, rows, x, fold, [10, 14, 20], plot.isPrinted ? 16 : 46)
    veil(plot.front, cols, rows, x, fold + 1, [255, 250, 230], plot.isPrinted ? 8 : 22)
  }
  front.pebble(cloth.left + 2 * zoom, cloth.top + 2 * zoom, 4 * zoom, 3.4 * zoom)
  front.pebble(cloth.left + 3 * zoom, cloth.bottom - 2 * zoom, 3.4 * zoom, 2.9 * zoom)
  basket(front, cloth.right - zoom, cloth.top + 3 * zoom, zoom)
  if (keepsake === 'rackets') {
    racket(front, cloth.right + 5 * zoom, cloth.bottom - 8 * zoom, 1.25, [190, 88, 58], [218, 200, 172], zoom)
    racket(front, cloth.right + zoom, text.top + 6 * zoom, 0.35, [52, 142, 142], [196, 214, 204], zoom)
    ball(front, cloth.right + 9 * zoom, cloth.top + 24 * zoom, zoom)
    ball(front, cloth.left - 6 * zoom, cloth.bottom - 10 * zoom, zoom)
  }
}

/** Seta vista desde arriba, con su sombra */
function mushroom({ set }: Brush, x: number, y: number, radius: number, zoom: number) {
  for (let oy = -radius; oy <= radius + zoom; oy++) {
    for (let ox = -radius; ox <= radius + zoom; ox++) {
      const [inCap, inShade] = [Math.hypot(ox, oy) <= radius + 0.3, Math.hypot(ox - zoom, oy - zoom) <= radius + 0.3]
      if (inCap) set(x + ox, y + oy, ox + oy > radius * 0.7 ? CAP[0] : noise(Math.floor((x + ox) / zoom), Math.floor((y + oy) / zoom), 431) > 0.8 ? CAP[2] : CAP[1])
      else if (inShade) set(x + ox, y + oy, DUSK)
    }
  }
}

/**
 * Gran losa plana al sol, de la misma piedra que las de la orilla. La web está pintada en ella: el musgo y
 * los desconchones le comen el borde y las grietas la cruzan.
 */
function paintSlab(floor: Brush, front: Brush, plot: Plot) {
  const { pool, cols, rows, seed, zoom, isPrinted } = plot
  /** En una losa pequeña, desconchones pequeños: la captura tiene que verse */
  const wear = zoom > 1 ? 0.62 : 0.3
  const [cx, cy] = [(pool.left + pool.right) / 2, (pool.top + pool.bottom) / 2]
  const [hw, hh] = [(pool.right - pool.left) / 2, (pool.bottom - pool.top) / 2]
  const [broad, middle, fine] = [16 * zoom, 7 * zoom, 3].map((scale, i) => noiseField(cols, rows, scale, seed + 40 + i))
  const at = (x: number, y: number) => Math.max(0, Math.min(rows - 1, y)) * cols + Math.max(0, Math.min(cols - 1, x))
  // Distancia al borde de la losa, con las esquinas rotas y el contorno mellado: positiva dentro
  const inside = (x: number, y: number) => {
    const [dx, dy] = [Math.abs(x - cx) - hw - 11 * zoom, Math.abs(y - cy) - hh - 9 * zoom]
    const corner = (dx + dy + 11 * zoom) * 0.72
    return -Math.max(dx, dy, corner) + ((broad[at(x, y)] - 0.5) * 4.6 + (middle[at(x, y)] - 0.5) * 2.4) * zoom
  }
  /** Lo que el borde de la pintura ha perdido, en píxeles hacia dentro */
  const worn = (x: number, y: number) => {
    const edge = Math.min(x - pool.left, pool.right - 1 - x, y - pool.top, pool.bottom - 1 - y)
    const corner = Math.max(0, 9 * zoom - Math.min(x - pool.left, pool.right - 1 - x) - Math.min(y - pool.top, pool.bottom - 1 - y))
    // De cerca se ve cómo la pintura se ha ido saltando a trozos desde el canto
    if (isPrinted) return edge - (corner * 1.3 + broad[at(x, y)] * 17 + middle[at(x, y)] * 13 + fine[at(x, y)] * 5 - 12) * wear
    return edge - corner - middle[at(x, y)] * 4.4 * zoom - fine[at(x, y)] * 3 + 2.2 * zoom
  }
  /** Relieve de la piedra: positivo donde le da la luz, negativo en los hoyos */
  const relief = (x: number, y: number) =>
    (middle[at(x, y)] - middle[at(x - 2, y - 2)]) * 5 + (fine[at(x, y)] - fine[at(x - 1, y - 1)]) * 1.1 + (broad[at(x, y)] - 0.5) * 0.7
  const THICK = 5 * zoom
  const stone = (x: number, y: number): Color => {
    const slope = inside(x + 2, y + 2) - inside(x - 2, y - 2)
    const depth = inside(x, y)
    const tone = broad[at(x, y)] * 0.6 + middle[at(x, y)] * 0.4 + (fine[at(x, y)] - 0.5) * 0.35 + ((x + y) % 2 ? 0.03 : -0.03)
    if (depth < 1) return ROCK.outline
    if (depth < 3.4 * zoom - (zoom > 1 ? fine[at(x, y)] * 5 : 0)) return slope > 0 ? ROCK.light : ROCK.dark
    return tone > 0.6 ? SLAB[2] : tone > 0.4 ? SLAB[1] : SLAB[0]
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const depth = inside(x, y)
      if (depth > 0) floor.set(x, y, stone(x, y))
      // El canto, y la sombra que echa en la hierba
      else if (inside(x, y - THICK) > 0) floor.set(x, y, inside(x, y - THICK) < 1 || depth > -1 ? ROCK.outline : noise(x >> 1, y, 432) > 0.7 ? ROCK.dark : SLAB_SIDE)
      else if (inside(x - 3 * zoom, y - THICK - 3 * zoom) > 0) floor.set(x, y, DUSK)
    }
  }

  // Encima de la pintura: grano de la piedra, desconchones y musgo
  for (let y = pool.top; y < pool.bottom; y++) {
    for (let x = pool.left; x < pool.right; x++) {
      const left = worn(x, y)
      const base = stone(x, y)
      // La pintura se va perdiendo: piedra viva, luego un velo de piedra
      if (isPrinted) {
        const light = relief(x, y)
        const pit = middle[at(x, y)] * 0.55 + fine[at(x, y)] * 0.45
        if (left < 0) front.set(x, y, left > -1.4 && (x + y) % 2 ? SLAB_SIDE : base)
        // La pintura cubre poco: el grano, los poros y la luz de la losa pasan a través
        else if (left < 5 * wear && pit > 0.42) veil(plot.front, cols, rows, x, y, base, 205)
        else if (left < 11 * wear && pit > 0.7) veil(plot.front, cols, rows, x, y, base, 150)
        else veil(plot.front, cols, rows, x, y, light > 0.16 ? SLAB[2] : light > -0.14 ? SLAB[0] : SLAB_SIDE, Math.round((60 + Math.min(26, Math.abs(light) * 30)) * grip(left, 16 * wear)))
      } else if (left < 0) front.set(x, y, base)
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
      // En la ficha se paran al llegar a la captura: cruzarían lo que hay que leer
      if (isPrinted && worn(px, py) > 7 * wear) break
      const alpha = Math.round(190 * (1 - (step / length) * 0.7))
      veil(plot.front, cols, rows, px, py, [40, 33, 33], alpha)
      // De cerca la grieta es más ancha; de lejos la remata un filo de luz
      if (!isPrinted) veil(plot.front, cols, rows, px, py + 1, [214, 206, 194], alpha >> 2)
      else if (step < length * 0.6) veil(plot.front, cols, rows, px + 1, py, [52, 43, 42], alpha)
    }
  }
  // Musgo: almohadillas en dos esquinas, que trepan por el canto y se deshacen en motas
  const pads = [[-1.04, -1, 16], [-0.5, -1.2, 9], [1.06, 0.72, 17], [0.55, 1.16, 12], [-1.1, 0.35, 9]].map(([u, v, radius]) => [u, v, radius * zoom])
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (inside(x, y) < -2 * zoom || worn(x, y) > 6 * zoom) continue
      let depth = -9
      for (const [u, v, radius] of pads) depth = Math.max(depth, radius - Math.hypot(x - cx - u * hw, (y - cy - v * hh) * 1.25))
      depth += (middle[at(x, y)] - 0.5) * 13 * zoom + (fine[at(x, y)] - 0.5) * 7
      if (depth < 0 || (depth < 2.5 && noise(x, y, 434) < 0.45)) continue
      const lit = (depth * 0.09) / zoom + (fine[at(x, y)] - 0.5) * 1.5 + noise(x, y, 435) * 0.5
      front.set(x, y, depth < 1.6 ? GRASS[1] : lit > 1.45 ? BLADE_LIGHT : lit > 1 ? GRASS[5] : lit > 0.55 ? GRASS[4] : lit > 0.2 ? GRASS[3] : GRASS[2])
    }
  }
  // Lo que crece al pie
  for (const [u, v, size] of [[-1, -0.5, 6], [-0.62, -1, 5], [1, 0.55, 7], [0.55, -1, 4.5], [-1, 0.45, 5], [0.86, 1, 6]]) {
    front.tuft(Math.round(cx + u * (hw + 13 * zoom)), Math.round(cy + v * (hh + 12 * zoom)), size * (1 + (zoom - 1) * 0.6))
  }
  for (const [u, v, x, y, radius] of [[-1, 1, -4, 6, 3], [-1, 1, 3, 10, 2], [-1, 1, -10, 10, 2], [1, -1, 15, -4, 2], [1, -1, 11, -9, 3]]) {
    mushroom(front, Math.round(cx + u * hw + x * zoom), Math.round(cy + v * hh + y * zoom), radius * zoom, zoom)
  }
}

/** Troncos atados, con la web tensada encima como un toldo */
function paintRaft(front: Brush, plot: Plot) {
  const { front: pixels, cols, rows, pool, seed, zoom } = plot
  const deck = grow(pool, 8 * zoom, 5 * zoom)
  const LOG = 6 * zoom
  const count = Math.ceil((deck.bottom - deck.top) / LOG)
  const ends = (row: number) => {
    const at = Math.floor((row - deck.top) / LOG)
    return { left: deck.left - Math.floor(noise(at, seed, 411) * 4 * zoom), right: deck.right + Math.floor(noise(at, seed, 412) * 4 * zoom) }
  }
  const bottom = deck.top + count * LOG
  for (let y = deck.top; y < bottom + 4 * zoom; y++) {
    const { left, right } = ends(Math.min(y, bottom - 1))
    for (let x = left + 1; x < right + 3 * zoom; x++) if (!holds(pool, x, y)) veil(pixels, cols, rows, x, y, [8, 34, 46], 130)
  }
  for (let y = deck.top; y < bottom; y++) {
    const { left, right } = ends(y)
    const v = (y - deck.top) % LOG
    fill(front, { left, right, top: y, bottom: y + 1 }, (x) => {
      if (v === LOG - 1) return WOOD[0]
      if (x < left + 2 * zoom || x >= right - 2 * zoom) return v < zoom ? WOOD[1] : WOOD[3]
      return WOOD[Math.min(3, (v < 2 * zoom ? 2 : 1) + (noise(x >> 2, y, 413) > 0.82 ? 1 : 0))]
    }, pool)
  }
  if (plot.isPrinted) printOnCloth(plot)
  // Cuerdas que atan los troncos
  for (const x of [deck.left + 3 * zoom, deck.right - 5 * zoom]) {
    fill(front, { left: x, right: x + 2 * zoom, top: deck.top, bottom }, (px, y) => CLOTH[(px + y) % 2 ? 0 : 1])
  }
  fill(front, grow(pool, zoom), (x, y) => CLOTH[noise(x >> 1, y >> 1, 414) > 0.7 ? 1 : 2], pool)
  // Cabo del ancla
  front.line(deck.left + 2 * zoom, bottom - 3 * zoom, deck.left - 9 * zoom, bottom + 5 * zoom, (t) => CLOTH[t > 0.5 ? 0 : 1])
}

/** Piedras planas apiladas en la orilla */
function stones({ pebble }: Brush, x: number, y: number, zoom: number) {
  for (const [ox, oy, rx, ry] of [[0, 0, 7, 5.4], [-0.5, -2.5, 5, 3.8], [0, -5, 3.2, 2.5], [-0.5, -7, 1.7, 1.4]]) {
    pebble(x + ox * zoom, y + oy * zoom, rx * zoom, ry * zoom)
  }
}

export function paintPlot({ theme, keepsake }: GroveKind, plot: Plot) {
  const [floor, front] = [plot.floor, plot.front].map((pixels) => createBrush(pixels, plot.cols, plot.rows))
  if (theme === 'blanket') paintBlanket(floor, front, plot, keepsake)
  if (theme === 'raft') paintRaft(front, plot)
  if (theme === 'slab') paintSlab(floor, front, plot)
  if (keepsake === 'stones') {
    stones(front, plot.pool.right + 7 * plot.zoom, plot.pool.top + 4 * plot.zoom, plot.zoom)
    stones(front, plot.pool.left - 8 * plot.zoom, plot.pool.bottom - 3 * plot.zoom, plot.zoom)
  }
}
