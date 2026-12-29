import * as THREE from 'three'
import { entranceX, ramp, STEP } from './flight-path'

export type Random = () => number
export type Shape = 'box' | 'rock' | 'leaves' | 'trunk' | 'needles' | 'shadow'
type WindRoot = readonly [x: number, y: number, height: number, give: number]
type Instance = { matrix: THREE.Matrix4; color: number; wind?: WindRoot }
export const GROUND = -9
export const CHUNK = STEP * 2
const stone = [0x807d70, 0x8e897a, 0x6a6d61, 0x9b9383]
const moss = [0x516e37, 0x6d8742, 0x405e3e]
export const pick = (palette: number[], random: Random) => palette[Math.floor(random() * palette.length)]

export function rng(seed: number): Random {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x100000000
  }
}

export function terrainHeight(x: number, y: number) {
  const edge = ramp(Math.abs(x - entranceX(y)), 265, 530)
  return GROUND + edge * (16 + 17 * Math.sin(x / 113 + y / 270) ** 2 + 23 * Math.cos(y / 177 - x / 321) ** 2)
}

/** Grano de las copas. Comparte textura en todos los lotes de follaje. */
export function foliageTexture() {
  const size = 32
  const pixels = new Uint8Array(size * size * 4)
  const random = rng(855)
  const patches = Array.from({ length: 64 }, () => random())
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const patch = patches[(y >> 2) * 8 + (x >> 2)]
      const tone = 203 + Math.floor(patch * 29 + random() * 20)
      pixels.set([tone, tone, tone, 255], (y * size + x) * 4)
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.NearestFilter
  texture.minFilter = THREE.NearestMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function shadowTexture() {
  const size = 32
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2
      pixels[(y * size + x) * 4 + 3] = 170 * (1 - ramp(distance, 0.15, 1))
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size)
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export class Props {
  private instances = new Map<Shape, Instance[]>()
  private object = new THREE.Object3D()
  private wind?: WindRoot

  sway(x: number, y: number, height: number, give: number, add: () => void) {
    const before = this.wind
    this.wind = [x, y, height, give]
    try {
      add()
    } finally {
      this.wind = before
    }
  }

  place(shape: Shape, color: number, x: number, z: number, y: number, w: number, h: number, d: number, yaw = 0, lean = 0) {
    this.object.position.set(x, z, y)
    this.object.scale.set(w, h, d)
    this.object.rotation.set(0, yaw, lean)
    this.object.updateMatrix()
    const batch = this.instances.get(shape) ?? []
    batch.push({ matrix: this.object.matrix.clone(), color, wind: this.wind })
    this.instances.set(shape, batch)
  }

  build(root: THREE.Group, shapes: Record<Shape, THREE.BufferGeometry>, material: THREE.Material, shade: THREE.Material, foliage: THREE.Material) {
    const color = new THREE.Color()
    for (const [shape, batch] of this.instances) {
      const layer = shape === 'shadow' ? shade : shape === 'leaves' || shape === 'needles' ? foliage : material
      const geometry = shape === 'shadow' ? shapes[shape] : shapes[shape].clone()
      const mesh = new THREE.InstancedMesh(geometry, layer, batch.length)
      if (shape !== 'shadow') {
        const roots = new Float32Array(batch.length * 4)
        batch.forEach(({ wind }, i) => { if (wind) roots.set(wind, i * 4) })
        geometry.setAttribute('plantWind', new THREE.InstancedBufferAttribute(roots, 4))
      }
      batch.forEach((instance, i) => {
        mesh.setMatrixAt(i, instance.matrix)
        if (shape !== 'shadow') mesh.setColorAt(i, color.setHex(instance.color))
      })
      if (shape === 'shadow') mesh.renderOrder = 1
      root.add(mesh)
    }
  }
}

export function shadow(props: Props, x: number, y: number, width: number, depth: number) {
  props.place('shadow', 0, x + width * 0.09, terrainHeight(x, y) + 0.45, y + depth * 0.12, width, 1, depth)
}

export function rock(props: Props, random: Random, x: number, y: number, width: number, depth: number, height: number) {
  const ground = terrainHeight(x, y)
  const angle = (random() - 0.5) * 0.75
  shadow(props, x, y, width * 1.5, depth * 1.5)
  props.place('rock', pick(stone, random), x, ground + height * 0.32, y, width, height, depth, angle, 0.12)
  if (random() > 0.48) props.place('rock', pick(moss, random), x - width * 0.26, ground + height * 0.62, y + depth * 0.12, width * 0.55, height * 0.32, depth * 0.61, angle)
}
