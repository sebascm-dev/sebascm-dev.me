import * as THREE from 'three'
import { createBrush, noiseField, pack, type Color } from '@/components/ui/terrain-brush'
import type { GroveTheme } from '@/lib/project-plot'
import { GROUND, pick, rng, shadow, type Props, type Random } from './flight-mesh-kit'

// Coordenadas locales en píxeles de la ilustración, con la altura al final.
type Point = [x: number, y: number, height: number]

function rectangle(x: number, y: number, w: number, h: number, level: number): Point[] {
  return [[x - w, y - h, level], [x + w, y - h, level], [x + w, y + h, level], [x - w, y + h, level]]
}

/** Une los perfiles en una sola malla por parada, incluidos los cantos y las costuras. */
class Surface {
  private positions: number[] = []
  private uv: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private color = new THREE.Color()

  constructor(private u = 0, private v = 0) {}

  private row(points: Point[], tint: number, textured: boolean) {
    const start = this.positions.length / 3
    const { r, g, b } = this.color.setHex(tint)
    for (const [x, y, height] of points) {
      this.positions.push(x, height, y)
      this.colors.push(r, g, b)
      if (textured) this.uv.push(0.5 + x * this.u, 0.5 + y * this.v)
      else this.uv.push(0, 0)
    }
    return start
  }

  // Contornos en sentido horario vistos desde arriba.
  face(points: Point[], tint: number, textured = false) {
    const start = this.row(points, tint, textured)
    for (let i = 2; i < points.length; i++) this.indices.push(start, start + i, start + i - 1)
  }

  band(inner: Point[], outer: Point[], tint: number, textured = false) {
    const a = this.row(inner, tint, textured)
    const b = this.row(outer, tint, textured)
    for (let i = 0; i < inner.length; i++) {
      const j = (i + 1) % inner.length
      this.indices.push(a + i, a + j, b + i, b + i, a + j, b + j)
    }
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    if (this.u) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    return new THREE.Mesh(geometry, material)
  }
}

/** El grano tiene el mismo tamaño que el píxel del Hero. La primera muestra queda blanca para las piezas sin trama. */
function supportMap(theme: GroveTheme) {
  const width = theme === 'slab' ? 256 : 96
  const height = theme === 'slab' ? 192 : 48
  const pixels = new Uint32Array(width * height)
  const random = rng(548)
  if (theme === 'slab') {
    const [broad, medium, fine] = [31, 12, 3].map((scale, i) => noiseField(width, height, scale, i + 48))
    const stone = [pack([113, 112, 117]), pack([131, 129, 134]), pack([147, 145, 148])]
    const moss = [pack([43, 83, 71]), pack([58, 107, 81]), pack([75, 132, 82]), pack([105, 155, 89])]
    for (let i = 0; i < pixels.length; i++) {
      const x = i % width - width / 2
      const y = Math.floor(i / width) - height / 2
      const tone = broad[i] * 0.6 + medium[i] * 0.4 + (fine[i] - 0.5) * 0.35 + ((x + y) % 2 ? 0.03 : -0.03)
      const pad = Math.max(32 - Math.hypot(x + 109, y + 71), 32 - Math.hypot(x - 114, y - 64),
        19 - Math.hypot(x + 50, y + 83), 24 - Math.hypot(x - 58, y - 86), 18 - Math.hypot(x + 119, y - 32))
      const depth = pad + (medium[i] - 0.5) * 26 + (fine[i] - 0.5) * 9 + random() * 3
      const lit = depth / 25 + fine[i] * 1.4
      pixels[i] = depth > 0 ? moss[lit > 1.86 ? 3 : lit > 1.25 ? 2 : lit > 0.75 ? 1 : 0] : stone[tone > 0.6 ? 2 : tone > 0.4 ? 1 : 0]
    }
    const brush = createBrush(pixels, width, height)
    for (const [x, y, dx, dy] of [[148, 10, 4, 6], [250, 98, -7, 3], [112, 183, -4, -7], [5, 65, 7, -3]]) {
      for (let i = 0; i < 3; i++) {
        const u = x + dx * i
        const v = y + dy * i + (i % 2) * 4
        brush.line(u, v, u + dx, v + dy + (i % 2 ? -4 : 4), () => [77 + i * 10, 72 + i * 10, 78 + i * 10])
      }
    }
  } else if (theme === 'blanket') {
    const gingham: Color[] = [[208, 197, 179], [168, 102, 94], [132, 58, 59]]
    for (let i = 0; i < pixels.length; i++) {
      const x = i % width
      const y = Math.floor(i / width)
      const [r, g, b] = gingham[Math.floor(x / 6) % 2 + Math.floor(y / 6) % 2]
      const thread = (x + y) % 2 ? 8 : 0
      pixels[i] = pack([r - thread, g - thread, b - thread])
    }
  } else {
    for (let i = 0; i < pixels.length;) {
      const grain = pick([193, 214, 218, 228, 230, 237, 255], random)
      const end = Math.min(pixels.length, i + 2 + Math.floor(random() * 9))
      pixels.fill(pack([grain, grain, grain]), i, end)
      i = end
    }
  }
  pixels[0] = 0xffffffff
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.NearestFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.needsUpdate = true
  return map
}

type Frame = { props: Props; random: Random; x: number; y: number; a: number; b: number; major: boolean }

function slab({ props, random, x, y, a, b, major }: Frame) {
  const size = major ? 1 : 0.65
  const w = a + 22 * size
  const h = b + 16 * size
  const cut = 19 * size
  const surface = new Surface(0.46 / w, 0.43 / h)
  const corners = [[-w + cut, -h], [w - cut, -h], [w, -h + cut], [w, h - cut],
    [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut]]
  const rim: Point[] = []
  corners.forEach(([u, v], i) => {
    const [nextX, nextY] = corners[(i + 1) % corners.length]
    const count = Math.ceil(Math.hypot(nextX - u, nextY - v) / 11)
    for (let j = 0; j < count; j++) {
      rim.push([u + (nextX - u) * j / count + (random() - 0.5) * 5,
        v + (nextY - v) * j / count + (random() - 0.5) * 5, 9])
    }
  })
  // El perfil se estrecha entre las dos capas de roca. Las muescas interrumpen el bisel superior.
  const profile = (out: number, height: number) => rim.map<Point>(([u, v]) =>
    [u * (1 + out / w), v * (1 + out / h), height - random() * 1.5])
  const bevel = profile(2.5, 7.5)
  const lip = profile(3, 0.5)
  const split = profile(1.5, -1.5)
  for (let i = 0; i < rim.length; i++) {
    if (random() < 0.25) bevel[i][2] -= 2
    surface.face([[0, 0, 9], rim[i], rim[(i + 1) % rim.length]], 0xffffff, true)
  }
  surface.band(rim, bevel, 0xe7dcd9, true)
  surface.band(bevel, lip, 0xb9a7a5, true)
  surface.band(lip, split, 0x564647)
  surface.band(split, profile(4, GROUND - 2), 0xb7a6a4, true)

  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const r = (4 + random() * 10) * size
      const dx = a + (i % 2 ? 11 : 6 - random() * 20) * size
      const dy = b + (i % 2 ? 3 - random() * 20 : 10) * size
      props.place('rock', pick([0x395e42, 0x4a7648, 0x659449], random), x + side * dx, 9, y + side * dy, r, r * 0.32, r * 0.76, random() * 3)
    }
    if (major) {
      for (let i = 0; i < 4; i++) {
        const r = 19 - 4 * i
        props.place('rock', i % 2 ? 0x978c83 : 0x786960, x + side * (a + 11 - i % 2), 11 + 4 * i, y - side * (b - 8) - i * 2, r, 5.5, r * 0.78, i * 0.8)
      }
    }
    for (let i = 0; i < 2; i++) {
      const dx = x + side * (a + (19 + i * 11) * size)
      const dy = y - side * (b + (16 - i * 7) * size)
      const r = (10 - i * 3) * size
      shadow(props, dx, dy, 2 * r, 1.8 * r)
      props.place('trunk', 0xe7d4b8, dx, GROUND + r * 0.34, dy, r * 0.35, r * 0.74, r * 0.35)
      props.place('rock', 0xc15740, dx, GROUND + r * 0.79, dy, r, r * 0.64, r, 0.4)
      props.place('rock', 0xf6e1bf, dx - r * 0.2, GROUND + r * 1.03, dy - r * 0.13, r * 0.27, r * 0.12, r * 0.24)
    }
  }
  return surface
}

function blanket({ props, random, x, y, a, b, major }: Frame) {
  const size = major ? 1 : 0.6
  const w = a + 16 * size
  const h = b + 14 * size
  const surface = new Surface(1 / (96 * size), 1 / (48 * size))
  const hem: Point[] = []
  const edge: Point[] = []
  // La fotografía queda plana. Solo los márgenes de la tela caen hacia la hierba.
  for (const side of [-1, 1]) {
    const count = Math.ceil(w / 6)
    for (let i = 0; i < count; i++) {
      const t = 1 - 2 * i / count
      hem.push([side * a * t, side * b, 2])
      edge.push([side * w * t, side * (h + random() * 2), -4 + random() * 4])
    }
    const fringe = Math.round(h * 0.8)
    for (let i = 0; i < fringe; i++) {
      const t = 1 - 2 * i / fringe
      const u = -side * (w + Math.sin(i / 3) * 1.1)
      const v = side * h * t
      const z = -3 + Math.cos(i / 2) * 1.3
      hem.push([-side * a, side * b * t, 2])
      edge.push([u, v, z])
      const end = u - side * (3 + random() * 2) * size
      surface.face([[u + side, v, z + 0.7], [end, v, z - 1.6],
        [end, v - side, z - 1.6], [u + side, v - side, z + 0.7]], i % 2 ? 0xf2dab1 : 0xd9bf9f)
    }
    props.place('rock', 0x857a70, x - w + 5 * size, 1, y + side * (h - 4 * size), 15 * size, 7 * size, 13 * size, -0.5)
  }
  surface.face(rectangle(0, 0, a, b, 2), 0xffffff, true)
  surface.band(hem, edge, 0xffffff, true)
  surface.band(edge, edge.map(([u, v, z]) => [u, v, z - 2]), 0x965042)
  for (let i = 0; i < hem.length; i++) {
    const [u, v] = hem[i]
    const [du, dv] = hem[(i + 1) % hem.length]
    if (du === u && i % 2) continue
    const stitchX = 0.85 * u + 0.15 * edge[i][0]
    const stitchY = 0.85 * v + 0.15 * edge[i][1]
    surface.face(rectangle(stitchX, stitchY, du === u ? 0.5 : 2.6, dv === v ? 0.5 : 1.15, 2.1), 0xf3dbb3)
  }

  // Cesta, borde trenzado y asa arqueada.
  const cx = w - 1
  const cy = -h + 4
  const basket = (radius: number, z: number) => Array.from({ length: 16 }, (_, i): Point => {
    const angle = i * Math.PI / 8
    return [cx + Math.cos(angle) * radius * size, cy + Math.sin(angle) * radius * 0.76 * size, z * size]
  })
  surface.band(basket(18, 9), basket(14, -3), 0x835535)
  surface.band(basket(16, 11), basket(18, 9), 0x996c49)
  surface.band(basket(13, 11), basket(16, 11), 0xb0825b)
  surface.band(basket(13, 9), basket(13, 11), 0x734728)
  surface.face(basket(13, 9), 0xe7dacc, true)
  for (let i = -4; i <= 4; i++) {
    const angle = Math.PI * i / 9
    props.place('box', i % 2 ? 0x89562f : 0xb8824a, x + cx, (10 + 9 * Math.cos(angle)) * size,
      y + cy + i * 3 * size, 2.6 * size, 4 * size, 3.2 * size)
  }
  if (major) {
    for (const [dx, dy, turn, color] of [[11, -16, 1.25, 0xc5573c], [2, 23, 0.35, 0x349ba2]]) {
      const px = x + w + dx
      const py = y + h + dy
      shadow(props, px, py, 34, 30)
      props.place('box', 0x684732, px + 18 * Math.cos(turn), -5, py + 18 * Math.sin(turn), 15, 2.6, 5, -turn)
      const head = (radius: number, z: number) => Array.from({ length: 14 }, (_, i): Point => {
        const u = radius * Math.cos(i * Math.PI / 7)
        const v = radius * Math.sin(i * Math.PI / 7) * 0.8
        return [px - x + u * Math.cos(turn) - v * Math.sin(turn), py - y + u * Math.sin(turn) + v * Math.cos(turn), z]
      })
      surface.band(head(13, -3), head(13, -6.5), 0xaa8661)
      surface.band(head(10.5, -3), head(13, -3), 0xe9dac1)
      surface.face(head(10.5, -3), color)
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if (i * i + j * j <= 5) surface.face(rectangle(px - x + i * 3, py - y + j * 3, 0.49, 0.49, -2.8), 0x403529)
      }
    }
    for (const side of [-1, 1]) props.place('rock', 0xcfda56, x + side * (w + 12), -6, y - side * 29, 6, 6, 6)
  }
  return surface
}

function raft({ props, random, x, y, a, b, major }: Frame) {
  const size = major ? 1 : 0.66
  const surface = new Surface(1 / 96, 1 / 48)
  const h = b + 11 * size
  const count = Math.ceil(2 * h / (12 * size))
  const depth = h / count
  for (let i = 0; i < count; i++) {
    const left = a + (16 + random() * 7) * size
    const right = a + (16 + random() * 7) * size
    const u = (right - left) / 2
    const v = -h + depth * (i * 2 + 1)
    const w = (left + right) / 2
    const top = rectangle(u, v, w - 2, depth - 1, 6.7)
    const rim = rectangle(u, v, w, depth - 0.15, 5)
    surface.face(top, pick([0xa3744c, 0x986841, 0x986b48, 0x895e40], random), true)
    surface.band(top, rim, 0xba8961, true)
    surface.band(rim, rectangle(u, v, w, depth, -4), 0x644733, true)
  }
  for (const side of [-1, 1]) {
    const u = side * (a + 9 * size)
    props.place('box', 0x623f2c, x + u, -5, y, 11 * size, 9, h * 2 + 5)
    // Dos cordones y una hebra diagonal, con vueltas de amarre en los extremos.
    for (const strand of [-1, 1]) {
      props.place('box', strand < 0 ? 0xe4cfae : 0xb39872, x + u + strand * size, 7.7, y, 2 * size, 2.4, h * 2 + 2)
    }
    for (let i = -h + 1; i < h; i += 4) {
      surface.face([[u - 2 * size, i, 9], [u + 2 * size, i + 1, 9],
        [u + 2 * size, i + 2.2, 9], [u - 2 * size, i + 1.2, 9]], 0xd7b988)
    }
    for (const end of [-1, 1]) {
      props.place('rock', 0xc2a077, x + u, 8.6, y + end * (h - 4), 6, 4.5, 6)
      props.place('box', 0xe3c99e, x + u, 10.1, y + end * (h - 4), 7, 1.7, 2.2, -0.4)
    }
  }
  surface.face(rectangle(0, 0, a + 2, b + 2, 8), 0xe9d9c0)
  surface.band(rectangle(0, 0, a + 2, b + 2, 8), rectangle(0, 0, a + 3, b + 3, 6), 0xaf9671)
  const cleat = -a - 9 * size
  surface.face([[cleat, h - 5, 11], [cleat + 1.2, h - 4, 11],
    [cleat - 23, h + 18, GROUND], [cleat - 24, h + 17, GROUND]], 0xd1b995)
  return surface
}

export function createSupports(theme: GroveTheme) {
  const map = supportMap(theme)
  const material = new THREE.MeshLambertMaterial({ map, vertexColors: true, flatShading: true })
  const build = { slab, blanket, raft }[theme]
  return {
    place(root: THREE.Group, props: Props, random: Random, x: number, y: number, w: number, h: number, major = false) {
      const level = GROUND + (theme === 'raft' ? 0.9 : 0.75)
      for (const side of [-1, 1]) {
        props.place('shadow', 0, x + 7 + side * w * 0.34, level, y + 9, w * 0.72 + 67, 1, h + 89)
      }
      props.place('shadow', 0, x + 6, level, y + 11, w + 81, 1, h + 96)
      const mesh = build({ props, random, x, y, a: w / 2, b: h / 2, major }).mesh(material)
      mesh.position.set(x, 0, y)
      root.add(mesh)
    },
    dispose() {
      material.dispose()
      map.dispose()
    },
  }
}

/** El título HTML marca el ancho. Solo se escala el eje X, alrededor del centro del tablón. */
export function makeSign(surfaceHeight: number) {
  const sign = new THREE.Group()
  const panel = new Surface()
  const random = rng(329)
  const top = rectangle(0, 0, 0.485, 11.6, 0)
  const rim = rectangle(0, 0, 0.5, 13, -1.8)
  panel.face(top, 0xc5a47a)
  panel.band(top, rim, 0xa07753)
  panel.band(rim, rectangle(0, 0, 0.5, 13, -7), 0x744529)
  for (let i = 0; i < 21; i++) {
    const y = i - 10
    const tone = pick([0xbb996c, 0xc5a47a, 0xcba97f, 0xd1b389], random)
    panel.face(rectangle(0, y, 0.484, 0.5, 0.04), tone)
    if (i % 3 === 1) {
      for (const side of [-1, 1]) {
        const w = 0.026 + 0.07 * random()
        panel.face(rectangle(side * (0.484 - w), y, w, 0.5, 0.1), 0xaf7d4d)
      }
    }
  }
  for (const side of [-1, 1]) {
    panel.band(rectangle(side * 0.34, 0, 0.026, 9, -6), rectangle(side * 0.34, 0, 0.026, 9, -19), 0x604027)
    for (const y of [-7, 7]) {
      const x = side * 0.462
      const nail = rectangle(x, y, 0.0075, 1, 1.3)
      panel.face(nail, 0xb5ab94)
      panel.band(nail, rectangle(x, y, 0.012, 1.8, 0), 0x534135)
      panel.face(rectangle(x - 0.003, y - 0.4, 0.0035, 0.5, 1.4), 0xffebce)
    }
  }
  const mesh = panel.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  mesh.position.y = surfaceHeight
  sign.add(mesh)
  return sign
}
