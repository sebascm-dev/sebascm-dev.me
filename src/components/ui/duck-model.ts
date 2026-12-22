// Modelo voxel 3D de pato blanco optimizado para vista cenital (74°) y contrato DuckRig
// reutilizable directamente con un .glb exportado desde Blender.
// Si exportas un .glb desde Blender con los nodos (`body`, `head`, `beak_lower`, `wing_L`, `wing_R`,
// `tail`, `foot_L`, `foot_R`), basta devolver un DuckRig para conectarlo al mismo controlador.

import type * as THREE from 'three'
import type { DuckPose } from './duck-ai'

export interface DuckRig {
  root: THREE.Group
  body: THREE.Group
  head: THREE.Group
  beakLower: THREE.Group
  wingL: THREE.Group
  wingR: THREE.Group
  tail: THREE.Group
  footL: THREE.Group
  footR: THREE.Group
  shadow: THREE.Mesh
  shadowMat: THREE.MeshBasicMaterial
  dispose: () => void
}

/** Escala global del pato dentro de su lienzo local pixel-art (56×56 → 112×112 px) */
export const DUCK_WORLD_SCALE = 0.72

/** Utilidades comunes de los modelos voxel: materiales recortados por el agua, cajas y limpieza */
function createVoxelKit(three: typeof THREE, waterClipPlane: THREE.Plane) {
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
        clippingPlanes: [waterClipPlane],
      })
    )

  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new three.Mesh(trackGeo(new three.BoxGeometry(w, h, d)), mat)
    mesh.position.set(x, y, z)
    return mesh
  }

  const dispose = () => {
    for (const g of geometries) g.dispose()
    for (const m of materials) m.dispose()
  }

  return { trackGeo, trackMat, voxelMat, box, dispose }
}

/**
 * Crea un pato blanco voxel 3D legible desde vista cenital tanto sobre el fondo oscuro
 * como sobre el agua del estanque: plumaje blanco luminoso, alas gris perla para contraste,
 * pico y patitas palmeadas naranjas que asoman al caminar y se sumergen bajo el plano y=0 al nadar.
 */
export function createVoxelDuck(three: typeof THREE, waterClipPlane: THREE.Plane): DuckRig {
  const { trackGeo, trackMat, voxelMat, box, dispose } = createVoxelKit(three, waterClipPlane)

  const bodyMat = voxelMat(0xffffff)          // Blanco nieve puro principal
  const highlightMat = voxelMat(0xffffff)     // Blanco brillante en lomo y coronilla
  const wingMat = voxelMat(0xe2e8f0)          // Blanco perlado suave para contraste cenital de alas
  const wingHighlightMat = voxelMat(0xf8fafc) // Borde luminoso del ala
  const shadeMat = voxelMat(0xd5dee8)         // Sombra ventral suave bajo el cuerpo
  const beakMat = voxelMat(0xf97316)          // Pico naranja vivo
  const beakTipMat = voxelMat(0xea580c)       // Punta del pico y detalles
  const footMat = voxelMat(0xf97316)          // Patitas palmeadas naranjas
  const eyeMat = voxelMat(0x11161f)           // Ojo oscuro nítido sobre blanco
  const gleamMat = voxelMat(0xffffff)         // Brillo del ojo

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
  body.add(box(0.88, 0.50, 1.12, bodyMat, 0, 0.06, -0.04))
  body.add(box(0.70, 0.14, 0.88, highlightMat, 0, 0.34, -0.04))
  // Panza inferior (queda bajo el agua al nadar y visible si se inclina o al levantarlo)
  body.add(box(0.76, 0.22, 0.96, shadeMat, 0, -0.21, -0.04))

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

  // Colita respingona hacia atrás (-Z)
  const tail = new three.Group()
  tail.name = 'tail'
  tail.position.set(0, 0.24, -0.56)
  tail.add(box(0.40, 0.24, 0.32, wingMat, 0, 0.08, -0.10))
  tail.add(box(0.24, 0.22, 0.22, highlightMat, 0, 0.22, -0.18))
  body.add(tail)

  // Cuello y cabeza pivotados para mirar hacia el cursor
  const head = new three.Group()
  head.name = 'head'
  head.position.set(0, 0.34, 0.38)
  body.add(head)

  head.add(box(0.46, 0.22, 0.44, bodyMat, 0, 0.05, 0))
  head.add(box(0.66, 0.54, 0.62, bodyMat, 0, 0.36, 0.04))
  // Coronilla blanca + mechón superior
  head.add(box(0.48, 0.10, 0.46, highlightMat, 0, 0.64, 0.02))
  head.add(box(0.16, 0.14, 0.22, highlightMat, 0, 0.72, -0.02))

  // Ojos colocados en la zona alta-lateral para que se vean nítidos en vista cenital
  head.add(box(0.12, 0.14, 0.15, eyeMat, 0.30, 0.48, 0.18))
  head.add(box(0.05, 0.06, 0.06, gleamMat, 0.33, 0.53, 0.22))
  head.add(box(0.12, 0.14, 0.15, eyeMat, -0.30, 0.48, 0.18))
  head.add(box(0.05, 0.06, 0.06, gleamMat, -0.33, 0.53, 0.22))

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
    head,
    beakLower,
    wingL,
    wingR,
    tail,
    footL,
    footR,
    shadow,
    shadowMat,
    dispose,
  }
}

/**
 * Crea un patito amarillo voxel con el mismo rig que la madre, de modo que applyDuckPose lo anima
 * sin cambios. Proporciones de cría: cabeza casi tan ancha como el cuerpo, tronco corto y redondeado,
 * alitas mínimas y pico pequeño. Está modelado en las mismas unidades que la madre: el tamaño en
 * pantalla lo decide quien lo use con `rig.root.scale` después de aplicar la pose.
 */
export function createVoxelDuckling(three: typeof THREE, waterClipPlane: THREE.Plane): DuckRig {
  const { trackGeo, trackMat, voxelMat, box, dispose } = createVoxelKit(three, waterClipPlane)

  const downMat = voxelMat(0xfbc52d)      // Plumón amarillo principal
  const highlightMat = voxelMat(0xfdda55) // Lomo, coronilla y mechón iluminados
  const wingMat = voxelMat(0xe9a31c)      // Alitas y colita, algo más tostadas para que contrasten
  const shadeMat = voxelMat(0xd99a1f)     // Panza en sombra
  const beakMat = voxelMat(0xf97316)      // Mismos naranjas que la madre
  const beakTipMat = voxelMat(0xea580c)
  const eyeMat = voxelMat(0x11161f)
  const gleamMat = voxelMat(0xffffff)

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
  body.add(box(0.74, 0.40, 0.60, downMat, 0, 0.02, -0.08))
  body.add(box(0.56, 0.40, 0.80, downMat, 0, 0.02, -0.08))
  body.add(box(0.48, 0.10, 0.56, highlightMat, 0, 0.25, -0.12))
  body.add(box(0.54, 0.16, 0.62, shadeMat, 0, -0.22, -0.08))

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

  // Colita: apenas un botón de plumón
  const tail = new three.Group()
  tail.name = 'tail'
  tail.position.set(0, 0.14, -0.46)
  tail.add(box(0.24, 0.16, 0.18, wingMat, 0, 0.04, -0.06))
  tail.add(box(0.14, 0.12, 0.12, highlightMat, 0, 0.13, -0.08))
  body.add(tail)

  // Cabeza grande, casi sin cuello, también en cruz para redondearla
  const head = new three.Group()
  head.name = 'head'
  head.position.set(0, 0.22, 0.24)
  body.add(head)

  head.add(box(0.72, 0.50, 0.54, downMat, 0, 0.30, 0.04))
  head.add(box(0.58, 0.54, 0.68, downMat, 0, 0.30, 0.04))
  head.add(box(0.48, 0.10, 0.46, highlightMat, 0, 0.60, 0.02))
  // Mechón despeinado de cría
  head.add(box(0.12, 0.08, 0.14, highlightMat, 0, 0.67, -0.08))

  // Ojos asomando por encima de la coronilla: a este tamaño, en el costado no se verían desde arriba
  for (const side of [1, -1]) {
    head.add(box(0.13, 0.15, 0.15, eyeMat, 0.275 * side, 0.52, 0.18))
    head.add(box(0.05, 0.05, 0.05, gleamMat, 0.31 * side, 0.58, 0.14))
  }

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
    head,
    beakLower,
    wingL,
    wingR,
    tail,
    footL,
    footR,
    shadow,
    shadowMat,
    dispose,
  }
}

/** Aplica la pose calculada por DuckController al rig 3D centrado en su lienzo local */
export function applyDuckPose(rig: DuckRig, pose: DuckPose) {
  // Al levantar el pato (grab) aumentamos ligeramente su escala para simular cercanía a la cámara cenital
  const liftScale = 1 + pose.lift * 0.24
  rig.root.scale.setScalar(DUCK_WORLD_SCALE * liftScale)
  rig.root.rotation.y = pose.heading

  // En tierra se apoya sobre las patas (y=0.34); en el agua flota más hundido (y=0.22)
  const baseBodyY = 0.34 - pose.waterBlend * 0.12
  rig.body.position.y = baseBodyY + pose.bobY + pose.lift * 0.42
  // Pequeño desplazamiento hacia el fondo (-Z en pantalla = arriba) al agarrarlo para separarlo de su sombra
  rig.body.position.z = -pose.lift * 0.22
  rig.body.rotation.x = pose.bodyPitch
  rig.body.rotation.z = pose.bodyRoll

  rig.head.rotation.y = pose.headYaw
  rig.head.rotation.x = pose.headPitch

  rig.beakLower.rotation.x = pose.beakOpen * 0.55
  rig.wingL.rotation.z = Math.abs(pose.wingFlap) * 0.72
  rig.wingR.rotation.z = -Math.abs(pose.wingFlap) * 0.72
  rig.tail.rotation.y = pose.tailWag * 0.45

  // Animación de patas: paso alterno al caminar en tierra, pataleo rápido colgando al agarrarlo
  const landVis = 1 - pose.waterBlend * 0.75
  const stepL = pose.footStepL
  const stepR = pose.footStepR
  rig.footL.position.set(
    0.28 + Math.max(0, stepL) * 0.09 * landVis,
    -0.31 + Math.max(0, stepL) * 0.08 - pose.lift * 0.07,
    0.10 + stepL * 0.26
  )
  rig.footL.rotation.x = -stepL * 0.55 + pose.lift * 0.35

  rig.footR.position.set(
    -0.28 - Math.max(0, stepR) * 0.09 * landVis,
    -0.31 + Math.max(0, stepR) * 0.08 - pose.lift * 0.07,
    0.10 + stepR * 0.26
  )
  rig.footR.rotation.x = -stepR * 0.55 + pose.lift * 0.35

  // Sombra en el suelo/agua: gira con el pato en el plano XZ pero queda fija abajo al agarrarlo
  const shScale = pose.shadowScale * (1 - pose.lift * 0.24)
  rig.shadow.scale.set(0.95 * shScale, 1.22 * shScale, 1)
  rig.shadow.position.set(0, 0.01, pose.lift * 0.34)
  // Más marcada en el agua turquesa, ligeramente más sutil al despegar
  rig.shadowMat.opacity = (0.34 + pose.waterBlend * 0.14) * (1 - pose.lift * 0.45)
}
