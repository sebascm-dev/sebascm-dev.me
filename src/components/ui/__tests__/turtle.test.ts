import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Turtle, type TurtleMood, type TurtleWorld } from '../turtle'
import { JOURNEY_NOOK, NOOK_PIECES } from '../turtle-nook'
import {
  applyTurtlePose,
  createVoxelTurtle,
  footAt,
  footfall,
  TURTLE_EYE_LEVEL,
  TURTLE_HALF_VIEW,
  TURTLE_PIXELS_PER_UNIT,
  type TurtlePose,
  type TurtleRig,
} from '../turtle-model'

const ROCK = { x: 1220, y: 470 }
const CAMERA_ELEVATION = (74 * Math.PI) / 180

function seeded(seed = 7) {
  let value = seed
  return () => ((value = (value * 16807) % 2147483647) - 1) / 2147483646
}

const world = (overrides: Partial<TurtleWorld> = {}): TurtleWorld => ({
  rock: ROCK,
  neighbours: [],
  pointer: null,
  isFree: () => true,
  isNight: false,
  onDream: () => {},
  ...overrides,
})

/** Avanza unos segundos y devuelve todas las poses */
function run(turtle: Turtle, seconds: number, scene: TurtleWorld, dt = 1 / 30): TurtlePose[] {
  return Array.from({ length: Math.ceil(seconds / dt) }, () => turtle.step(dt, scene)!)
}

const POSE: TurtlePose = {
  x: 0, y: 0, heading: 0, phase: 0, strideL: 0, strideR: 0, tuck: 0, neck: 1, headYaw: 0, headPitch: 0,
  lids: 0, jaw: 0, isEating: false, sprawl: 0, breath: 0, tail: 0, wobble: 0,
}

describe('tortuga', () => {
  it('pasea entre la descripción y los botones sin salirse del rincón móvil', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const poses = run(new Turtle(seeded(seed)), 120, world(JOURNEY_NOOK))
      expect(poses.slice(0, 30 * 7).some(({ x }) => x > 115)).toBe(true)
      expect(poses.every(({ x, y }) => x >= 22 && x <= 194 && y >= 22 && y <= 74)).toBe(true)
    }
  })

  it('sin roca no sale', () => {
    expect(new Turtle(seeded()).step(0.05, world({ rock: null }))).toBeNull()
  })

  it('se mete de golpe en el caparazón, asoma primero el hocico y solo después las patas', () => {
    const turtle = new Turtle(seeded())
    const [{ x, y }] = run(turtle, 1, world()).slice(-1)
    const [hidden] = run(turtle, 0.4, world({ pointer: { x, y } })).slice(-1)
    expect(turtle.isHidden).toBe(true)
    expect(hidden.tuck).toBeGreaterThan(0.95)
    expect(hidden.neck).toBeLessThan(0.05)

    const [peeking] = run(turtle, 2.8, world()).slice(-1)
    expect(peeking.neck).toBeGreaterThan(0.5)
    expect(peeking.tuck).toBeGreaterThan(0.95)

    const [out] = run(turtle, 3.5, world()).slice(-1)
    expect(turtle.isHidden).toBe(false)
    expect(out.tuck).toBeLessThan(0.1)
  })

  it('si la asustan mientras asoma, se vuelve a esconder', () => {
    const turtle = new Turtle(seeded())
    const [{ x, y }] = run(turtle, 1, world()).slice(-1)
    run(turtle, 0.4, world({ neighbours: [{ x, y }] }))
    run(turtle, 2.8, world())
    const [hidden] = run(turtle, 0.4, world({ neighbours: [{ x, y }] })).slice(-1)
    expect(hidden.neck).toBeLessThan(0.05)
    // Y mientras siga ahí, no sale
    run(turtle, 20, world({ neighbours: [{ x, y }] }))
    expect(turtle.isHidden).toBe(true)
  })

  it('se acaba fiando de un cursor que no se mueve, y lo mira', () => {
    const turtle = new Turtle(seeded())
    const [{ x, y }] = run(turtle, 1, world()).slice(-1)
    const scene = world({ pointer: { x: x + 40, y } })
    run(turtle, 1, scene)
    expect(turtle.isHidden).toBe(true)
    run(turtle, 9, scene)
    expect(turtle.isHidden).toBe(false)
  })

  it('pasea por los alrededores sin pisar la roca ni el arbusto, y sin alejarse', () => {
    const turtle = new Turtle(seeded())
    const poses = run(turtle, 400, world())
    for (const pose of poses) {
      const [dx, dy] = [pose.x - ROCK.x, pose.y - ROCK.y]
      expect(Math.hypot(dx / 50, dy / 42)).toBeGreaterThan(0.9)
      expect(Math.hypot(dx - NOOK_PIECES.bush.x, dy - NOOK_PIECES.bush.y)).toBeGreaterThan(NOOK_PIECES.bush.radius + 10)
      expect(Math.hypot(dx, dy)).toBeLessThan(132)
    }
    const spread = Math.max(...poses.map(({ x }) => x)) - Math.min(...poses.map(({ x }) => x))
    expect(spread).toBeGreaterThan(120)
  })

  it('si está rodeada, se queda en su sitio y sigue a lo suyo', () => {
    const turtle = new Turtle(seeded())
    const poses = run(turtle, 120, world({ isFree: () => false }))
    expect(new Set(poses.map(({ x, y }) => `${x},${y}`)).size).toBe(1)
    expect(poses.some(({ isEating }) => isEating)).toBe(true)
  })

  it('no pisa donde no puede', () => {
    const turtle = new Turtle(seeded())
    const isFree = (x: number) => x < ROCK.x + 40
    for (const { x } of run(turtle, 300, world({ isFree }))) expect(x).toBeLessThan(ROCK.x + 42)
  })

  it('pasea, pasta y toma el sol, y de noche duerme y sueña', () => {
    const turtle = new Turtle(seeded())
    const seen = new Set<TurtleMood>()
    for (let i = 0; i < 6000; i++) {
      turtle.step(1 / 30, world())
      seen.add(turtle.mood)
    }
    expect([...seen].sort()).toEqual(['bask', 'graze', 'rest', 'stroll'])

    const onDream = vi.fn()
    const [asleep] = run(turtle, 12, world({ isNight: true, onDream })).slice(-1)
    expect(turtle.mood).toBe('sleep')
    expect(asleep.lids).toBe(1)
    expect(onDream.mock.calls.length).toBeGreaterThan(1)

    run(turtle, 3, world())
    expect(turtle.mood).not.toBe('sleep')
  })

  it('nunca salta: todo lo que mueve cambia poco a poco', () => {
    const turtle = new Turtle(seeded())
    const poses = run(turtle, 200, world(), 1 / 60)
    /** El mayor cambio de un fotograma al siguiente */
    const jump = (read: (pose: TurtlePose, last: TurtlePose) => number) =>
      poses.slice(1).reduce((most, pose, i) => Math.max(most, Math.abs(read(pose, poses[i]))), 0)
    expect(jump((pose, last) => Math.hypot(pose.x - last.x, pose.y - last.y))).toBeLessThan(0.5)
    for (const key of ['tuck', 'neck', 'headYaw', 'headPitch', 'sprawl', 'strideL', 'strideR'] as const) {
      expect(jump((pose, last) => pose[key] - last[key])).toBeLessThan(0.35)
    }
  })
})

/** Punta de cada pata en el suelo, en píxeles del documento */
function toes(rig: TurtleRig, pose: TurtlePose) {
  applyTurtlePose(rig, pose)
  rig.root.updateMatrixWorld(true)
  return rig.legs.map(({ hip, side, fore }) => {
    const tip = hip.localToWorld(new THREE.Vector3(side * (fore ? 0.34 : 0.27), 0, 0))
    return {
      isDown: footAt(pose.phase + footfall(side, fore)).lift === 0,
      x: pose.x + tip.x * TURTLE_PIXELS_PER_UNIT,
      y: pose.y + tip.z * TURTLE_PIXELS_PER_UNIT,
    }
  })
}

describe('modelo de la tortuga', () => {
  it('cabe en su lienzo en cualquier postura', () => {
    const rig = createVoxelTurtle(THREE)
    const point = new THREE.Vector3()
    let reach = 0
    for (let heading = 0; heading < Math.PI * 2; heading += Math.PI / 6) {
      for (const pose of [{ neck: 1.5 }, { neck: 1.4, sprawl: 1 }, { neck: 1.3, headYaw: 1.05, strideL: 1, strideR: 1 }, { neck: 1.2, isEating: true, jaw: 1 }]) {
        applyTurtlePose(rig, { ...POSE, heading, ...pose })
        rig.root.updateMatrixWorld(true)
        rig.root.traverse((object) => {
          if (!(object instanceof THREE.Mesh) || object === rig.shadow || object === rig.headShadow) return
          const corners = object.geometry.getAttribute('position')
          for (let i = 0; i < corners.count; i++) {
            point.fromBufferAttribute(corners, i).applyMatrix4(object.matrixWorld)
            const vertical = point.z * Math.sin(CAMERA_ELEVATION) - (point.y - TURTLE_EYE_LEVEL) * Math.cos(CAMERA_ELEVATION)
            reach = Math.max(reach, Math.abs(point.x), Math.abs(vertical))
          }
        })
      }
    }
    expect(reach).toBeLessThan(TURTLE_HALF_VIEW)
    rig.dispose()
  })

  it('escondida, ni la cabeza ni las patas asoman por el borde del caparazón', () => {
    const rig = createVoxelTurtle(THREE)
    applyTurtlePose(rig, { ...POSE, tuck: 1, neck: 0 })
    rig.root.updateMatrixWorld(true)
    const shell = new THREE.Box3().setFromObject(rig.shell)
    for (const part of [rig.head, rig.tail, ...rig.legs.map(({ hip }) => hip)]) {
      const box = new THREE.Box3().setFromObject(part)
      expect(box.min.x).toBeGreaterThan(shell.min.x)
      expect(box.max.x).toBeLessThan(shell.max.x)
      expect(box.min.z).toBeGreaterThan(shell.min.z)
      expect(box.max.z).toBeLessThan(shell.max.z)
      expect(box.max.y).toBeLessThan(shell.max.y)
    }
    rig.dispose()
  })

  it('al andar, la pata apoyada se queda clavada en el suelo', () => {
    const rig = createVoxelTurtle(THREE)
    const turtle = new Turtle(seeded())
    const planted: ({ x: number; y: number } | null)[] = [null, null, null, null]
    let [slip, steps] = [0, 0]
    for (let i = 0; i < 6000; i++) {
      const pose = turtle.step(1 / 60, world())!
      const isWalking = turtle.mood === 'stroll' && pose.strideL > 0.97 && pose.strideR > 0.97 && pose.sprawl < 0.01
      toes(rig, pose).forEach(({ isDown, x, y }, leg) => {
        const since = planted[leg]
        if (!isDown || !isWalking) planted[leg] = null
        else if (!since) planted[leg] = { x, y }
        else {
          slip = Math.max(slip, Math.hypot(x - since.x, y - since.y))
          steps++
        }
      })
    }
    expect(steps).toBeGreaterThan(200)
    // Un píxel de arte en todo el apoyo
    expect(slip).toBeLessThan(2)
    rig.dispose()
  })
})
