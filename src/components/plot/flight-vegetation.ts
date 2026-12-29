import type { Prop } from '@/lib/project-plot'
import { CHUNK, GROUND, pick, rock, shadow, terrainHeight, type Props, type Random } from './flight-mesh-kit'
import { entranceX, HOME_Y, STEP } from './flight-path'
import { CANOPIES, FLORA, FOREST } from './flight-woods'

const turn = Math.PI * 2
const grass = [0x447149, 0x68884a, 0x346549, 0x87a65b]
const petals = [0xfff9df, 0xffc54f, 0xffd461, 0x4bddf1]
const pine = [0x163d3f, 0x205249, 0x2d6851, 0x44875e, 0x5c9968]
const olive = [0x203c39, 0x36554d, 0x52766a, 0x739980, 0xa3bc97]
const citrus = [0x164537, 0x20593e, 0x357743, 0x589345, 0x82ab47]
const bush = [0x1d483c, 0x336344, 0x588542, 0x82a34e, 0xa4ba5d]

/** Ramas escalonadas que se abren hacia abajo. Desde arriba se ven las puntas de cada piso. */
function conifer(props: Props, random: Random, x: number, y: number, z: number, width: number, angle: number, close: boolean) {
  for (let tier = 0; tier < 3; tier++) {
    const w = width * (1 - 0.26 * tier)
    const base = z + width * (tier - 1) * 0.16
    props.place('needles', pine[tier], x, base, y, w * 0.59, width * 0.42, w * 0.59, angle + tier)
    if (!close && tier > 0) continue
    const count = close ? 16 - 4 * tier : 9
    for (let i = 0; i < count; i++) {
      const a = angle + tier * 0.75 + (i + random() * 0.36) * turn / count
      const dx = Math.cos(a)
      const dy = Math.sin(a)
      const length = w * (0.38 + random() * 0.16)
      const bright = dx + dy < 0 ? 1 : 0
      const color = pine[tier + bright + (random() > 0.55 ? 1 : 0)]
      const thick = w * (close ? 0.16 : 0.24)
      props.place('needles', color, x + dx * w * 0.29, base, y + dy * w * 0.29, thick, length, thick * 1.24, -a, -1.96)
    }
  }
}

/** El olivo deja entrever las ramas. Las naranjas y las bayas sobresalen de la copa. */
function crown(props: Props, random: Random, x: number, y: number, z: number, width: number, angle: number, palette: number[], close: boolean) {
  const shrub = palette === bush
  const silver = palette === olive
  const outer = close ? 7 : 5
  const count = outer + (shrub ? 1 : 3)
  props.place('leaves', palette[0], x, z - width * 0.06, y, width * 0.84, width * 0.45, width * 0.81, angle)
  for (let i = 0; i < count; i++) {
    const rim = i < outer
    const a = angle + (rim ? i * turn / outer : i * 2.4) + random() * 0.2
    const dx = Math.cos(a)
    const dy = Math.sin(a)
    const r = width * (rim ? 0.28 + random() * 0.05 : shrub ? 0 : 0.12)
    const px = x + dx * r
    const py = y + dy * r
    const pz = z + width * ((rim ? -0.07 : 0.09) + random() * 0.06)
    const size = width * ((close ? 0.33 : 0.41) + random() * 0.09)
    const shade = (dx + dy < 0 ? 1 : 0) + (rim ? 1 : 2)
    props.place('leaves', palette[shade], px, pz, py, size, size * 0.77, size, -a)
    if (close) {
      for (let j = -1; j <= 1; j++) {
        const b = a + j * 1.92
        props.place('leaves', palette[shade + (j === 1 ? 0 : 1)],
          px + Math.cos(b) * size * 0.25, pz + size * 0.29, py + Math.sin(b) * size * 0.25,
          size * 0.56, size * (silver ? 0.22 : 0.36), size * 0.31, -b, 0.32)
        if (silver) {
          // Ramillas de hojas estrechas, con dos tonos de plata en las puntas al sol.
          for (const side of [-1, 1]) {
            const tip = b + side * 0.44
            const tint = side < 0 ? palette[shade + 1] : shade > 1 ? 0xc3d3b0 : 0x85a88e
            props.place('needles', tint,
              px + Math.cos(tip) * size * 0.32, pz + size * 0.4, py + Math.sin(tip) * size * 0.32,
              size * 0.11, size * 0.44, size * 0.17, -tip, -1.19)
          }
        }
      }
    }
    if (silver && !close || shrub && (i % 2 === 0 || !rim)) continue
    const fruit = width * (silver ? 0.041 : 0.083)
    const color = silver ? 0x413753 : shrub ? 0xc8444d : i % 2 ? 0xee8023 : 0xff9f29
    props.place('rock', color, px + dx * size * 0.06, pz + size * 0.42, py + dy * size * 0.06, fruit, fruit, fruit, a)
    if (close) {
      props.place('box', silver ? 0x847891 : shrub ? 0xff9990 : 0xffdb65,
        px + dx * size * 0.06 - fruit * 0.21, pz + size * 0.42 + fruit * 0.43, py + dy * size * 0.06 - fruit * 0.13,
        fruit * 0.32, fruit * 0.15, fruit * 0.23)
    }
  }
}

function tree(props: Props, random: Random, src: string, x: number, y: number, width: number, height: number, close: boolean) {
  const ground = terrainHeight(x, y)
  props.sway(x, y, ground, 0.12, () => {
    const angle = random() * turn
    const evergreen = src.includes('pine')
    shadow(props, x, y, width * 1.7, width * 1.54)
    props.place('trunk', 0x6a4834, x, ground + height * 0.46, y, width * 0.13, height * 1.08, width * 0.13, angle)
    if (evergreen) {
      conifer(props, random, x, y, ground + height, width, angle, close)
      return
    }
    if (close) {
      for (let i = 0; i < 3; i++) {
        const a = angle + i * turn / 3
        const span = width * 0.27
        const rise = height * 0.46
        props.place('trunk', 0x856041, x + Math.cos(a) * span / 2, ground + height * 0.68, y + Math.sin(a) * span / 2,
          width * 0.074, Math.hypot(span, rise), width * 0.074, -a, -Math.atan2(span, rise))
      }
    }
    crown(props, random, x, y, ground + height, width, angle, src.includes('olive') ? olive : citrus, close)
  })
}

export function tuft(props: Props, random: Random, x: number, y: number, size: number, flower?: number) {
  const z = terrainHeight(x, y)
  props.sway(x, y, z, 0.67, () => {
    const phase = random() * turn
    const count = flower === undefined ? 4 : 7
    if (flower !== undefined) shadow(props, x, y, size * 1.2, size)
    for (let i = 0; i < count; i++) {
      const a = phase + i * turn / count
      const h = size * (0.35 + random() * 0.29)
      props.place('box', pick(grass, random), x + Math.cos(a) * size * 0.2, z + h * 0.28, y + Math.sin(a) * size * 0.2,
        size * 0.12, h, size * 0.16, -a, -0.82)
    }
    if (flower === undefined) return
    for (let i = 0; i < 3; i++) {
      const a = phase + i * turn / 3
      const px = x + Math.cos(a) * size * 0.26
      const py = y + Math.sin(a) * size * 0.26
      const h = size * (0.42 + random() * 0.24)
      const w = size * (i === 0 ? 0.3 : 0.25)
      const color = i === 1 && (flower === petals[2] || flower === petals[3]) ? petals[0] : flower
      props.place('box', 0x618346, px, z + h / 2, py, size * 0.06, h, size * 0.06)
      props.place('box', color, px, z + h, py, w, w * 0.32, w * 0.44, a)
      props.place('box', color, px, z + h + w * 0.02, py, w * 0.44, w * 0.32, w, a)
      props.place('box', color === petals[0] ? 0xffbd3a : 0xac672a, px, z + h + w * 0.2, py, w * 0.32, w * 0.2, w * 0.32, a)
    }
  })
}

export function reeds(props: Props, random: Random, x: number, y: number, size: number) {
  const phase = random() * turn
  const z = terrainHeight(x, y)
  props.sway(x, y, z, 0.48, () => {
    for (let i = 0; i < 10; i++) {
      const a = phase + i * turn / 10
      const h = size * (0.42 + random() * 0.33)
      const lean = 0.29 + random() * 0.86
      const dx = Math.cos(a) * Math.sin(lean) * h
      const dy = Math.sin(a) * Math.sin(lean) * h
      const rise = Math.cos(lean) * h
      if (i % 5 === 0) {
        props.place('box', 0x74924c, x + dx / 2, z + rise / 2, y + dy / 2, size * 0.044, h, size * 0.044, -a, -lean)
        props.place('trunk', 0xb66936, x + dx, z + rise, y + dy, size * 0.11, size * 0.28, size * 0.11, -a, -lean)
      } else {
        props.place('needles', pick(grass, random), x + dx / 2, z + rise / 2, y + dy / 2, size * 0.12, h, size * 0.18, -a, -lean)
      }
    }
  })
}

export function lilyPad(props: Props, x: number, y: number, size: number, degrees = 0) {
  const phase = degrees * Math.PI / 180
  const z = GROUND + 0.85
  // La abertura de la hoja sigue el giro de cada nenúfar del dibujo.
  for (let i = 1; i < 8; i++) {
    const a = phase + i * turn / 8
    props.place('leaves', i % 2 ? 0x62944e : 0x709f52, x + Math.cos(a) * size * 0.21, z, y + Math.sin(a) * size * 0.21,
      size * 0.58, size * 0.055, size * 0.37, -a)
  }
  const px = x - Math.cos(phase) * size * 0.13
  const py = y - Math.sin(phase) * size * 0.13
  for (let i = 0; i < 5; i++) {
    const a = phase + i * turn / 5
    props.place('leaves', i % 2 ? 0xffd3bf : 0xffefcf, px + Math.cos(a) * size * 0.09, z + size * 0.08, py + Math.sin(a) * size * 0.09,
      size * 0.16, size * 0.1, size * 0.115, -a, 0.58)
  }
  props.place('rock', 0xffbd56, px, z + size * 0.115, py, size * 0.1, size * 0.1, size * 0.1)
}

export function addNeighbour(props: Props, random: Random, prop: Prop, x: number, y: number) {
  const { src, width } = prop
  if (src.includes('/tree-')) {
    tree(props, random, src, x, y, width * 0.72, width * (src.includes('pine') ? 0.57 : 0.39), true)
  } else if (src.includes('rock')) {
    rock(props, random, x, y, width * 0.57, width * 0.48, width * 0.24)
  } else if (src.includes('bush')) {
    shadow(props, x, y, width * 1.19, width)
    const z = terrainHeight(x, y)
    props.sway(x, y, z, 0.23, () => {
      crown(props, random, x, y, z + width * 0.18, width * 0.78, random() * turn, bush, true)
    })
  } else if (src.includes('lilypad')) {
    lilyPad(props, x, y, width * 0.71, prop.turn)
  } else if (src.includes('reeds')) {
    reeds(props, random, x, y, width * 0.71)
  } else {
    tuft(props, random, x, y, width * 0.77, petals[prop.cell?.index ?? 0])
  }
}

/** Conserva los anclajes del valle pintado. Solo las copas próximas llevan ramitas y brillos. */
export function addForest(props: Props, center: number, random: Random, narrow: boolean, isDry?: (x: number, y: number) => boolean) {
  const worldY = (y: number) => center + (y < -CHUNK / 2 ? y + CHUNK : y)
  for (const prop of CANOPIES) {
    const y = worldY(prop.y)
    const home = Math.abs(y - HOME_Y) < 150
    const x = home ? Math.sign(prop.x) * Math.max(222, Math.abs(prop.x)) : prop.x
    if (isDry && !isDry(x, y)) continue
    const width = prop.width * 0.74
    tree(props, random, prop.src, x, y, width, Math.max(width * 0.46, prop.z * 0.73), !narrow || Math.abs(x) < 180)
  }
  for (const prop of FOREST) {
    if (narrow && Math.abs(prop.x) > 498) continue
    const y = worldY(prop.y)
    if (isDry && !isDry(prop.x, y)) continue
    tree(props, random, prop.src, prop.x, y, prop.width * 0.9, prop.width * 0.53, false)
  }
  // Los claros de portada y paradas quedan libres de vegetación espontánea.
  const clear = (x: number, y: number) => {
    if (isDry && !isDry(x, y)) return false
    if (Math.abs(y - HOME_Y) < 104 && Math.abs(x) < 145) return false
    const slot = Math.round(y / STEP)
    return slot < 1 || Math.abs(y - slot * STEP) > 92 || Math.abs(x - (slot % 2 ? 92 : -92)) > 108
  }
  for (const prop of FLORA) {
    const y = worldY(prop.y)
    if (clear(prop.x, y)) addNeighbour(props, random, prop, prop.x, y)
  }
  for (let i = 0; i < (narrow ? 38 : 65); i++) {
    const y = center + (random() - 0.5) * CHUNK
    const x = entranceX(y) + (i % 2 ? 1 : -1) * (37 + random() ** 2 * 245)
    if (!clear(x, y)) continue
    if (i % 11 === 0) rock(props, random, x, y, 13 + random() * 19, 16, 11)
    else tuft(props, random, x, y, 8 + random() * 13, i % 5 === 0 ? pick(petals, random) : undefined)
  }
}
