import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { DuckPose } from '../duck-ai'
import { applyDuckPose, createVoxelDuck, createVoxelDuckling, type DuckRig } from '../duck-model'

const HALF_VIEW = 1.38 // mitad del lienzo local en HeroDuckLayer
const CAMERA_ELEVATION = (74 * Math.PI) / 180

const STANDING: DuckPose = {
  x: 0,
  y: 0,
  heading: 0.7,
  headYaw: 0.4,
  headPitch: 0.2,
  bodyPitch: 0.1,
  bodyRoll: 0.05,
  bobY: 0.01,
  lift: 0,
  waterBlend: 0,
  inWater: false,
  beakOpen: 0.3,
  wingFlap: 0.2,
  tailWag: 0.5,
  footStepL: 0.6,
  footStepR: -0.6,
  shadowScale: 1,
  state: 'idle' as DuckPose['state'],
}

const createPlane = () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

const isShown = (object: THREE.Object3D | null): boolean =>
  object === null || (object.visible && isShown(object.parent))

/** Matrices de todas las piezas visibles, para comparar dos poses */
function snapshot(rig: DuckRig): number[] {
  rig.root.updateMatrixWorld(true)
  const values: number[] = []
  rig.root.traverse((object) => {
    if (isShown(object)) values.push(...object.matrixWorld.elements)
  })
  return values
}

/** Mayor distancia al centro del lienzo, en unidades de cámara, sin contar la sombra */
function measureReach(rig: DuckRig): number {
  rig.root.updateMatrixWorld(true)
  const point = new THREE.Vector3()
  let reach = 0
  rig.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object === rig.shadow || !isShown(object)) return
    const position = object.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld)
      const vertical = point.z * Math.sin(CAMERA_ELEVATION) - (point.y - 0.24) * Math.cos(CAMERA_ELEVATION)
      reach = Math.max(reach, Math.abs(point.x), Math.abs(vertical))
    }
  })
  return reach
}

describe.each([
  ['madre', createVoxelDuck],
  ['cría', createVoxelDuckling],
])('poses de la %s', (_name, createRig) => {
  it('sin poses nuevas queda igual que con todas a cero, también después de usarlas', () => {
    const rig = createRig(THREE, createPlane())
    applyDuckPose(rig, STANDING)
    const standing = snapshot(rig)
    applyDuckPose(rig, { ...STANDING, sit: 1, wingSpread: 1, preen: -1 })
    expect(snapshot(rig)).not.toEqual(standing)
    applyDuckPose(rig, { ...STANDING, sit: 0, wingSpread: 0, preen: 0 })
    const restored = snapshot(rig)
    expect(restored).toHaveLength(standing.length)
    restored.forEach((value, i) => expect(value).toBeCloseTo(standing[i], 10))
  })

  it('echada baja el cuerpo y esconde las patas', () => {
    const rig = createRig(THREE, createPlane())
    applyDuckPose(rig, STANDING)
    const standingY = rig.body.position.y
    applyDuckPose(rig, { ...STANDING, sit: 1 })
    expect(rig.body.position.y).toBeLessThan(standingY)
    expect(rig.footL.visible).toBe(false)
    expect(rig.footR.visible).toBe(false)
  })

  it('se acicala el ala que indica el signo', () => {
    const rig = createRig(THREE, createPlane())
    const beakSide = (preen: number) => {
      applyDuckPose(rig, { ...STANDING, heading: 0, headYaw: 0, bodyRoll: 0, preen })
      rig.root.updateMatrixWorld(true)
      return rig.beakLower.getWorldPosition(new THREE.Vector3()).x
    }
    expect(beakSide(1)).toBeGreaterThan(0.1)
    expect(beakSide(-1)).toBeLessThan(-0.1)
  })

  it('con las alas abiertas cabe en el lienzo en cualquier dirección', () => {
    const rig = createRig(THREE, createPlane())
    for (const lift of [0, 1]) {
      for (const wingFlap of [0, 0.5, 1]) {
        for (let step = 0; step < 24; step++) {
          const heading = (step / 24) * Math.PI * 2
          applyDuckPose(rig, { ...STANDING, heading, lift, wingFlap, sit: 1, wingSpread: 1 })
          expect(measureReach(rig)).toBeLessThan(HALF_VIEW)
        }
      }
    }
  })
})

describe('dormir', () => {
  it.each([['mamá', createVoxelDuck], ['cría', createVoxelDuckling]] as const)(
    '%s cierra los ojos, echa el pico sobre el lomo y al despertar queda como estaba',
    (_name, create) => {
      const rig = create(THREE, createPlane())
      applyDuckPose(rig, { ...STANDING, heading: 0, sit: 1 })
      const awake = snapshot(rig)
      const beakZ = () => rig.beakLower.getWorldPosition(new THREE.Vector3()).z
      const awakeBeak = beakZ()

      applyDuckPose(rig, { ...STANDING, heading: 0, sit: 1, sleep: 1 })
      rig.root.updateMatrixWorld(true)
      expect(rig.eyes.visible).toBe(false)
      expect(rig.lids.visible).toBe(true)
      expect(awakeBeak).toBeGreaterThan(0)
      expect(beakZ()).toBeLessThan(0)

      applyDuckPose(rig, { ...STANDING, heading: 0, sit: 1, sleep: 0 })
      expect(snapshot(rig)).toEqual(awake)
      rig.dispose()
    }
  )
})
