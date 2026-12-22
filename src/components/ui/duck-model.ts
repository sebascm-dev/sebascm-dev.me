// Modelo voxel 3D del pato optimizado para vista cenital (74°) y contrato DuckRig
// reutilizable directamente con un .glb exportado desde Blender.
// Si exportas un .glb desde Blender con los nodos (`body`, `head`, `beak_lower`, `wing_L`, `wing_R`, `tail`),
// basta devolver un DuckRig para conectarlo al mismo controlador de nado, mirada, ondas y plano de recorte.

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
  shadow: THREE.Mesh
  dispose: () => void
}

/** Escala global del pato dentro del mundo 10×8 del estanque */
export const DUCK_WORLD_SCALE = 0.72

/**
 * Crea un pato voxel 3D legible desde vista cenital: pico naranja proyectado hacia delante,
 * ojos visibles desde arriba, alas laterales marcadas y sombra pegada al plano del agua.
 * Todos los materiales comparten `waterClipPlane` (y >= 0) para sumergirse limpiamente al bucear.
 */
export function createVoxelDuck(three: typeof THREE, waterClipPlane: THREE.Plane): DuckRig {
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

  const bodyMat = voxelMat(0xf7d354)      // Amarillo dorado cálido
  const highlightMat = voxelMat(0xfef0a5) // Crema luminoso en lomo y coronilla
  const wingMat = voxelMat(0xe2ae2d)      // Ocre cálido para contraste cenital de alas
  const beakMat = voxelMat(0xf97316)      // Pico naranja vivo
  const beakTipMat = voxelMat(0xea580c)   // Punta del pico ligeramente más oscura
  const eyeMat = voxelMat(0x11161f)       // Ojo oscuro
  const gleamMat = voxelMat(0xffffff)     // Brillo en el ojo

  const box = (w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new three.Mesh(trackGeo(new three.BoxGeometry(w, h, d)), mat)
    mesh.position.set(x, y, z)
    return mesh
  }

  const root = new three.Group()
  root.name = 'duck_root'
  root.scale.setScalar(DUCK_WORLD_SCALE)

  // Sombra translúcida pegada a la superficie del agua (y = 0.01, sin recorte)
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

  // Cuerpo flotando semi-sumergido en y = 0
  const body = new three.Group()
  body.name = 'body'
  body.position.set(0, 0.22, 0)
  root.add(body)

  // Tronco principal + lomo superior luminoso (muy legible desde arriba)
  body.add(box(0.88, 0.50, 1.12, bodyMat, 0, 0.06, -0.04))
  body.add(box(0.70, 0.14, 0.88, highlightMat, 0, 0.34, -0.04))
  // Panza sumergida (aparece si se inclina o al zambullirse)
  body.add(box(0.76, 0.24, 0.96, wingMat, 0, -0.22, -0.04))

  // Alas laterales bien perfiladas desde vista cenital
  const wingL = new three.Group()
  wingL.name = 'wing_L'
  wingL.position.set(0.44, 0.18, -0.08)
  wingL.add(box(0.18, 0.28, 0.74, wingMat, 0.07, -0.05, 0))
  wingL.add(box(0.12, 0.12, 0.50, highlightMat, 0.12, 0.06, -0.04))
  body.add(wingL)

  const wingR = new three.Group()
  wingR.name = 'wing_R'
  wingR.position.set(-0.44, 0.18, -0.08)
  wingR.add(box(0.18, 0.28, 0.74, wingMat, -0.07, -0.05, 0))
  wingR.add(box(0.12, 0.12, 0.50, highlightMat, -0.12, 0.06, -0.04))
  body.add(wingR)

  // Colita respingona hacia atrás (-Z) — protagonista al zambullirse
  const tail = new three.Group()
  tail.name = 'tail'
  tail.position.set(0, 0.24, -0.56)
  tail.add(box(0.40, 0.24, 0.32, bodyMat, 0, 0.08, -0.10))
  tail.add(box(0.24, 0.22, 0.22, highlightMat, 0, 0.22, -0.18))
  body.add(tail)

  // Cuello y cabeza pivotados para mirar hacia el cursor
  const head = new three.Group()
  head.name = 'head'
  head.position.set(0, 0.34, 0.38)
  body.add(head)

  head.add(box(0.46, 0.22, 0.44, bodyMat, 0, 0.05, 0))
  head.add(box(0.66, 0.54, 0.62, bodyMat, 0, 0.36, 0.04))
  // Coronilla clara + mechón visible desde arriba
  head.add(box(0.48, 0.10, 0.46, highlightMat, 0, 0.64, 0.02))
  head.add(box(0.16, 0.14, 0.22, highlightMat, 0, 0.72, -0.02))

  // Ojos colocados en la zona alta-lateral para que se vean nítidos en vista cenital
  head.add(box(0.11, 0.14, 0.15, eyeMat, 0.30, 0.48, 0.18))
  head.add(box(0.06, 0.06, 0.06, gleamMat, 0.33, 0.53, 0.22))
  head.add(box(0.11, 0.14, 0.15, eyeMat, -0.30, 0.48, 0.18))
  head.add(box(0.06, 0.06, 0.06, gleamMat, -0.33, 0.53, 0.22))

  // Pico superior prominente hacia +Z (reconocible al instante desde arriba)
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
    shadow,
    dispose: () => {
      for (const g of geometries) g.dispose()
      for (const m of materials) m.dispose()
    },
  }
}

/** Aplica la pose calculada por DuckController al rig 3D en cada frame */
export function applyDuckPose(rig: DuckRig, pose: DuckPose, worldW: number, worldH: number) {
  rig.root.position.x = (pose.u - 0.5) * worldW
  rig.root.position.z = (pose.v - 0.5) * worldH
  rig.root.rotation.y = pose.heading

  rig.body.position.y = 0.22 + pose.bobY
  rig.body.rotation.x = pose.bodyPitch
  rig.body.rotation.z = pose.bodyRoll

  rig.head.rotation.y = pose.headYaw
  rig.head.rotation.x = pose.headPitch

  rig.beakLower.rotation.x = pose.beakOpen * 0.55
  rig.wingL.rotation.z = Math.abs(pose.wingFlap) * 0.65
  rig.wingR.rotation.z = -Math.abs(pose.wingFlap) * 0.65
  rig.tail.rotation.y = pose.tailWag * 0.45

  rig.shadow.scale.set(0.95 * pose.shadowScale, 1.22 * pose.shadowScale, 1)
}
