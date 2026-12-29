import * as THREE from 'three'
import { BEDTIME } from '@/components/ui/day-clock'
import { applyDuckPose, createVoxelDuckling } from '@/components/ui/duck-model'
import type { GroveTheme } from '@/lib/project-plot'
import { GROUND, terrainHeight } from './flight-mesh-kit'
import { entranceX, ramp, type Pose } from './flight-path'

export interface FlightGuide {
  x: number
  y: number
  turn: number
  walked: number
  moving: boolean
  resting: boolean
  night: number
  time: number
  travel: number
}

const formation = [[0, 0], [-46, 26], [40, 38]]
type Voxel = [color: number, x: number, height: number, y: number, w: number, h: number, d: number]

/** Perfil de bird-swallow.webp, con la cabeza hacia -Z y una horquilla en la cola. */
const navy = 0x182444
const blue = 0x365fa8
const sky = 0x6095d9
const shine = 0xadcff0
const body: Voxel[] = [
  [navy, 0, 0, 0, 6, 4, 13],
  [blue, 0, 1, -1, 4.8, 3.8, 12],
  [sky, 0, 3, -1, 2.4, 0.9, 9],
  [shine, 0, 3.5, -3, 2, 0.6, 3],
  [navy, 0, 1, -8, 5, 4.5, 6],
  [blue, 0, 3, -8, 4, 1.5, 4.8],
  [sky, 0, 3.8, -8, 2, 0.6, 4],
  [0xf37724, 0, 2, -11, 3.8, 2, 1.4],
  [0x91a6b8, 0, 1.4, -12.5, 2, 1.3, 2],
  [navy, 0, 0, 7, 5, 2, 4],
]
for (const side of [-1, 1]) {
  body.push(
    [sky, 2.5 * side, 1, 6, 1.3, 1.2, 3],
    [shine, 1.5 * side, 1, 8, 1, 0.8, 1.5],
    [navy, 3 * side, 0, 10, 2.3, 1.6, 4],
    [blue, 4 * side, 0, 12, 1.7, 1.4, 3],
    [sky, 5 * side, 0, 14, 1.2, 1, 2.5],
  )
}
const wing: Voxel[] = [
  [navy, 2, 0, 0, 5, 1.6, 6],
  [blue, 3.5, 0.7, -1.4, 7, 1.5, 5],
  [sky, 4, 1.5, -3.4, 6, 0.8, 2],
  [shine, 4.5, 1.9, -4, 3, 0.6, 1.3],
  [navy, 7, 0, -0.5, 5, 1.4, 4],
  [blue, 8, 0.6, -1.3, 4, 1.2, 3.5],
  [sky, 10.5, 0.4, -0.8, 3, 1, 2],
  [shine, 12, 0.3, -0.2, 2, 0.9, 1.2],
]

/** Las tres aves comparten un lote. Solo se articulan los hombros y el cuerpo de cada una. */
function createFlock() {
  const cube = new THREE.BoxGeometry()
  const feathers = new THREE.MeshLambertMaterial({ transparent: true })
  const count = body.length + wing.length * 2
  const mesh = new THREE.InstancedMesh(cube, feathers, count * formation.length)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const colors = new THREE.Color()
  const parts = [...body, ...wing, ...wing].map(([color, x, z, y, w, h, d], index) => {
    const side = index < body.length ? 0 : index < body.length + wing.length ? 1 : -1
    const local = new THREE.Matrix4().makeScale(w, h, d).setPosition(side === -1 ? -x : x, z, y)
    for (let i = 0; i < formation.length; i++) mesh.setColorAt(i * count + index, colors.setHex(color))
    return { local, side }
  })
  const bird = new THREE.Object3D()
  const left = new THREE.Object3D()
  const right = new THREE.Object3D()
  left.position.set(-2.2, 0.8, -2.8)
  right.position.set(2.2, 0.8, -2.8)
  bird.add(left, right)
  const transform = new THREE.Matrix4()
  const yaw = -76 * Math.PI / 180
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  function update(at: Pose, { time, travel, night }: FlightGuide) {
    const pass = ((time * 0.42) % 1 + 1) % 1
    feathers.opacity = travel * ramp(pass, 0, 0.22) * (1 - ramp(pass, 0.78, 1)) * (1 - ramp(night, 0.6, BEDTIME))
    mesh.visible = feathers.opacity > 0.01
    if (!mesh.visible) return
    const x = at.x + (pass - 0.5) * 620
    const y = at.y + 40 - pass * 150
    for (let i = 0; i < formation.length; i++) {
      const [dx, dy] = formation[i]
      const phase = time * 18 + i * 1.32
      const beat = Math.sin(phase)
      const bank = Math.sin(phase * 0.23)
      bird.position.set(x + c * dx + s * dy, 70 + i * 3 - beat * 1.2, y - s * dx + c * dy + bank * 4)
      bird.rotation.set(beat * 0.04, yaw + bank * 0.1, bank * 0.16, 'YXZ')
      left.rotation.z = -(right.rotation.z = 0.22 + beat * 0.93)
      left.rotation.y = -(right.rotation.y = -0.17 * (1 + Math.cos(phase)))
      bird.updateMatrixWorld(true)
      for (let j = 0; j < count; j++) {
        const { local, side } = parts[j]
        const parent = side === 0 ? bird : side === 1 ? right : left
        mesh.setMatrixAt(i * count + j, transform.multiplyMatrices(parent.matrixWorld, local))
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update, dispose() { mesh.dispose(); cube.dispose(); feathers.dispose() } }
}

function createLantern() {
  const light = new THREE.Mesh(new THREE.OctahedronGeometry(3.2), new THREE.MeshBasicMaterial({ color: 0xf2ffc0 }))
  const pixels = new Uint8Array(32 * 32 * 4).fill(255)
  for (let i = 0; i < 32 * 32; i++) {
    const r = Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 16
    pixels[i * 4 + 3] = 220 * Math.max(0, 1 - r) ** 2
  }
  const texture = new THREE.DataTexture(pixels, 32, 32)
  texture.needsUpdate = true
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, color: 0xd6ff78, blending: THREE.AdditiveBlending, depthWrite: false,
  }))
  halo.scale.setScalar(34)
  light.add(halo)
  return {
    light,
    dispose() {
      light.geometry.dispose()
      light.material.dispose()
      halo.material.dispose()
      texture.dispose()
    },
  }
}

/** Las lajas están espaciadas 32 unidades. El patito baja a la hierba al salirse de la senda. */
function footing(theme: GroveTheme, x: number, y: number) {
  if (theme === 'raft') return GROUND + 0.6
  const ground = terrainHeight(x, y)
  if (theme === 'blanket') return ground + 0.3
  const stoneY = Math.round((y - 16) / 32) * 32 + 16
  const stoneX = entranceX(stoneY) + Math.sin(stoneY * Math.PI / 32) * 5
  const radius = Math.hypot((x - stoneX) / 16, (y - stoneY) / 12)
  return ground + 4.4 * (1 - ramp(radius, 0.78, 1.48))
}

export function createFlightFauna(scene: THREE.Scene, theme: GroveTheme) {
  const duck = createVoxelDuckling(THREE, new THREE.Plane(new THREE.Vector3(0, 1, 0), 999))
  const flock = createFlock()
  const lantern = createLantern()
  const water = theme === 'raft'
  scene.add(duck.root, lantern.light, flock.mesh)

  function update(at: Pose, guide: FlightGuide) {
    flock.update(at, guide)
    const { x, y, walked, moving, resting, night, time } = guide
    const z = footing(theme, x, y)
    lantern.light.visible = night >= BEDTIME
    duck.root.visible = !lantern.light.visible
    if (lantern.light.visible) {
      lantern.light.position.set(x, z + 15 + Math.sin(time * 5) * 2, y)
      lantern.light.rotation.y = time * 2.1
      lantern.light.updateMatrixWorld(true)
      return
    }
    const step = moving ? Math.sin(walked * 0.51) : 0
    const sit = resting && !moving && !water
    duck.root.position.set(x, z, y)
    applyDuckPose(duck, {
      x, y, heading: guide.turn * Math.PI / 8,
      headYaw: Math.sin(time * 4) * 0.14, headPitch: -0.08 + step * 0.035,
      bodyPitch: 0, bodyRoll: step * (water ? 0.04 : 0.09),
      bobY: water ? Math.sin(time * 7) * 0.026 : Math.abs(step) * 0.036,
      lift: 0, waterBlend: water ? 1 : 0, inWater: water, beakOpen: 0,
      wingFlap: step * 0.14, tailWag: step * 0.18,
      footStepL: step, footStepR: -step, shadowScale: 1, sit: sit ? 1 : 0, state: 'idle',
    })
    // El origen del rig queda en la superficie. La planta de la pata baja 0,385 desde el cuerpo.
    if (!water && !sit) duck.body.position.y += 0.045
    if (water) duck.footL.visible = duck.footR.visible = false
    duck.shadow.position.y = theme === 'slab' ? 0.052 : 0.018
    duck.root.scale.setScalar(16)
    duck.root.updateMatrixWorld(true)
  }

  return {
    update,
    dispose() {
      scene.remove(duck.root, lantern.light, flock.mesh)
      duck.dispose()
      lantern.dispose()
      flock.dispose()
    },
  }
}
