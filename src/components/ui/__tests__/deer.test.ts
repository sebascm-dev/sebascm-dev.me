import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { DeerGround, type DeerScene, type Side } from '../deer-ground'
import { applyDeerPose, createVoxelDeer, DEER_HALF_VIEW, DEER_PIXELS_PER_UNIT, DEER_REACH, type DeerPose } from '../deer-model'
import { DeerVisit, forcedVisit, nextVisit, pickVisit, type VisitKind } from '../deer-visit'
import type { DeerWorld } from '../deer'
import { seededRandom } from '../ambience'
import { measureRiver, nearestOnRiver } from '../river-geometry'

const SIDES: Side[] = ['top', 'right', 'bottom', 'left']
const POND = { left: 1000, top: 0, width: 420, height: 336 }
const isPondWater = (x: number, y: number) => ((x - 1210) / 130) ** 2 + ((y - 180) / 90) ** 2 < 1 || (Math.abs(x - 1210) < 28 && y < 180)

/** Una portada de 1440×900: lago arriba a la derecha y un río que baja y la cruza hasta el borde izquierdo */
const path = measureRiver([
  { x: 1290, y: 260, half: 17 }, { x: 1370, y: 400, half: 17 }, { x: 1340, y: 580, half: 17 }, { x: 1180, y: 740, half: 17 },
  { x: 900, y: 720, half: 17 }, { x: 600, y: 780, half: 17 }, { x: 300, y: 670, half: 17 }, { x: 0, y: 780, half: 17 },
])
const TITLE = { left: 232, top: 110, width: 720, height: 410 }
/** El texto sin su borde, que sí se puede rozar */
const LETTERS = { left: 252, top: 130, width: 680, height: 370 }
const SCREEN = { left: 0, top: 0, width: 1440, height: 900 }
const scene: DeerScene = {
  width: 1440,
  height: 900,
  pond: POND,
  isPondWater,
  path,
  texts: [TITLE],
  home: { left: 40, top: 440, width: 130, height: 180 },
  slabs: [{ left: 950, top: 450, width: 170, height: 150 }],
  solids: [{ x: 990, y: 60, radius: 20 }, { x: 1250, y: 480, radius: 26 }],
  crowns: [{ x: 990, y: 60, radius: 64 }],
}
const ground = new DeerGround(scene)

const inside = (box: { left: number; top: number; width: number; height: number }, x: number, y: number) =>
  x > box.left && x < box.left + box.width && y > box.top && y < box.top + box.height
const isRiver = (x: number, y: number) => {
  const hit = nearestOnRiver(path, x, y)!
  return hit.distance < hit.half
}

function quietWorld(extra: Partial<DeerWorld> = {}): DeerWorld {
  return { pointer: null, ducks: [], onSip: vi.fn(), onDrip: vi.fn(), onHeart: vi.fn(), ...extra }
}

/** Corre la visita entera a 30 fps y devuelve todas las poses */
function play(kind: VisitKind, seed: number, world = quietWorld(), sides = SIDES) {
  const visit = DeerVisit.plan(ground, kind, sides, seededRandom(seed))
  expect(visit).not.toBeNull()
  const frames: DeerPose[][] = []
  for (let i = 0; i < 30 * 400; i++) {
    const poses = visit!.step(1 / 30, world)
    if (!poses) return { frames, seconds: i / 30, world }
    frames.push(poses)
  }
  throw new Error(`La visita ${kind} (${seed}) no acaba`)
}

const KINDS: VisitKind[] = ['solo', 'family', 'lost']
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1)

describe('por dónde anda el ciervo', () => {
  it('no pisa el agua, las losas ni los troncos', () => {
    expect(ground.isWalkable({ x: 1210, y: 180 })).toBe(false)
    expect(ground.isWalkable({ x: 600, y: 780 })).toBe(false)
    expect(ground.isWalkable({ x: 1030, y: 520 })).toBe(false)
    expect(ground.isWalkable({ x: 990, y: 60 })).toBe(false)
    expect(ground.isWalkable({ x: 600, y: 620 })).toBe(true)
  })

  it('rodea por tierra y solo salta el río si está al otro lado', () => {
    const dry = ground.route({ x: 250, y: 580 }, { x: 1150, y: 330 })!
    expect(dry.some(({ leap }) => leap)).toBe(false)
    const across = ground.route({ x: 600, y: 870 }, { x: 600, y: 620 })!
    expect(across.filter(({ leap }) => leap)).toHaveLength(1)
  })

  it('entra por los cuatro lados, nunca por el río ni por el arroyo del lago', () => {
    const [spot] = ground.drinkSpots(DEER_REACH.stag)
    const gates = ground.gates(spot, SIDES)
    const sides = new Set(gates.map(({ edge, outside }) => `${Math.sign(outside.x - edge.x)},${Math.sign(outside.y - edge.y)}`))
    expect(sides.size).toBe(4)
    for (const { edge } of gates) {
      expect(isRiver(edge.x, edge.y)).toBe(false)
      expect(isPondWater(edge.x, edge.y)).toBe(false)
    }
    expect(ground.gates(spot, ['left']).every(({ outside }) => outside.x < 0)).toBe(true)
  })

  it('bebe desde tierra con el hocico en el agua', () => {
    for (const kind of ['stag', 'fawn'] as const) {
      const spots = ground.drinkSpots(DEER_REACH[kind])
      expect(spots.length).toBeGreaterThan(3)
      for (const { x, y, heading, bank } of spots) {
        expect(ground.isWalkable(bank)).toBe(true)
        expect(isPondWater(x, y)).toBe(false)
        expect(isPondWater(x + Math.sin(heading) * DEER_REACH[kind], y + Math.cos(heading) * DEER_REACH[kind])).toBe(true)
      }
    }
  })
})

describe('visitas', () => {
  it.each(KINDS)('«%s»: entra de fuera, bebe, no pisa el agua y se va de la pantalla', (kind) => {
    for (const seed of SEEDS) {
      const { frames, seconds, world } = play(kind, seed)
      expect(seconds).toBeGreaterThan(25)
      expect(seconds).toBeLessThan(220)
      expect(world.onSip).toHaveBeenCalled()
      const first = frames[0][0]
      expect(first.x < 0 || first.y < 0 || first.x > 1440 || first.y > 900).toBe(true)
      const poses = frames.flat().filter(({ x, y }) => inside(SCREEN, x, y))
      expect(poses.filter(({ x, y, leap }) => leap === 0 && isRiver(x, y))).toEqual([])
      expect(poses.filter(({ x, y }) => isPondWater(x, y))).toEqual([])
      expect(poses.filter(({ x, y }) => inside(LETTERS, x, y))).toEqual([])
      const last = frames[frames.length - 1][0]
      expect(last.x < 0 || last.y < 0 || last.x > 1440 || last.y > 900).toBe(true)
    }
  })

  it('nunca da un tirón: ni de sitio ni de orientación', () => {
    let [jump, spin] = [0, 0]
    for (const kind of KINDS) {
      const { frames } = play(kind, 5)
      const before = new Map<string, DeerPose>()
      for (const pose of frames.flat()) {
        const old = before.get(pose.kind)
        if (old) {
          const turn = pose.heading - old.heading
          jump = Math.max(jump, Math.hypot(pose.x - old.x, pose.y - old.y))
          spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))))
        }
        before.set(pose.kind, pose)
      }
    }
    expect(jump).toBeLessThan(16)
    expect(spin).toBeLessThan(0.2)
  })

  it('con la cría, van juntos', () => {
    for (const seed of SEEDS) {
      const { frames } = play('family', seed)
      const gaps = frames.filter((poses) => poses.length === 2).map(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y))
      expect(gaps.length).toBeGreaterThan(300)
      gaps.sort((a, b) => a - b)
      expect(gaps[Math.floor(gaps.length * 0.9)]).toBeLessThan(260)
    }
  })

  it('la cría no se le sube encima ni se queda andando en el sitio', () => {
    let [together, onTop, stuck] = [0, 0, 0]
    for (const kind of ['family', 'lost'] as const) for (const seed of SEEDS) {
      const { frames } = play(kind, seed)
      const trail: DeerPose[] = []
      for (const poses of frames) {
        const stag = poses.find((pose) => pose.kind === 'stag')
        const fawn = poses.find((pose) => pose.kind === 'fawn')
        if (!stag || !fawn) continue
        together++
        // Del lomo del padre, sin la cabeza, a la cría
        const [ux, uy] = [Math.sin(stag.heading), Math.cos(stag.heading)]
        const back = Math.max(-32, Math.min(32, (fawn.x - stag.x) * ux + (fawn.y - stag.y) * uy))
        if (stag.leap === 0 && Math.hypot(fawn.x - stag.x - ux * back, fawn.y - stag.y - uy * back) < 26) onTop++
        // Dos segundos moviendo las patas sin avanzar
        trail.push(fawn)
        const old = trail[trail.length - 60]
        if (old && Math.hypot(fawn.x - old.x, fawn.y - old.y) < 10 && trail.slice(-60).every(({ stride }) => stride > 0.6)) stuck++
      }
    }
    expect(onTop / together).toBeLessThan(0.01)
    expect(stuck).toBe(0)
  })

  it('la cría perdida llega sola, el padre la encuentra y se van los dos', () => {
    for (const seed of SEEDS) {
      const { frames, world } = play('lost', seed)
      expect(frames[0].map(({ kind }) => kind)).toEqual(['fawn'])
      const arrival = frames.findIndex((poses) => poses.some(({ kind }) => kind === 'stag'))
      expect(arrival).toBeGreaterThan(30 * 10)
      expect(world.onHeart).toHaveBeenCalledTimes(1)
      const nearest = Math.min(...frames.slice(arrival).filter((poses) => poses.length === 2).map(([a, b]) => Math.hypot(a.x - b.x, a.y - b.y)))
      expect(nearest).toBeLessThan(130)
    }
  })

  it('si el cursor se le echa encima, se va antes al siguiente sitio', () => {
    const calm = play('solo', 3)
    const pointer = { x: 0, y: 0 }
    const visit = DeerVisit.plan(ground, 'solo', SIDES, seededRandom(3))!
    const world = quietWorld({ pointer })
    let seconds = 0
    let poses = visit.step(1 / 30, world)
    while (poses && seconds < 400) {
      Object.assign(pointer, { x: poses[0].x + 20, y: poses[0].y })
      poses = visit.step(1 / 30, world)
      seconds += 1 / 30
    }
    expect(poses).toBeNull()
    expect(seconds).toBeLessThan(calm.seconds)
  })

  it('cede el paso a un pato, pero no se queda clavado', () => {
    const visit = DeerVisit.plan(ground, 'solo', ['left'], seededRandom(4))!
    const world = quietWorld()
    let poses = visit.step(1 / 30, world)!
    for (let i = 0; i < 30 * 6; i++) poses = visit.step(1 / 30, world)!
    world.ducks = [{ x: poses[0].x + Math.sin(poses[0].heading) * 70, y: poses[0].y + Math.cos(poses[0].heading) * 70 }]
    let seconds = 0
    while (poses && seconds < 300) {
      poses = visit.step(1 / 30, world)!
      seconds += 1 / 30
    }
    expect(seconds).toBeLessThan(300)
  })

  it('la dirección fuerza la visita para probarla', () => {
    expect(forcedVisit('')).toBeNull()
    expect(forcedVisit('?ciervo=1')).toBe('any')
    expect(forcedVisit('?ciervo=familia')).toBe('family')
    expect(forcedVisit('?ciervo=cria')).toBe('lost')
    expect(new Set([0.1, 0.5, 0.9].map((roll) => pickVisit(() => roll))).size).toBe(3)
    expect(nextVisit(() => 0, true)).toBeLessThan(nextVisit(() => 0))
  })
})

describe('modelo del ciervo', () => {
  const pose: DeerPose = {
    kind: 'stag', x: 0, y: 0, heading: 0, phase: 0, stride: 0, trot: 0, neck: 0, headYaw: 0,
    earL: 0, earR: 0, tail: 0, jaw: 0, leap: 0, pitch: 0,
  }

  it.each(['stag', 'fawn'] as const)('%s: cabe en su lienzo en cualquier postura', (kind) => {
    const rig = createVoxelDeer(THREE, kind)
    for (const neck of [0, 1]) for (const leap of [0, 1]) for (const headYaw of [-1.15, 0, 1.15]) {
      applyDeerPose(rig, { ...pose, kind, neck, leap, headYaw })
      rig.root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(rig.body)
      const reach = Math.max(-box.min.z, box.max.z, box.max.x, -box.min.x)
      expect(reach).toBeLessThan(DEER_HALF_VIEW)
    }
    rig.dispose()
  })

  it('con la cabeza agachada, el hocico queda a ras de suelo y donde dice DEER_REACH', () => {
    for (const kind of ['stag', 'fawn'] as const) {
      const rig = createVoxelDeer(THREE, kind)
      applyDeerPose(rig, { ...pose, kind, neck: 1 })
      rig.root.updateMatrixWorld(true)
      const nose = rig.head.localToWorld(new THREE.Vector3(0, 0, rig.shape.head.length * 0.5 + rig.shape.head.muzzle))
      expect(Math.abs(nose.y)).toBeLessThan(0.2)
      expect(Math.abs(nose.z * DEER_PIXELS_PER_UNIT - DEER_REACH[kind])).toBeLessThan(4)
      rig.dispose()
    }
  })
})
