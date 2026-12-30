// Modelos voxel 3D del ciervo y su cría, vistos desde arriba con la misma cámara, luz y densidad de píxel que
// los patos. Los dos comparten esqueleto: solo cambian las medidas, los colores y lo que lleva cada uno encima
// (cuernas y crin el padre, motas la cría). Miran hacia +Z, como los patos.

import type * as THREE from 'three'
import type { DuckThree } from './duck-three'
import { createVoxelKit } from './duck-model'

export type DeerKind = 'stag' | 'fawn'

/** Lo que calcula deer.ts en cada fotograma. Los ángulos, en radianes */
export interface DeerPose {
  kind: DeerKind
  /** Posición en píxeles del documento */
  x: number
  y: number
  /** 0 = mirando hacia abajo, PI/2 = hacia la derecha */
  heading: number
  /** Fase del paso (vueltas) y cuánto se mueven las patas (0..1) */
  phase: number
  stride: number
  /** 0 = al paso, 1 = al trote: cambia el orden en que apoya las patas */
  trot: number
  /** 0 = cuello en alto, 1 = hocico en el suelo */
  neck: number
  /** Giro de la cabeza respecto al cuerpo */
  headYaw: number
  /** Orejas: 0 = relajadas, 1 = tiesas hacia delante; cada una por su lado */
  earL: number
  earR: number
  /** Movimiento de la cola (-1..1) */
  tail: number
  /** Mandíbula (0..1): pasta, bebe o llama */
  jaw: number
  /** Altura del salto (0..1) y cabeceo del cuerpo en el aire (positivo = cae de morros) */
  leap: number
  pitch: number
}

interface Leg {
  hip: THREE.Group
  knee: THREE.Group
  side: 1 | -1
  fore: boolean
}

export interface DeerRig {
  kind: DeerKind
  root: THREE.Group
  body: THREE.Group
  neck: THREE.Group
  head: THREE.Group
  jaw: THREE.Group
  earL: THREE.Group
  earR: THREE.Group
  tail: THREE.Group
  legs: Leg[]
  shadow: THREE.Group
  headShadow: THREE.Mesh
  shadowMat: THREE.MeshBasicMaterial
  shape: Shape
  dispose: () => void
}

interface Shape {
  /** Altura del centro del tronco y largo de cada mitad de pata */
  height: number
  shin: number
  /** Retraso del tronco: con el cuello estirado, la figura queda centrada en su lienzo */
  back: number
  torso: { width: number; depth: number; length: number }
  hip: { x: number; fore: number; hind: number; thick: number }
  neck: { y: number; z: number; length: number; width: number; up: number; down: number }
  head: { width: number; length: number; muzzle: number }
  ear: { length: number; width: number }
}

const SHAPES: Record<DeerKind, Shape> = {
  stag: {
    height: 1.1, shin: 0.48, back: 0.42,
    torso: { width: 0.8, depth: 0.6, length: 1.86 },
    hip: { x: 0.36, fore: 0.6, hind: -0.62, thick: 0.13 },
    neck: { y: 0.16, z: 0.8, length: 0.82, width: 0.4, up: -0.98, down: 0.58 },
    head: { width: 0.34, length: 0.4, muzzle: 0.36 },
    ear: { length: 0.36, width: 0.17 },
  },
  fawn: {
    height: 0.78, shin: 0.35, back: 0.24,
    torso: { width: 0.54, depth: 0.38, length: 1.04 },
    hip: { x: 0.24, fore: 0.34, hind: -0.35, thick: 0.1 },
    neck: { y: 0.1, z: 0.42, length: 0.44, width: 0.24, up: -0.92, down: 0.66 },
    head: { width: 0.32, length: 0.34, muzzle: 0.22 },
    ear: { length: 0.32, width: 0.17 },
  },
}

const COLORS = {
  stag: {
    coat: 0xb0622c, light: 0xc87a3c, dark: 0x7d411d, spine: 0x5f3016, belly: 0x8d5128,
    mane: 0x6d3a1b, maneLight: 0x87491f, face: 0xc58350,
  },
  fawn: {
    coat: 0xc67a3a, light: 0xdb934f, dark: 0x96562a, spine: 0x7d451f, belly: 0xa9683a,
    mane: 0xc67a3a, maneLight: 0xdb934f, face: 0xdc9f68,
  },
} as const
const CREAM = 0xf3e4c8
const INNER_EAR = 0xe2b493
const DARK = 0x1c1210
const HOOF = 0x2b1c15
const ANTLER = 0xe9d8b4
const ANTLER_BASE = 0xb59a70

type Vec = [x: number, y: number, z: number]

/** Silueta del tronco, de la grupa al pecho: posición, largo y ancho en fracción de sus medidas */
const TORSO_SLICES = [
  { z: -0.46, long: 0.09, wide: 0.66 },
  { z: -0.37, long: 0.12, wide: 0.94 },
  { z: -0.25, long: 0.14, wide: 1.06 },
  { z: -0.12, long: 0.14, wide: 0.92 },
  { z: 0.03, long: 0.18, wide: 0.82 },
  { z: 0.18, long: 0.14, wide: 0.92 },
  { z: 0.3, long: 0.12, wide: 1 },
  { z: 0.4, long: 0.1, wide: 0.84 },
  { z: 0.47, long: 0.07, wide: 0.6 },
]

/** Una cuerna, del nacimiento a las puntas; la otra es su reflejo */
const ANTLER_BEAMS: { from: Vec; to: Vec; thick: number; base?: boolean }[] = [
  { from: [0.09, 0.14, -0.06], to: [0.28, 0.4, -0.3], thick: 0.13, base: true },
  { from: [0.28, 0.4, -0.3], to: [0.6, 0.66, -0.42], thick: 0.12 },
  { from: [0.6, 0.66, -0.42], to: [0.84, 0.9, -0.2], thick: 0.11 },
  { from: [0.84, 0.9, -0.2], to: [0.82, 1.04, 0.12], thick: 0.1 },
  // Puntas
  { from: [0.2, 0.3, -0.2], to: [0.32, 0.42, 0.14], thick: 0.1 },
  { from: [0.52, 0.6, -0.4], to: [0.56, 0.78, -0.08], thick: 0.1 },
  { from: [0.62, 0.68, -0.42], to: [0.78, 0.86, -0.68], thick: 0.1 },
  { from: [0.84, 0.9, -0.2], to: [1.06, 1.02, -0.22], thick: 0.1 },
]

/** Motas del lomo de la cría: a cada lado del espinazo, sin que parezcan una rejilla */
const SPOTS: [x: number, z: number][] = [
  [0.12, 0.3], [0.2, 0.15], [0.11, 0.05], [0.21, -0.09], [0.12, -0.2], [0.2, -0.33],
]

export function createVoxelDeer(three: DuckThree, kind: DeerKind): DeerRig {
  const { trackGeo, trackMat, voxelMat, box, dispose } = createVoxelKit(three)
  const shape = SHAPES[kind]
  const { torso, hip, ear } = shape
  const palette = COLORS[kind]
  const coat = voxelMat(palette.coat)
  const light = voxelMat(palette.light)
  const dark = voxelMat(palette.dark)
  const spine = voxelMat(palette.spine)
  const belly = voxelMat(palette.belly)
  const mane = voxelMat(palette.mane)
  const maneLight = voxelMat(palette.maneLight)
  const face = voxelMat(palette.face)
  const cream = voxelMat(CREAM)
  const eye = voxelMat(DARK)

  const group = (name: string, parent: THREE.Group, x = 0, y = 0, z = 0) => {
    const made = new three.Group()
    made.name = name
    made.position.set(x, y, z)
    parent.add(made)
    return made
  }
  /** Listón entre dos puntos, para las cuernas */
  const beam = (from: Vec, to: Vec, thick: number, mat: THREE.Material) => {
    const [a, b] = [new three.Vector3(...from), new three.Vector3(...to)]
    const mesh = box(thick, thick, a.distanceTo(b) + thick * 0.6, mat)
    mesh.position.copy(a).add(b).multiplyScalar(0.5)
    mesh.lookAt(b)
    return mesh
  }

  const root = new three.Group()
  root.name = kind

  // Sombra en dos piezas, tronco y cabeza. La primera escribe profundidad para que no se sumen donde se pisan
  const shadowMat = trackMat(new three.MeshBasicMaterial({ color: 0x03130f, transparent: true, opacity: 0.42 }))
  const shadow = group('shadow', root)
  const disc = trackGeo(new three.CircleGeometry(0.5, 20))
  const blot = (width: number, length: number, y: number, z: number) => {
    const mesh = new three.Mesh(disc, shadowMat)
    mesh.rotation.x = -Math.PI / 2
    mesh.scale.set(width, length, 1)
    mesh.position.set(0, y, z)
    shadow.add(mesh)
    return mesh
  }
  blot(torso.width * 1.32, torso.length * 1.24, 0.012, -shape.back)
  const headShadow = blot(shape.head.width * 1.7, shape.head.length * 2.4, 0.008, 0)

  const body = group('body', root, 0, shape.height, -shape.back)

  // Tronco en rodajas: grupa, ijar, costillas y pecho. Cada una en capas, para que tenga volumen desde arriba
  const { width: w, depth: d, length: l } = torso
  body.add(box(w * 0.7, d * 0.5, l * 0.8, belly, 0, -d * 0.36, 0))
  for (const { z, long, wide } of TORSO_SLICES) {
    body.add(box(w * wide, d * 0.66, l * long, dark, 0, -d * 0.06, l * z))
    body.add(box(w * wide * 0.84, d * 0.8, l * long, coat, 0, 0, l * z))
    body.add(box(w * wide * 0.52, d * 0.12, l * long, light, 0, d * 0.42, l * z))
  }
  body.add(box(w * 0.14, d * 0.08, l * 0.88, spine, 0, d * 0.5, 0.02))
  // Escudo claro del trasero
  body.add(box(w * 0.52, d * 0.6, l * 0.05, cream, 0, d * 0.04, -l * 0.52))
  body.add(box(w * 0.34, d * 0.1, l * 0.05, cream, 0, d * 0.44, -l * 0.48))

  if (kind === 'fawn') {
    for (const [x, z] of SPOTS) {
      for (const side of [1, -1]) body.add(box(0.062, 0.03, 0.066, cream, x * side, d * (x < 0.13 ? 0.52 : 0.45), z + (side > 0 ? 0 : 0.05)))
    }
  }

  const tail = group('tail', body, 0, d * 0.34, -l * 0.5)
  tail.add(box(w * 0.2, 0.09, l * 0.13, spine, 0, 0.02, -l * 0.05))
  tail.add(box(w * 0.28, 0.06, l * 0.12, cream, 0, -0.04, -l * 0.05))

  const legs: Leg[] = []
  for (const fore of [true, false]) {
    for (const side of [1, -1] as const) {
      const upper = group(`leg_${fore ? 'fore' : 'hind'}_${side > 0 ? 'L' : 'R'}`, body, hip.x * side, -d * 0.2, fore ? hip.fore : hip.hind)
      upper.add(box(hip.thick * (fore ? 1.25 : 1.6), shape.shin + 0.06, hip.thick * (fore ? 1.4 : 2.1), dark, 0, -shape.shin / 2, 0))
      const knee = group('knee', upper, 0, -shape.shin, 0)
      knee.add(box(hip.thick, shape.shin, hip.thick, face, 0, -shape.shin / 2 + 0.02, 0))
      knee.add(box(hip.thick * 1.2, 0.1, hip.thick * 1.5, voxelMat(HOOF), 0, -shape.shin + 0.05, 0.02))
      legs.push({ hip: upper, knee, side, fore })
    }
  }

  // El cuello se modela tendido hacia delante; applyDeerPose lo levanta o lo baja
  const { width: nw, length: nl } = shape.neck
  const neck = group('neck', body, 0, shape.neck.y, shape.neck.z)
  neck.add(box(nw * 1.12, nw * 1.1, nl * 0.5, mane, 0, 0, nl * 0.1))
  neck.add(box(nw * 0.88, nw * 0.92, nl * 0.95, mane, 0, 0, nl * 0.48))
  neck.add(box(nw * 0.56, 0.06, nl * 0.9, maneLight, 0, nw * 0.5, nl * 0.4))
  if (kind === 'stag') {
    // Crin de la garganta
    neck.add(box(nw * 1.24, nw * 0.7, nl * 0.32, mane, 0, -nw * 0.2, nl * 0.3))
    neck.add(box(nw * 0.18, 0.05, nl * 0.9, spine, 0, nw * 0.56, nl * 0.36))
  }

  const { width: hw, length: hl, muzzle } = shape.head
  const head = group('head', neck, 0, 0, nl * 0.98)
  head.add(box(hw, hw * 0.9, hl, coat, 0, 0.02, 0.06))
  head.add(box(hw * 0.62, 0.05, hl * 0.86, light, 0, hw * 0.47, 0.06))
  head.add(box(hw * 0.66, hw * 0.58, muzzle, face, 0, -0.03, hl * 0.5 + muzzle * 0.5))
  head.add(box(hw * 0.3, 0.05, muzzle * 0.9, coat, 0, hw * 0.28, hl * 0.5 + muzzle * 0.4))
  head.add(box(hw * 0.56, hw * 0.34, 0.1, eye, 0, 0, hl * 0.5 + muzzle + 0.03))
  const jaw = group('jaw', head, 0, -hw * 0.34, hl * 0.4)
  jaw.add(box(hw * 0.5, 0.07, muzzle * 0.9, cream, 0, -0.02, muzzle * 0.5))
  for (const side of [1, -1]) {
    head.add(box(0.09, 0.12, 0.13, eye, hw * 0.48 * side, 0.09, hl * 0.32))
    // Cerco claro del ojo
    head.add(box(0.07, 0.05, 0.08, face, hw * 0.44 * side, 0.16, hl * 0.5))
  }

  const createEar = (name: string, side: 1 | -1) => {
    const made = group(name, head, hw * 0.42 * side, hw * 0.34, -hl * 0.24)
    made.add(box(ear.length, 0.06, ear.width, coat, (ear.length / 2) * side, 0, 0))
    made.add(box(ear.length * 0.66, 0.05, ear.width * 0.5, voxelMat(INNER_EAR), ear.length * 0.46 * side, 0.03, 0.01))
    made.add(box(ear.length * 0.24, 0.07, ear.width * 0.66, dark, ear.length * 0.98 * side, 0, 0))
    return made
  }
  const earL = createEar('ear_L', 1)
  const earR = createEar('ear_R', -1)

  if (kind === 'stag') {
    const bone = voxelMat(ANTLER)
    const root = voxelMat(ANTLER_BASE)
    for (const { from, to, thick, base } of ANTLER_BEAMS) {
      for (const side of [1, -1]) {
        head.add(beam([from[0] * side, from[1], from[2]], [to[0] * side, to[1], to[2]], thick, base ? root : bone))
      }
    }
  }

  return { kind, root, body, neck, head, jaw, earL, earR, tail, legs, shadow, headShadow, shadowMat, shape, dispose }
}

/** Desfase de cada pata, en vueltas: al paso va una detrás de otra; al trote, en diagonal */
const footfall = (leg: Leg, trot: number) => {
  const walk = (leg.side > 0 ? 0 : 0.5) + (leg.fore ? 0.25 : 0)
  const diagonal = (leg.side > 0) === leg.fore ? 0.5 : 0
  // La delantera derecha pasa de 0,75 a 0: por el camino corto
  const target = walk - diagonal > 0.5 ? diagonal + 1 : diagonal
  return walk + (target - walk) * trot
}

/** Coloca el esqueleto según la pose, centrado en su lienzo */
export function applyDeerPose(rig: DeerRig, pose: DeerPose) {
  const { shape, body, neck, head } = rig
  const { stride, leap } = pose
  const turn = pose.phase * Math.PI * 2
  const bob = Math.sin(turn * 2) * stride

  rig.root.rotation.y = pose.heading
  rig.root.scale.setScalar(1 + leap * 0.12)
  body.position.y = shape.height + bob * 0.025 + leap * 1.25 - pose.neck * 0.05
  // Al agachar la cabeza echa el peso hacia delante
  body.position.z = -shape.back + pose.neck * shape.torso.length * 0.13
  // Para llegar al suelo abre las manos y agacha el pecho
  body.rotation.x = pose.pitch + pose.neck * 0.09 * (1 - leap)
  body.rotation.z = Math.sin(turn) * stride * 0.035

  for (const leg of rig.legs) {
    const step = turn + footfall(leg, pose.trot) * Math.PI * 2
    const reach = Math.sin(step) * stride * (0.46 + pose.trot * 0.2)
    const fold = Math.max(0, Math.cos(step)) * stride * (0.7 + pose.trot * 0.4)
    // En el aire, manos al frente y patas atrás
    const stretch = leap * (leg.fore ? 1.15 : -1.05)
    leg.hip.rotation.x = -(reach + stretch) - fold * 0.25
    leg.hip.rotation.z = leg.fore ? leg.side * pose.neck * 0.2 : 0
    leg.knee.rotation.x = fold + leap * (leg.fore ? 0.35 : 0.2)
  }

  // Al andar cabecea; al bajar, el cuello se tiende y la cabeza lo compensa para no doblarse hacia dentro
  const lean = shape.neck.up + (shape.neck.down - shape.neck.up) * pose.neck - pose.trot * stride * 0.1 + bob * 0.05
  // Todo el giro va en el cuello, sobre la vertical: repartido con la cabeza, las cuernas se volcarían
  neck.rotation.set(lean + leap * 0.35, pose.headYaw, 0, 'YXZ')
  head.rotation.x = -lean + 0.16 + pose.neck * 0.8 - leap * 0.3
  rig.jaw.rotation.x = pose.jaw * 0.4

  // Relajadas caen hacia atrás; tiesas apuntan adelante y arriba
  rig.earL.rotation.set(0, 0.42 - pose.earL * 0.8, 0.12 + pose.earL * 0.3)
  rig.earR.rotation.set(0, -0.42 + pose.earR * 0.8, -0.12 - pose.earR * 0.3)
  rig.tail.rotation.set(leap * 0.9, pose.tail * 0.7, 0)

  // La sombra se queda en el suelo y se aclara cuando salta
  rig.shadow.scale.setScalar(1 - leap * 0.16)
  rig.shadowMat.opacity = 0.42 - leap * 0.16
  const reach = Math.cos(lean) * shape.neck.length + shape.head.length * 0.4
  const swing = pose.headYaw
  rig.headShadow.position.set(Math.sin(swing) * reach, 0.008, shape.neck.z - shape.back + Math.cos(swing) * reach)
}

/** Lienzo de cada ciervo: 112×112 píxeles de arte, al doble en pantalla, a la misma escala que los patos */
export const DEER_SPRITE_PIXELS = 112
export const DEER_SPRITE_SIZE = DEER_SPRITE_PIXELS * 2
/** 56 píxeles son 2,76 unidades en el lienzo de los patos */
export const DEER_HALF_VIEW = 2.76
export const DEER_PIXELS_PER_UNIT = DEER_SPRITE_SIZE / (DEER_HALF_VIEW * 2)
/** Altura a la que mira la cámara */
export const DEER_EYE_LEVEL = 0.5

/** Del centro al hocico con la cabeza en el suelo, en píxeles de pantalla */
export const DEER_REACH: Record<DeerKind, number> = { stag: 63, fawn: 34 }
