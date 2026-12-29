import * as THREE from 'three'
import { COVER, type GroveTheme } from '@/lib/project-plot'
import { BLADE_LIGHT, BLADE_TIP, GRASS, pack, smoothNoise } from '@/components/ui/terrain-brush'
import { CHUNK, GROUND, pick, rng, rock, shadow, terrainHeight, type Props, type Random } from './flight-mesh-kit'
import { entranceX, HOME_Y, ramp, type Shot } from './flight-path'
import { lilyPad, reeds, tuft } from './flight-vegetation'

const cover = { x: 0, y: HOME_Y, ...COVER }
const spring = HOME_Y - COVER.height / 2 - 60
const waterLevel = GROUND + 0.6

// Ruido periódico. Al cruzar la junta entre tramos se conserva hasta el dibujo de cada brizna.
function field(size: number, step: number, random: Random) {
  const count = size / step
  const grid = Float32Array.from({ length: count * count }, random)
  const sample = (x: number, y: number) => grid[(y % count) * count + x % count]
  return (x: number, y: number) => {
    const i = Math.floor(x / step)
    const j = Math.floor(y / step)
    const u = ramp(x % step, 0, step)
    const v = ramp(y % step, 0, step)
    const top = sample(i, j) * (1 - u) + sample(i + 1, j) * u
    const bottom = sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u
    return top * (1 - v) + bottom * v
  }
}

function texture(kind: 'grass' | 'water' | 'grain') {
  const size = kind === 'grass' ? 256 : 128
  const pixels = new Uint32Array(size * size)
  const random = rng(1037)
  const patch = field(size, kind === 'grass' ? 32 : 16, random)
  const detail = field(size, 4, random)
  const tones = GRASS.map(pack)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const light = patch(x, y) * 0.78 + detail(x, y) * 0.22
      if (kind === 'grass') {
        const green = Math.round(0.9 + light * 3.8 + (random() - 0.5) * 1.15)
        pixels[i] = tones[Math.min(green, tones.length - 1)]
      } else {
        // El reflejo se rompe en pequeños arcos sobre el agua y en motas sobre la piedra.
        const level = kind === 'water'
          ? Math.abs(light - 0.5) < 0.018 && random() < 0.84 ? 255 : 178 + Math.floor(light * 5) * 11
          : 189 + Math.floor(light * 4) * 10 + Math.floor(random() * 4) * 10
        pixels[i] = pack([level, level, level])
      }
    }
  }
  if (kind === 'grass') {
    // Pinceladas agrupadas en pequeñas matas, también en las zonas sin vegetación modelada.
    for (let i = 0; i < 820; i++) {
      const x = Math.floor(random() * size)
      const y = Math.floor(random() * size)
      for (let dx = -1; dx <= 1; dx++) {
        const col = (x + dx + size) % size
        pixels[y * size + col] = tones[1]
        pixels[((y + size - 1) % size) * size + col] = tones[4]
        if (random() > 0.45) {
          pixels[((y + size - 2) % size) * size + (col + dx + size) % size] = pack(random() > 0.85 ? BLADE_TIP : BLADE_LIGHT)
        }
      }
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.NearestFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// Una sola malla por material y tramo, incluso para todas las pasaderas.
class Surface {
  private positions: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private color = new THREE.Color()
  readonly indices: number[] = []

  vertex(x: number, z: number, y: number, color: number, light = 1) {
    this.positions.push(x, z, y)
    this.color.setHex(color).multiplyScalar(light).toArray(this.colors, this.colors.length)
    this.uv.push(x, y)
    return this.positions.length / 3 - 1
  }

  join(start: number, end: number) {
    const stride = end - start + 1
    if (start === 0) return
    for (let i = start; i < end; i++) {
      this.indices.push(i - stride, i, i + 1, i + 1, i - stride + 1, i - stride)
    }
  }

  add(group: THREE.Group, material: THREE.MeshLambertMaterial) {
    if (!this.indices.length) return
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    group.add(new THREE.Mesh(geometry, material))
  }
}

function grass(center: number, shots: readonly Shot[], narrow: boolean) {
  const surface = new Surface()
  const places = [cover, ...shots].filter(({ y }) => Math.abs(y - center) < CHUNK / 2 + 200)
  const spacing = narrow ? 32 : 20
  const span = 320 / spacing
  const extent = span + 16
  for (let y = center - CHUNK / 2; y <= center + CHUNK / 2; y += spacing) {
    const path = entranceX(y)
    let end = 0
    for (let i = -extent; i <= extent; i++) {
      const x = Math.abs(i) <= span ? i * spacing : Math.sign(i) * (320 + 80 * (Math.abs(i) - span))
      const distance = Math.abs(x - path)
      let light = 0.14 + 0.28 * (1 - ramp(distance, 60, 480)) + 0.27 * (1 - ramp(distance, 16, 94))
      for (const place of places) {
        const dx = Math.max(0, Math.abs(x - place.x) - place.width / 2)
        const dy = Math.max(0, Math.abs(y - place.y) - place.height / 2)
        light = Math.max(light, 1.26 * (1 - ramp(Math.hypot(dx, dy), 34, 106)))
      }
      end = surface.vertex(x, terrainHeight(x, y), y, 0xedffff, light * (0.8 + smoothNoise(x, y, 52) * 0.4))
    }
    surface.join(end - extent * 2, end)
  }
  return surface
}

// Una laja irregular con pie oscuro, bisel roto y cara de desgaste casi plana.
function steppingStone(surface: Surface, props: Props, random: Random, y: number) {
  const x = entranceX(y) + Math.sin(y * Math.PI / 32) * 5 + random() * 5 - 2.5
  const rx = 13 + random() * 4
  const ry = 9.5 + random() * 3
  const top = GROUND + 3.7 + random() * 1.2
  const tone = pick([0xb4a69a, 0xb7ac9f, 0xa59c96, 0xa59991], random)
  shadow(props, x, y, rx * 3.1, ry * 3.2)
  const center = surface.vertex(x - 2, top + 0.4, y - 1, tone)
  const angle = random() * Math.PI
  const sides = 10
  for (let i = 0; i < sides; i++) {
    const a = angle + (i + random() * 0.24) * Math.PI * 2 / sides
    const dx = Math.cos(a) * rx * (0.9 + random() * 0.2)
    const dy = Math.sin(a) * ry * (0.9 + random() * 0.2)
    const cut = 0.72 + random() * 0.17
    const foot = surface.vertex(x + dx, GROUND - 0.4, y + dy, 0x403634)
    surface.vertex(x + dx, top - 2.4 + random(), y + dy, 0x776a65)
    surface.vertex(x + dx * cut, top - random() * 0.45, y + dy * cut, tone, 0.79 + random() * 0.24)
    const next = i === sides - 1 ? center + 1 : foot + 3
    for (let j = 0; j < 2; j++) {
      surface.indices.push(foot + j, foot + j + 1, next + j, next + j, foot + j + 1, next + j + 1)
    }
    surface.indices.push(foot + 2, center, next + 2)
  }
  const side = random() > 0.5 ? 1 : -1
  if (random() < 0.62) {
    const dy = (random() - 0.5) * ry
    props.place('rock', 0x69813f, x + side * rx * 0.77, top - 0.8, y + dy, 5, 2.2, 6, random())
    tuft(props, random, x + side * rx, y + dy, 10 + random() * 4)
  }
  if (random() < 0.72) {
    const size = 5 + random() * 7
    rock(props, random, x - side * (rx + size * 0.76), y + (random() - 0.5) * 18, size, size * 0.81, size * 0.47)
  }
}

// Los límites son las líneas de espuma. El cauce se abre alrededor de cada balsa.
export function riverBounds(y: number, shots: readonly Shot[]): [number, number] {
  const path = entranceX(y)
  if (y <= spring) return [path, path]
  const left = path - 30 + (smoothNoise(y, 3, 25) - 0.5) * 10
  const right = path + 30 + (smoothNoise(y, 8, 17) - 0.5) * 9
  const place = y < 0 ? cover : shots.find((shot) => Math.abs(y - shot.y) < shot.height / 2 + 68)
  if (!place) return [left, right]
  const dy = Math.abs(y - place.y) - place.height / 2
  const weight = 1 - ramp(dy, 14, 68)
  const reach = place.width / 2 + 37 + (smoothNoise(y, 1, 21) - 0.5) * 8
  const opening = Math.sqrt(ramp(y, spring, spring + 42))
  return [
    (left + Math.min(0, place.x - reach - left) * weight) * opening,
    (right + Math.max(0, place.x + reach - right) * weight) * opening,
  ]
}

// Desde la cresta de la orilla hasta el fondo. Los dos lados comparten el perfil.
const shore = [
  [15, -0.5, 0x386444], [10, 2.6, 0x608242], [8, 2.4, 0x896848],
  [5, 1.7, 0xe7bd85], [0, 0.65, 0xfff0c2], [-1.3, 0.6, 0xceffff],
  [-3, 0.6, 0x6ce1dc], [-9, 0.6, 0x319fae], [-19, 0.6, 0x1c7193],
]

function river(surface: Surface, props: Props, center: number, shots: readonly Shot[], random: Random, narrow: boolean) {
  const first = Math.max(center - CHUNK / 2, spring)
  const last = center + CHUNK / 2
  const step = narrow ? 8 : 5
  for (let y = first; y <= last; y += step) {
    const [left, right] = riverBounds(y, shots)
    const [nextLeft, nextRight] = riverBounds(y + step, shots)
    // Al abrirse la poza, ensancha la franja de arena para conservar su espesor en la curva.
    const scale = (dx: number) => Math.min(2.8, (right - left) / 46, Math.hypot(1, dx / step))
    const west = scale(nextLeft - left)
    const east = scale(nextRight - right)
    for (const [offset, height, tone] of shore) {
      surface.vertex(left - offset * west, GROUND + height, y, tone)
    }
    const mid = surface.vertex((left + right) / 2, waterLevel, y, 0x195d82)
    for (let i = shore.length - 1; i >= 0; i--) {
      const [offset, height, tone] = shore[i]
      surface.vertex(right + offset * east, GROUND + height, y, tone)
    }
    surface.join(mid - shore.length, mid + shore.length)
  }
  for (let y = first + 12; y < last; y += narrow ? 19 : 14) {
    const [left, right] = riverBounds(y, shots)
    const side = random() < 0.5 ? -1 : 1
    const edge = side === 1 ? right : left
    if (random() < 0.36) rock(props, random, edge + side * 6, y, 9 + random() * 8, 10, 8)
    else if (random() < 0.35) reeds(props, random, edge + side * 3, y, 16 + random() * 11)
    else if (random() < 0.36) lilyPad(props, edge - side * 9, y, 8 + random() * 6, random() * 360)
    const x = left + 10 + random() * (right - left - 20)
    const yaw = (random() - 0.5) * 0.34
    props.place('box', 0x62bfc6, x, waterLevel + 0.25, y, 4 + random() * 10, 0.12, 0.8, yaw)
    if (random() < 0.45) props.place('box', 0x98dad0, x + 3, waterLevel + 0.25, y + 2, 4, 0.12, 0.7, yaw)
  }
}

function dirt(surface: Surface, props: Props, center: number, random: Random) {
  const first = Math.max(center - CHUNK / 2, HOME_Y + COVER.height / 2)
  const last = center + CHUNK / 2
  for (let y = first; y <= last; y += 5) {
    const x = entranceX(y) + Math.sin(y / 39) * 3
    const left = x - 18 - smoothNoise(y, 10, 12) * 6
    const right = x + 18 + smoothNoise(y, 7, 15) * 6
    const start = surface.vertex(left - 4, GROUND - 0.25, y, 0x51713a)
    surface.vertex(left, GROUND + 0.55, y, 0x665234)
    surface.vertex(left + 3, GROUND + 0.25, y, 0x95764e)
    surface.vertex(x, GROUND + 0.25, y, 0xb19366)
    surface.vertex(right - 3, GROUND + 0.25, y, 0x987852)
    surface.vertex(right, GROUND + 0.55, y, 0x665234)
    const end = surface.vertex(right + 4, GROUND - 0.25, y, 0x51713a)
    surface.join(start, end)
    if (y < last && random() < 0.24) {
      const size = 3 + random() * 8
      rock(props, random, random() < 0.5 ? left : right, y, size, size * 0.8, size * 0.52)
    }
  }
}

export function createTerrain(theme: GroveTheme, narrow: boolean, shots: readonly Shot[] = []) {
  const turf = texture('grass')
  const grain = texture(theme === 'raft' ? 'water' : 'grain')
  turf.repeat.setScalar(1 / 256)
  grain.repeat.setScalar(1 / 128)
  const ground = new THREE.MeshLambertMaterial({ map: turf, vertexColors: true })
  const path = new THREE.MeshLambertMaterial({ map: grain, vertexColors: true, flatShading: true })
  return {
    build(group: THREE.Group, props: Props, center: number, random: Random) {
      grass(center, shots, narrow).add(group, ground)
      const surface = new Surface()
      if (theme === 'raft') river(surface, props, center, shots, random, narrow)
      else if (theme === 'blanket') dirt(surface, props, center, random)
      else {
        for (let y = center - CHUNK / 2 + 16; y < center + CHUNK / 2; y += 32) {
          if (y >= HOME_Y + 105) steppingStone(surface, props, random, y)
        }
      }
      surface.add(group, path)
    },
    dispose() {
      ground.dispose()
      path.dispose()
      turf.dispose()
      grain.dispose()
    },
  }
}
