// Modelo voxel 3D de la tortuga, con la misma cámara, luz y densidad de píxel que los patos y el ciervo.
// El caparazón es una cúpula de placas sueltas: cada una toma su propia luz, así que al girar se ve el volumen.
// Mira hacia +Z, como los demás.

import type * as THREE from 'three'
import type { DuckThree } from './duck-three'
import { createVoxelKit } from './duck-model'

/** Lo que calcula turtle.ts en cada fotograma. Los ángulos, en radianes */
export interface TurtlePose {
  /** Posición en píxeles del documento */
  x: number
  y: number
  /** 0 = mirando hacia abajo, PI/2 = hacia la derecha */
  heading: number
  /** Fase del paso (vueltas) */
  phase: number
  /** Zancada de cada costado (-1..1): al girar en el sitio, uno avanza y el otro recula */
  strideL: number
  strideR: number
  /** Patas y cola: 0 = fuera, 1 = dentro del caparazón */
  tuck: number
  /** Cuello: 0 = metido, 1 = fuera, hasta 1,4 = estirado del todo */
  neck: number
  headYaw: number
  /** Positivo = hocico hacia el suelo */
  headPitch: number
  /** 0 = ojos abiertos, 1 = cerrados */
  lids: number
  /** Mandíbula (0..1) */
  jaw: number
  /** Lleva una flor en la boca */
  isEating: boolean
  /** Tumbada al sol, con las patas estiradas (0..1) */
  sprawl: number
  /** Respiración (-1..1) */
  breath: number
  /** Movimiento de la cola (-1..1) */
  tail: number
  /** Bamboleo del caparazón al caer al suelo */
  wobble: number
}

interface Leg {
  hip: THREE.Group
  side: 1 | -1
  fore: boolean
}

export interface TurtleRig {
  root: THREE.Group
  body: THREE.Group
  shell: THREE.Group
  neck: THREE.Group
  head: THREE.Group
  jaw: THREE.Group
  snack: THREE.Group
  eyes: THREE.Group
  lids: THREE.Group
  tail: THREE.Group
  legs: Leg[]
  shadow: THREE.Mesh
  headShadow: THREE.Mesh
  dispose: () => void
}

/** Lienzo: 44×44 píxeles de arte, al doble en pantalla, a la misma escala que los patos */
export const TURTLE_SPRITE_PIXELS = 44
export const TURTLE_SPRITE_SIZE = TURTLE_SPRITE_PIXELS * 2
/** 56 píxeles son 2,76 unidades en el lienzo de los patos */
export const TURTLE_HALF_VIEW = (TURTLE_SPRITE_PIXELS / 56) * 1.38
export const TURTLE_PIXELS_PER_UNIT = TURTLE_SPRITE_SIZE / (TURTLE_HALF_VIEW * 2)
/** Altura a la que mira la cámara */
export const TURTLE_EYE_LEVEL = 0.2

const SCALE = 0.87
/** Retraso del cuerpo: con el cuello fuera, la figura queda centrada en su lienzo */
const BACK = 0.1
/** Altura del borde del caparazón, de pie y posado en el suelo */
const STANDING = 0.17
const GROUNDED = 0.04

/** Medio ancho, medio largo y alto de la cúpula */
const DOME = { x: 0.4, z: 0.47, height: 0.34 }

/** Lo que adelanta y atrasa cada pata respecto a su sitio */
const REACH = 0.15
/** Parte del ciclo con la pata apoyada: nunca tiene prisa por levantarla */
const STANCE = 0.7
/** Píxeles que avanza en un ciclo de patas, para que las apoyadas no patinen */
export const TURTLE_CYCLE = ((2 * REACH) / STANCE) * SCALE * TURTLE_PIXELS_PER_UNIT
/** De una pata a la del otro costado, a la mitad, en píxeles: lo que recorre cada lado al girar */
export const TURTLE_HALF_TRACK = 0.5 * SCALE * TURTLE_PIXELS_PER_UNIT

const LIMBS = {
  fore: { x: 0.25, z: 0.27, length: 0.34, thick: 0.15, rest: 0.62 },
  hind: { x: 0.25, z: -0.3, length: 0.27, thick: 0.16, rest: -0.72 },
} as const

const COLORS = {
  joint: 0x65431f,
  plate: 0xbf8b42,
  plateLight: 0xe3b863,
  rim: 0x94652f,
  rimLight: 0xa97539,
  skin: 0x86b25c,
  skinLight: 0xc0de88,
  skinDark: 0x5f8a43,
  claw: 0xdcdca4,
  eye: 0x14160f,
  gleam: 0xffffff,
  petal: 0xffd84f,
  stem: 0x9ad65a,
}

/** Placas del espinazo, de la cola a la nuca, y las de un costado */
const SPINE = [
  { z: -0.29, width: 0.25, length: 0.2 },
  { z: -0.02, width: 0.29, length: 0.26 },
  { z: 0.26, width: 0.25, length: 0.2 },
]
const FLANK = [
  { x: 0.25, z: -0.235, width: 0.19, length: 0.2, turn: 0.4 },
  { x: 0.285, z: 0.0, width: 0.2, length: 0.2, turn: 0 },
  { x: 0.25, z: 0.235, width: 0.19, length: 0.19, turn: -0.4 },
]
const RIM_PLATES = 22
/** Cuatro cajas cruzadas que, juntas, redondean una elipse */
const ROUNDED = [[0.98, 0.34], [0.88, 0.6], [0.68, 0.8], [0.4, 0.97]]

/** Altura de la cúpula en un punto */
const domeAt = (x: number, z: number) =>
  DOME.height * Math.max(0, 1 - (x / DOME.x) ** 2 - (z / DOME.z) ** 2) ** 0.55

export function createVoxelTurtle(three: DuckThree): TurtleRig {
  const { trackGeo, trackMat, voxelMat, box, dispose } = createVoxelKit(three)
  const mats = {} as Record<keyof typeof COLORS, THREE.Material>
  for (const name of Object.keys(COLORS) as (keyof typeof COLORS)[]) mats[name] = voxelMat(COLORS[name])

  const group = (name: string, parent: THREE.Group, x = 0, y = 0, z = 0) => {
    const made = new three.Group()
    made.name = name
    made.position.set(x, y, z)
    parent.add(made)
    return made
  }

  const root = new three.Group()
  root.name = 'turtle'
  root.scale.setScalar(SCALE)

  // Sombra en dos piezas. La del cuerpo escribe profundidad, para que no se sumen donde se pisan
  const shadowMat = trackMat(new three.MeshBasicMaterial({ color: 0x03130f, transparent: true, opacity: 0.45 }))
  const disc = trackGeo(new three.CircleGeometry(0.5, 20))
  const blot = (y: number) => {
    const mesh = new three.Mesh(disc, shadowMat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    root.add(mesh)
    return mesh
  }
  const shadow = blot(0.012)
  const headShadow = blot(0.008)

  const body = group('body', root, 0, STANDING, -BACK)

  // ─── Caparazón ─────────────────────────────────────────────────────────────

  const shell = group('shell', body)
  const disk = (rx: number, rz: number, height: number, y: number, mat: THREE.Material) => {
    for (const [w, l] of ROUNDED) shell.add(box(rx * 2 * w, height, rz * 2 * l, mat, 0, y, 0))
  }
  // El fondo oscuro asoma entre placa y placa: son las juntas
  disk(DOME.x * 1.02, DOME.z * 1.02, 0.07, 0.03, mats.joint)
  // Los escalones quedan por dentro de la cúpula: si asomaran entre las placas, se vería un ajedrezado
  for (const top of [0.12, 0.19, 0.25]) {
    const wide = Math.sqrt(1 - ((top + 0.03) / DOME.height) ** (1 / 0.55))
    disk(DOME.x * wide * 0.93, DOME.z * wide * 0.93, top, top / 2, mats.joint)
  }

  /** Placa apoyada en la cúpula e inclinada como ella */
  const addPlate = (x: number, z: number, width: number, length: number, turn = 0) => {
    const step = 0.02
    const slopeX = (domeAt(x + step, z) - domeAt(x - step, z)) / (step * 2)
    const slopeZ = (domeAt(x, z + step) - domeAt(x, z - step)) / (step * 2)
    const plate = new three.Group()
    plate.position.set(x, domeAt(x, z), z)
    plate.rotation.set(-Math.atan(slopeZ) * 0.85, turn, Math.atan(slopeX) * 0.85, 'XZY')
    plate.add(box(width, 0.06, length, mats.plate))
    // Solo las del espinazo llevan el centro claro: en las demás no caben más píxeles
    if (x === 0) plate.add(box(width * 0.56, 0.03, length * 0.56, mats.plateLight, 0, 0.03, 0))
    shell.add(plate)
  }
  for (const { z, width, length } of SPINE) addPlate(0, z, width, length)
  for (const { x, z, width, length, turn } of FLANK) {
    addPlate(x, z, width, length, turn)
    addPlate(-x, z, width, length, -turn)
  }

  // Faldón: placas del borde, una clara y otra oscura
  for (let i = 0; i < RIM_PLATES; i++) {
    const angle = ((i + 0.5) / RIM_PLATES) * Math.PI * 2
    const plate = box(0.14, 0.07, 0.16, i % 4 < 2 ? mats.rim : mats.rimLight)
    plate.position.set(Math.sin(angle) * DOME.x * 0.99, 0.05, Math.cos(angle) * DOME.z * 0.99)
    plate.rotation.y = Math.atan2(Math.sin(angle) / DOME.x, Math.cos(angle) / DOME.z)
    shell.add(plate)
  }

  // ─── Patas y cola ──────────────────────────────────────────────────────────

  // Las patas no cuelgan del cuerpo: se apoyan en el suelo y el caparazón se mece encima
  const ground = group('ground', root, 0, 0, -BACK)
  const legs: Leg[] = []
  for (const fore of [true, false]) {
    const limb = fore ? LIMBS.fore : LIMBS.hind
    for (const side of [1, -1] as const) {
      const hip = group(`leg_${fore ? 'fore' : 'hind'}_${side > 0 ? 'L' : 'R'}`, ground, limb.x * side, 0, limb.z)
      const along = (share: number) => limb.length * share * side
      hip.add(box(limb.length * 0.8, 0.12, limb.thick, mats.skinDark, along(0.4), 0, 0))
      hip.add(box(limb.length * 0.62, 0.05, limb.thick * 0.7, mats.skin, along(0.5), 0.06, 0))
      hip.add(box(limb.length * 0.34, 0.1, limb.thick * 1.15, mats.skin, along(0.84), -0.03, 0))
      hip.add(box(limb.length * 0.22, 0.05, limb.thick * 0.8, mats.skinLight, along(0.84), 0.03, 0))
      for (const toe of [-1, 0, 1]) {
        hip.add(box(0.06, 0.05, 0.035, mats.claw, along(1.02), -0.05, toe * limb.thick * 0.4))
      }
      legs.push({ hip, side, fore })
    }
  }

  const tail = group('tail', body, 0, 0.01, -DOME.z * 0.9)
  tail.add(box(0.11, 0.08, 0.14, mats.skinDark, 0, 0, -0.06))
  tail.add(box(0.06, 0.06, 0.12, mats.skin, 0, 0, -0.16))

  // ─── Cabeza ────────────────────────────────────────────────────────────────

  // El cuello va pegado a la cabeza: al recogerse, los dos resbalan hacia dentro del caparazón
  const neck = group('neck', body, 0, 0.07, 0.3)
  const head = group('head', neck)
  neck.add(head)
  head.add(box(0.15, 0.12, 0.36, mats.skinDark, 0, -0.03, -0.2))
  head.add(box(0.1, 0.03, 0.34, mats.skin, 0, 0.04, -0.2))
  head.add(box(0.33, 0.18, 0.2, mats.skin, 0, 0, 0.04))
  head.add(box(0.25, 0.18, 0.3, mats.skin, 0, 0, 0.04))
  head.add(box(0.14, 0.04, 0.2, mats.skinLight, 0, 0.1, 0))
  head.add(box(0.19, 0.12, 0.12, mats.skinLight, 0, -0.01, 0.22))
  const jaw = group('jaw', head, 0, -0.06, 0.06)
  jaw.add(box(0.15, 0.04, 0.2, mats.claw, 0, -0.01, 0.1))

  // Flor a medio comer: se ve desde arriba porque asoma por delante del hocico
  const snack = group('snack', jaw, 0, 0.03, 0.22)
  snack.add(box(0.2, 0.03, 0.04, mats.stem, 0.02, 0, 0.01))
  snack.add(box(0.09, 0.05, 0.09, mats.petal, 0.13, 0.01, 0.02))

  const eyes = group('eyes', head)
  const lids = group('lids', head)
  for (const side of [1, -1]) {
    eyes.add(box(0.075, 0.08, 0.1, mats.eye, 0.11 * side, 0.09, 0.09))
    eyes.add(box(0.03, 0.03, 0.04, mats.gleam, 0.12 * side, 0.125, 0.11))
    lids.add(box(0.07, 0.07, 0.05, mats.skinDark, 0.11 * side, 0.09, 0.09))
  }

  return { root, body, shell, neck, head, jaw, snack, eyes, lids, tail, legs, shadow, headShadow, dispose }
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share
/** Lo que asoma la cabeza, desde el fondo del caparazón hasta el cuello estirado */
const headOut = (neck: number) => mix(-0.32, 0.31, neck)

/** Dónde está una pata en su ciclo: apoyada recula a ritmo constante; en el aire vuelve delante */
export function footAt(phase: number): { along: number; lift: number } {
  const turn = phase - Math.floor(phase)
  if (turn < STANCE) return { along: 1 - (2 * turn) / STANCE, lift: 0 }
  const swing = (turn - STANCE) / (1 - STANCE)
  return { along: -1 + 2 * swing * swing * (3 - 2 * swing), lift: Math.sin(Math.PI * swing) }
}

/** Anda en diagonal; la trasera va un poco por detrás de la delantera contraria */
export const footfall = (side: 1 | -1, fore: boolean) => ((side > 0) === fore ? 0 : 0.5) + (fore ? 0 : 0.92)

/** Coloca el esqueleto según la pose, centrado en su lienzo */
export function applyTurtlePose(rig: TurtleRig, pose: TurtlePose) {
  const { body, neck, head } = rig
  const { tuck, sprawl } = pose
  const out = 1 - tuck
  const stride = Math.max(Math.abs(pose.strideL), Math.abs(pose.strideR))
  const turn = pose.phase * Math.PI * 2
  // Carga el peso hacia la delantera que apoya, y el morro va detrás
  const sway = Math.sin(turn - 0.6) * stride

  rig.root.rotation.y = pose.heading
  const height = mix(STANDING - sprawl * 0.11, GROUNDED, tuck) + pose.breath * 0.006
  body.position.y = height + Math.abs(Math.cos(turn)) * stride * 0.012
  body.position.x = sway * 0.018
  body.rotation.set(Math.sin(turn * 2) * stride * 0.02, sway * 0.07, -sway * 0.075 + pose.wobble, 'YXZ')
  rig.shell.scale.set(1 + pose.breath * 0.012, 1 + pose.breath * 0.03, 1 + pose.breath * 0.012)

  for (const { hip, side, fore } of rig.legs) {
    const limb = fore ? LIMBS.fore : LIMBS.hind
    const step = footAt(pose.phase + footfall(side, fore))
    const reach = step.along * REACH * (side > 0 ? pose.strideL : pose.strideR)
    const lift = step.lift * stride
    // Parte del paso lo da la cadera y el resto, la pata al girar; así el pie recorre justo `reach`
    const swing = Math.sin(limb.rest) + (reach * 0.55) / limb.length
    const bent = Math.asin(Math.max(-0.98, Math.min(0.98, swing)))
    // Al girar, el pie se metería hacia dentro: el hombro sale lo mismo
    const shoulder = limb.length * (Math.cos(limb.rest) - Math.cos(bent))
    // Al sol las estira: las de delante, al frente, y las de atrás, a lo largo
    const splayed = mix(bent, fore ? 0.78 : -1.05, sprawl)
    const folded = mix(splayed, fore ? 1.35 : -1.3, tuck)
    hip.rotation.set(0, -folded * side, side * (lift * 0.35 - sprawl * 0.1), 'YXZ')
    hip.position.set(
      side * mix(limb.x + shoulder + lift * 0.035 + sprawl * 0.03, limb.x * 0.5, tuck),
      0.07 + lift * 0.07,
      mix(limb.z + reach * 0.45, limb.z * 0.3, tuck)
    )
    hip.scale.x = mix(1 + sprawl * 0.12, 0.62, tuck)
  }

  rig.tail.position.z = -DOME.z * 0.9 + tuck * 0.2
  rig.tail.rotation.y = pose.tail * 0.6 * out - sway * 0.16

  // La cabeza compensa el vaivén del cuerpo y empuja hacia delante en cada paso
  const thrust = Math.sin(turn * 2 + 0.8) * stride * 0.03
  const isOut = Math.min(1, pose.neck)
  neck.rotation.set(pose.headPitch * 0.45, pose.headYaw * 0.45 * isOut - sway * 0.07, 0, 'YXZ')
  head.position.set(0, mix(-0.05, 0.02, isOut), headOut(pose.neck) + thrust)
  head.rotation.set(pose.headPitch * 0.55, pose.headYaw * 0.55 * isOut, 0, 'YXZ')
  rig.jaw.rotation.x = pose.jaw * 0.5
  rig.snack.visible = pose.isEating
  rig.lids.visible = pose.lids > 0.5
  rig.eyes.visible = !rig.lids.visible

  rig.shadow.scale.set(1.02 + sprawl * 0.1, 1.2 + sprawl * 0.1, 1)
  rig.shadow.position.set(0.02, 0.012, -BACK + 0.01)
  const nose = 0.35 + headOut(pose.neck)
  const aim = pose.headYaw * 0.7
  rig.headShadow.scale.set(0.34, 0.42, 1)
  rig.headShadow.position.set(Math.sin(aim) * nose, 0.008, -BACK + Math.cos(aim) * nose)
}
