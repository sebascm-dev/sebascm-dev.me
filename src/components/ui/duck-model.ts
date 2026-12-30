// Modelo voxel 3D de pato blanco optimizado para vista cenital (74°) y contrato DuckRig
// reutilizable directamente con un .glb exportado desde Blender.
// Si exportas un .glb desde Blender con los nodos (`body`, `head`, `beak_lower`, `wing_L`, `wing_R`,
// `tail`, `foot_L`, `foot_R`), basta devolver un DuckRig para conectarlo al mismo controlador.

import type * as THREE from 'three'
import type { DuckPose } from './duck-ai'
import type { DuckThree } from './duck-three'

/** Ala abierta en dos tramos: el brazo gira en el hombro y la mano, en la muñeca */
export interface WingFan {
  root: THREE.Group
  arm: THREE.Group
  hand: THREE.Group
}

export interface DuckRig {
  root: THREE.Group
  body: THREE.Group
  /** Tronco sin alas, cuello, cola ni patas: se achata al echarse sin deformar lo demás */
  torso: THREE.Group
  /** Plumón que rebosa por los lados al echarse; oculto de pie */
  fluff: THREE.Group
  /** Base del cuello: lo gira `preen`; la cabeza gira aparte con headYaw y headPitch */
  neck: THREE.Group
  head: THREE.Group
  beakLower: THREE.Group
  /** Ojos abiertos y párpados: se ve uno u otro según `sleep` */
  eyes: THREE.Group
  lids: THREE.Group
  wingL: THREE.Group
  wingR: THREE.Group
  /** Alas desplegadas, plegadas dentro del cuerpo y ocultas mientras `wingSpread` es 0 */
  wingFanL: WingFan
  wingFanR: WingFan
  tail: THREE.Group
  footL: THREE.Group
  footR: THREE.Group
  shadow: THREE.Mesh
  shadowMat: THREE.MeshBasicMaterial
  /** Posiciones de pie de las piezas que se mueven al echarse o acicalarse */
  rest: { neckY: number; neckZ: number; wingX: number; wingY: number; tailY: number }
  dispose: () => void
}

/** Escala global del pato dentro de su lienzo local pixel-art (56×56 → 112×112 px) */
export const DUCK_WORLD_SCALE = 0.72

/** Utilidades comunes de los modelos voxel: materiales recortados por el agua (si nadan), cajas y limpieza */
export function createVoxelKit(three: DuckThree, waterClipPlane?: THREE.Plane) {
  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  const voxelMat = (color: number) =>
    trackMat(
      new three.MeshLambertMaterial({
        color,
        flatShading: true,
        clippingPlanes: waterClipPlane ? [waterClipPlane] : null,
      })
    )

  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new three.Mesh(trackGeo(new three.BoxGeometry(w, h, d)), mat)
    mesh.position.set(x, y, z)
    return mesh
  }

  /**
   * Ala desplegable de lado `side`. Cuelga del ala plegada para que el aleteo también la mueva.
   * El borde de ataque queda delante (+Z) y las plumas, detrás, con las primarias en abanico.
   */
  const createWingFan = (
    wing: THREE.Group,
    side: 1 | -1,
    size: { arm: number; hand: number; chord: number; shoulderZ: number },
    mats: { edge: THREE.Material; covert: THREE.Material; quill: THREE.Material }
  ): WingFan => {
    const { arm: armLength, hand: handLength, chord } = size
    const root = new three.Group()
    root.name = `${wing.name}_fan`
    root.position.set(0, 0.02, size.shoulderZ)
    root.visible = false
    wing.add(root)

    const arm = new three.Group()
    root.add(arm)
    arm.add(box(armLength, 0.08, chord * 0.55, mats.covert, (side * armLength) / 2, 0, -chord * 0.2))
    arm.add(box(armLength, 0.05, chord * 0.55, mats.quill, (side * armLength) / 2, -0.02, -chord * 0.62))
    arm.add(box(armLength, 0.06, chord * 0.2, mats.edge, (side * armLength) / 2, 0.04, 0.02))

    const hand = new three.Group()
    hand.position.set(side * armLength * 0.94, 0, 0)
    arm.add(hand)
    hand.add(box(handLength * 0.62, 0.07, chord * 0.5, mats.covert, side * handLength * 0.31, 0, -chord * 0.17))
    hand.add(box(handLength * 0.7, 0.06, chord * 0.18, mats.edge, side * handLength * 0.35, 0.04, 0.02))
    // Primarias: cada pluma, más corta y más vuelta hacia atrás, deja un hueco con la anterior
    for (let i = 0; i < 4; i++) {
      const feather = new three.Group()
      const length = handLength * (1 - i * 0.1)
      feather.rotation.y = side * (0.04 + i * 0.36)
      feather.position.set(0, -0.01 - i * 0.012, -chord * (0.04 + i * 0.1))
      feather.add(box(length, 0.05, chord * 0.22, mats.quill, (side * length) / 2, 0, 0))
      hand.add(feather)
    }
    return { root, arm, hand }
  }

  const dispose = () => {
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
  }

  return { trackGeo, trackMat, voxelMat, box, createWingFan, dispose }
}

/**
 * Crea un pato blanco voxel 3D legible desde vista cenital tanto sobre el fondo oscuro
 * como sobre el agua del estanque: plumaje blanco luminoso, alas gris perla para contraste,
 * pico y patitas palmeadas naranjas que asoman al caminar y se sumergen bajo el plano y=0 al nadar.
 */
export function createVoxelDuck(three: DuckThree, waterClipPlane: THREE.Plane): DuckRig {
  const { trackGeo, trackMat, voxelMat, box, createWingFan, dispose } = createVoxelKit(three, waterClipPlane)

  const bodyMat = voxelMat(0xffffff)          // Blanco nieve puro principal
  const highlightMat = voxelMat(0xffffff)     // Blanco brillante en lomo y coronilla
  const wingMat = voxelMat(0xe2e8f0)          // Blanco perlado suave para contraste cenital de alas
  const wingHighlightMat = voxelMat(0xf8fafc) // Borde luminoso del ala
  const shadeMat = voxelMat(0xd5dee8)         // Sombra ventral suave bajo el cuerpo
  const quillMat = voxelMat(0xb4c2d3)         // Plumas de vuelo, solo visibles con las alas abiertas
  const beakMat = voxelMat(0xf97316)          // Pico naranja vivo
  const beakTipMat = voxelMat(0xea580c)       // Punta del pico y detalles
  const footMat = voxelMat(0xf97316)          // Patitas palmeadas naranjas
  const eyeMat = voxelMat(0x11161f)           // Ojo oscuro nítido sobre blanco
  const gleamMat = voxelMat(0xffffff)         // Brillo del ojo
  const lidMat = voxelMat(0x64748b)           // Párpado cerrado

  const root = new three.Group()
  root.name = 'duck_root'
  root.scale.setScalar(DUCK_WORLD_SCALE)

  // Sombra translúcida pegada al suelo/agua (sin recorte; se separa y suaviza al agarrarlo)
  const shadowMat = trackMat(
    new three.MeshBasicMaterial({
      color: 0x041824,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  )
  const shadow = new three.Mesh(trackGeo(new three.CircleGeometry(0.74, 18)), shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.95, 1.22, 1)
  shadow.position.y = 0.01
  root.add(shadow)

  // Cuerpo flotando/caminando
  const body = new three.Group()
  body.name = 'body'
  body.position.set(0, 0.28, 0)
  root.add(body)

  // Tronco principal + lomo superior luminoso
  const torso = new three.Group()
  torso.name = 'torso'
  body.add(torso)
  torso.add(box(0.88, 0.50, 1.12, bodyMat, 0, 0.06, -0.04))
  torso.add(box(0.70, 0.14, 0.88, highlightMat, 0, 0.34, -0.04))
  // Panza inferior (queda bajo el agua al nadar y visible si se inclina o al levantarlo)
  torso.add(box(0.76, 0.22, 0.96, shadeMat, 0, -0.21, -0.04))

  // Plumón que se esparce por el suelo al echarse: dos cajas cruzadas para que quede redondeado
  const fluff = new three.Group()
  fluff.name = 'fluff'
  fluff.visible = false
  fluff.add(box(1.56, 0.18, 0.80, wingMat, 0, -0.06, -0.12))
  fluff.add(box(1.26, 0.18, 1.26, wingMat, 0, -0.06, -0.12))
  body.add(fluff)

  // Patitas palmeadas naranjas (visibles al andar y pataleando al agarrarlo; ocultas bajo y=0 en el agua)
  const footL = new three.Group()
  footL.name = 'foot_L'
  footL.position.set(0.28, -0.32, 0.08)
  footL.add(box(0.11, 0.18, 0.11, beakTipMat, 0, 0.05, -0.04))
  footL.add(box(0.26, 0.08, 0.36, footMat, 0.04, -0.04, 0.10))
  body.add(footL)

  const footR = new three.Group()
  footR.name = 'foot_R'
  footR.position.set(-0.28, -0.32, 0.08)
  footR.add(box(0.11, 0.18, 0.11, beakTipMat, 0, 0.05, -0.04))
  footR.add(box(0.26, 0.08, 0.36, footMat, -0.04, -0.04, 0.10))
  body.add(footR)

  // Alas laterales bien perfiladas desde vista cenital
  const wingL = new three.Group()
  wingL.name = 'wing_L'
  wingL.position.set(0.44, 0.18, -0.08)
  wingL.add(box(0.18, 0.28, 0.74, wingMat, 0.07, -0.05, 0))
  wingL.add(box(0.12, 0.12, 0.50, wingHighlightMat, 0.12, 0.06, -0.04))
  body.add(wingL)

  const wingR = new three.Group()
  wingR.name = 'wing_R'
  wingR.position.set(-0.44, 0.18, -0.08)
  wingR.add(box(0.18, 0.28, 0.74, wingMat, -0.07, -0.05, 0))
  wingR.add(box(0.12, 0.12, 0.50, wingHighlightMat, -0.12, 0.06, -0.04))
  body.add(wingR)

  const fanSize = { arm: 0.5, hand: 0.62, chord: 0.52, shoulderZ: 0.24 }
  const fanMats = { edge: wingHighlightMat, covert: wingMat, quill: quillMat }
  const wingFanL = createWingFan(wingL, 1, fanSize, fanMats)
  const wingFanR = createWingFan(wingR, -1, fanSize, fanMats)

  // Colita respingona hacia atrás (-Z)
  const tail = new three.Group()
  tail.name = 'tail'
  tail.position.set(0, 0.24, -0.56)
  tail.add(box(0.40, 0.24, 0.32, wingMat, 0, 0.08, -0.10))
  tail.add(box(0.24, 0.22, 0.22, highlightMat, 0, 0.22, -0.18))
  body.add(tail)

  // Cuello y cabeza pivotados para mirar hacia el cursor
  const neck = new three.Group()
  neck.name = 'neck'
  neck.position.set(0, 0.34, 0.38)
  body.add(neck)
  const head = new three.Group()
  head.name = 'head'
  neck.add(head)

  head.add(box(0.46, 0.22, 0.44, bodyMat, 0, 0.05, 0))
  head.add(box(0.66, 0.54, 0.62, bodyMat, 0, 0.36, 0.04))
  // Coronilla blanca + mechón superior
  head.add(box(0.48, 0.10, 0.46, highlightMat, 0, 0.64, 0.02))
  head.add(box(0.16, 0.14, 0.22, highlightMat, 0, 0.72, -0.02))

  // Ojos colocados en la zona alta-lateral para que se vean nítidos en vista cenital
  const eyes = new three.Group()
  eyes.name = 'eyes'
  const lids = new three.Group()
  lids.name = 'lids'
  lids.visible = false
  for (const side of [1, -1]) {
    eyes.add(box(0.12, 0.14, 0.15, eyeMat, 0.30 * side, 0.48, 0.18))
    eyes.add(box(0.05, 0.06, 0.06, gleamMat, 0.33 * side, 0.53, 0.22))
    // Cerrado: una raya fina a lo largo de la cabeza
    lids.add(box(0.05, 0.05, 0.22, lidMat, 0.29 * side, 0.63, 0.16))
  }
  head.add(eyes, lids)

  // Pico superior prominente hacia +Z
  head.add(box(0.42, 0.12, 0.42, beakMat, 0, 0.33, 0.50))
  head.add(box(0.30, 0.06, 0.14, beakTipMat, 0, 0.37, 0.62))

  // Pico inferior articulado para el «cuac»
  const beakLower = new three.Group()
  beakLower.name = 'beak_lower'
  beakLower.position.set(0, 0.25, 0.33)
  beakLower.add(box(0.36, 0.09, 0.34, beakTipMat, 0, -0.03, 0.16))
  head.add(beakLower)

  return {
    root,
    body,
    torso,
    fluff,
    neck,
    head,
    beakLower,
    eyes,
    lids,
    wingL,
    wingR,
    wingFanL,
    wingFanR,
    tail,
    footL,
    footR,
    shadow,
    shadowMat,
    rest: { neckY: 0.34, neckZ: 0.38, wingX: 0.44, wingY: 0.18, tailY: 0.24 },
    dispose,
  }
}

/**
 * Crea un patito amarillo voxel con el mismo rig que la madre, de modo que applyDuckPose lo anima
 * sin cambios. Proporciones de cría: cabeza casi tan ancha como el cuerpo, tronco corto y redondeado,
 * alitas mínimas y pico pequeño. Está modelado en las mismas unidades que la madre: el tamaño en
 * pantalla lo decide quien lo use con `rig.root.scale` después de aplicar la pose.
 */
export function createVoxelDuckling(three: DuckThree, waterClipPlane: THREE.Plane): DuckRig {
  const { trackGeo, trackMat, voxelMat, box, createWingFan, dispose } = createVoxelKit(three, waterClipPlane)

  const downMat = voxelMat(0xfbc52d)      // Plumón amarillo principal
  const highlightMat = voxelMat(0xfdda55) // Lomo, coronilla y mechón iluminados
  const wingMat = voxelMat(0xe9a31c)      // Alitas y colita, algo más tostadas para que contrasten
  const shadeMat = voxelMat(0xd99a1f)     // Panza en sombra
  const quillMat = voxelMat(0xd18a17)     // Plumitas, solo visibles con las alas abiertas
  const beakMat = voxelMat(0xf97316)      // Mismos naranjas que la madre
  const beakTipMat = voxelMat(0xea580c)
  const eyeMat = voxelMat(0x11161f)
  const gleamMat = voxelMat(0xffffff)
  const lidMat = voxelMat(0x8a5a12)       // Párpado cerrado

  const root = new three.Group()
  root.name = 'duckling_root'
  root.scale.setScalar(DUCK_WORLD_SCALE)

  const shadowMat = trackMat(
    new three.MeshBasicMaterial({
      color: 0x041824,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  )
  // Radio menor que el de la madre: applyDuckPose fija la escala de la sombra, no su geometría
  const shadow = new three.Mesh(trackGeo(new three.CircleGeometry(0.56, 18)), shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.scale.set(0.95, 1.22, 1)
  shadow.position.y = 0.01
  root.add(shadow)

  const body = new three.Group()
  body.name = 'body'
  body.position.set(0, 0.28, 0)
  root.add(body)

  // Tronco en cruz: dos cajas cruzadas redondean las esquinas vistas desde arriba
  const torso = new three.Group()
  torso.name = 'torso'
  body.add(torso)
  torso.add(box(0.74, 0.40, 0.60, downMat, 0, 0.02, -0.08))
  torso.add(box(0.56, 0.40, 0.80, downMat, 0, 0.02, -0.08))
  torso.add(box(0.48, 0.10, 0.56, highlightMat, 0, 0.25, -0.12))
  torso.add(box(0.54, 0.16, 0.62, shadeMat, 0, -0.22, -0.08))

  // Plumón que se esparce por el suelo al echarse
  const fluff = new three.Group()
  fluff.name = 'fluff'
  fluff.visible = false
  fluff.add(box(1.24, 0.16, 0.60, wingMat, 0, -0.06, -0.12))
  fluff.add(box(0.98, 0.16, 0.92, wingMat, 0, -0.06, -0.12))
  body.add(fluff)

  // Patitas palmeadas: applyDuckPose las coloca en x = ±0.28, bajo el borde del tronco
  const createFoot = (name: string, side: 1 | -1) => {
    const foot = new three.Group()
    foot.name = name
    foot.position.set(0.28 * side, -0.32, 0.08)
    foot.add(box(0.09, 0.16, 0.09, beakTipMat, 0, 0.05, -0.04))
    foot.add(box(0.20, 0.07, 0.28, beakMat, 0.02 * side, -0.04, 0.07))
    body.add(foot)
    return foot
  }
  const footL = createFoot('foot_L', 1)
  const footR = createFoot('foot_R', -1)

  // Alitas cortas pegadas al costado
  const createWing = (name: string, side: 1 | -1) => {
    const wing = new three.Group()
    wing.name = name
    wing.position.set(0.36 * side, 0.12, -0.14)
    wing.add(box(0.13, 0.20, 0.36, wingMat, 0.05 * side, -0.04, 0))
    wing.add(box(0.08, 0.08, 0.20, highlightMat, 0.07 * side, 0.05, 0.02))
    body.add(wing)
    return wing
  }
  const wingL = createWing('wing_L', 1)
  const wingR = createWing('wing_R', -1)

  const fanSize = { arm: 0.3, hand: 0.36, chord: 0.4, shoulderZ: 0.12 }
  const fanMats = { edge: highlightMat, covert: wingMat, quill: quillMat }
  const wingFanL = createWingFan(wingL, 1, fanSize, fanMats)
  const wingFanR = createWingFan(wingR, -1, fanSize, fanMats)

  // Colita: apenas un botón de plumón
  const tail = new three.Group()
  tail.name = 'tail'
  tail.position.set(0, 0.14, -0.46)
  tail.add(box(0.24, 0.16, 0.18, wingMat, 0, 0.04, -0.06))
  tail.add(box(0.14, 0.12, 0.12, highlightMat, 0, 0.13, -0.08))
  body.add(tail)

  // Cabeza grande, casi sin cuello, también en cruz para redondearla
  const neck = new three.Group()
  neck.name = 'neck'
  neck.position.set(0, 0.22, 0.24)
  body.add(neck)
  const head = new three.Group()
  head.name = 'head'
  neck.add(head)

  head.add(box(0.72, 0.50, 0.54, downMat, 0, 0.30, 0.04))
  head.add(box(0.58, 0.54, 0.68, downMat, 0, 0.30, 0.04))
  head.add(box(0.48, 0.10, 0.46, highlightMat, 0, 0.60, 0.02))
  // Mechón despeinado de cría
  head.add(box(0.12, 0.08, 0.14, highlightMat, 0, 0.67, -0.08))

  // Ojos asomando por encima de la coronilla: a este tamaño, en el costado no se verían desde arriba
  const eyes = new three.Group()
  eyes.name = 'eyes'
  const lids = new three.Group()
  lids.name = 'lids'
  lids.visible = false
  for (const side of [1, -1]) {
    eyes.add(box(0.13, 0.15, 0.15, eyeMat, 0.275 * side, 0.52, 0.18))
    eyes.add(box(0.05, 0.05, 0.05, gleamMat, 0.31 * side, 0.58, 0.14))
    lids.add(box(0.05, 0.05, 0.22, lidMat, 0.26 * side, 0.58, 0.16))
  }
  head.add(eyes, lids)

  // Pico corto y ancho hacia +Z
  head.add(box(0.34, 0.11, 0.30, beakMat, 0, 0.28, 0.50))
  head.add(box(0.24, 0.05, 0.10, beakTipMat, 0, 0.32, 0.60))

  const beakLower = new three.Group()
  beakLower.name = 'beak_lower'
  beakLower.position.set(0, 0.21, 0.36)
  beakLower.add(box(0.27, 0.08, 0.22, beakTipMat, 0, -0.03, 0.10))
  head.add(beakLower)

  return {
    root,
    body,
    torso,
    fluff,
    neck,
    head,
    beakLower,
    eyes,
    lids,
    wingL,
    wingR,
    wingFanL,
    wingFanR,
    tail,
    footL,
    footR,
    shadow,
    shadowMat,
    rest: { neckY: 0.22, neckZ: 0.24, wingX: 0.36, wingY: 0.12, tailY: 0.14 },
    dispose,
  }
}

/** Coloca una pata según su paso; al echarse se recoge hacia dentro hasta quedar dentro del tronco */
function poseFoot(foot: THREE.Group, side: 1 | -1, step: number, landVis: number, lift: number, sit: number) {
  const tuck = 1 - sit
  foot.visible = sit < 0.999
  foot.position.set(
    side * ((0.28 + Math.max(0, step) * 0.09 * landVis) * tuck + 0.16 * sit),
    (-0.31 + Math.max(0, step) * 0.08 - lift * 0.07) * tuck,
    (0.10 + step * 0.26) * tuck - 0.12 * sit
  )
  foot.rotation.x = (-step * 0.55 + lift * 0.35) * tuck
}

/**
 * Despliega un ala: a 0 está recogida hacia atrás, escondida dentro del cuerpo; a 1, extendida
 * hacia fuera con el brazo algo adelantado y la mano caída hacia atrás.
 */
function poseWingFan(fan: WingFan, side: 1 | -1, spread: number) {
  fan.root.visible = spread > 0.001
  fan.root.scale.setScalar(0.4 + spread * 0.6)
  fan.arm.rotation.y = side * (Math.PI / 2 - spread * (Math.PI / 2 + 0.24))
  fan.hand.rotation.y = side * spread * 0.42
}

/** Aplica la pose calculada por DuckController al rig 3D centrado en su lienzo local */
export function applyDuckPose(rig: DuckRig, pose: DuckPose) {
  const { rest } = rig
  const sit = pose.sit ?? 0
  const sleep = pose.sleep ?? 0
  const awake = 1 - sleep
  // Dormido no se acicala: el cuello ya está vuelto hacia el lomo
  const preen = (pose.preen ?? 0) * awake
  const preenAmount = Math.abs(preen)
  // En el aire las alas se recogen un poco: al agrandarse el pato se saldrían de su lienzo
  const spread = (pose.wingSpread ?? 0) * (1 - pose.lift * 0.35)

  // Al levantar el pato (grab) aumentamos ligeramente su escala para simular cercanía a la cámara cenital
  const liftScale = 1 + pose.lift * 0.24
  rig.root.scale.setScalar(DUCK_WORLD_SCALE * liftScale)
  rig.root.rotation.y = pose.heading

  // En tierra se apoya sobre las patas (y=0.34); en el agua flota más hundido (y=0.22)
  const baseBodyY = 0.34 - pose.waterBlend * 0.12
  // Echada, la panza toca el suelo; en el agua ya va hundida y apenas baja más
  const sitDrop = sit * (0.12 - pose.waterBlend * 0.08)
  rig.body.position.y = baseBodyY + pose.bobY + pose.lift * 0.42 - sitDrop
  // Pequeño desplazamiento hacia el fondo (-Z en pantalla = arriba) al agarrarlo para separarlo de su sombra
  rig.body.position.z = -pose.lift * 0.22
  rig.body.rotation.x = pose.bodyPitch
  rig.body.rotation.z = pose.bodyRoll

  // Echada: tronco más chato y ancho, con el plumón rebosando alrededor
  rig.torso.scale.set(1 + sit * 0.18, 1 - sit * 0.22, 1 - sit * 0.04)
  rig.fluff.visible = sit > 0.001
  rig.fluff.scale.set(0.55 + sit * 0.45, 1, 0.7 + sit * 0.3)

  // Acicalándose, el cuello baja, se arrima al costado y se vuelve hasta hundir el pico en el ala
  // Dormido, la cabeza se echa atrás y se vuelve hasta apoyar el pico entre las plumas del lomo
  rig.neck.position.set(
    preen * 0.16 + sleep * 0.04,
    rest.neckY - sit * 0.12 - preenAmount * 0.1 - sleep * 0.05,
    rest.neckZ - sit * 0.16 * (1 - preenAmount) - preenAmount * 0.04 - sleep * 0.2
  )
  rig.neck.rotation.set(preenAmount * 0.42 + sleep * 0.3, preen * 2.2 + sleep * 2.7, 0, 'YXZ')

  rig.head.rotation.y = pose.headYaw * awake
  rig.head.rotation.x = pose.headPitch * awake
  rig.eyes.visible = sleep < 0.5
  rig.lids.visible = !rig.eyes.visible

  rig.beakLower.rotation.x = pose.beakOpen * 0.55 * awake
  // El ala que se acicala se despega un poco del cuerpo
  const wingY = rest.wingY - sit * 0.05
  rig.wingL.position.set(rest.wingX + sit * 0.08, wingY, rig.wingL.position.z)
  rig.wingR.position.set(-rest.wingX - sit * 0.08, wingY, rig.wingR.position.z)
  rig.wingL.rotation.z = Math.abs(pose.wingFlap) * 0.72 + Math.max(0, preen) * 0.2
  rig.wingR.rotation.z = -Math.abs(pose.wingFlap) * 0.72 - Math.max(0, -preen) * 0.2
  poseWingFan(rig.wingFanL, 1, spread)
  poseWingFan(rig.wingFanR, -1, spread)
  rig.tail.position.y = rest.tailY - sit * 0.08
  rig.tail.rotation.y = pose.tailWag * 0.45

  // Animación de patas: paso alterno al caminar en tierra, pataleo rápido colgando al agarrarlo
  const landVis = 1 - pose.waterBlend * 0.75
  poseFoot(rig.footL, 1, pose.footStepL, landVis, pose.lift, sit)
  poseFoot(rig.footR, -1, pose.footStepR, landVis, pose.lift, sit)

  // Sombra en el suelo/agua: gira con el pato en el plano XZ pero queda fija abajo al agarrarlo
  const shScale = pose.shadowScale * (1 - pose.lift * 0.24)
  rig.shadow.scale.set(0.95 * shScale, 1.22 * shScale, 1)
  rig.shadow.position.set(0, 0.01, pose.lift * 0.34)
  // Más marcada en el agua turquesa, ligeramente más sutil al despegar
  rig.shadowMat.opacity = (0.34 + pose.waterBlend * 0.14) * (1 - pose.lift * 0.45)
}
