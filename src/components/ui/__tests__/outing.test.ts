import { describe, expect, it, vi } from 'vitest'
import { DuckController, createEllipticalNavGrid, type DuckPose } from '../duck-ai'
import { DuckRoutine, type RoutineWorld } from '../duck-routine'
import { bankRoute, floatRoute, fromNearest, type RiverCourse } from '../duck-route'
import { DucklingBrood, type BroodScene } from '../ducklings'
import type { DuckRiver } from '../river-store'

/** Río recto que baja desde el estanque (derecha) hasta la boca del prado (izquierda) */
const COURSE: RiverCourse = {
  points: Array.from({ length: 41 }, (_, i) => ({ x: 1100 - i * 25, y: 700, half: 24 })),
  water: { x: 100, y: 686 },
  land: { x: 100, y: 652 },
}

const HOME = { x: 150, y: 500, width: 160, height: 110 }
const NEST = { x: 120, y: 480, radius: 24 }
const PUDDLE = { x: 140, y: 540, radius: 20 }

const river: DuckRiver = {
  sample: (x, y) => (x >= 100 && x <= 1100 && Math.abs(y - 700) <= 20 ? { x, y: 700, flowX: -1, flowY: 0 } : null),
  pickPoint: () => null,
  ripple: () => {},
  course: () => COURSE,
}

function world(overrides: Partial<RoutineWorld> = {}): RoutineWorld {
  return {
    inWater: false,
    hasPond: true,
    hasRiver: true,
    hasFeeder: true,
    nest: NEST,
    inPond: () => false,
    riverPoint: () => null,
    pondPoint: () => ({ x: 1150, y: 200 }),
    screenPoint: () => ({ x: 0, y: 0 }),
    feederStand: () => ({ x: 200, y: 520 }),
    family: { spot: () => ({ x: 160, y: 510 }), canBathe: () => true, claimTurn: () => true },
    ...overrides,
  }
}

describe('salida de la familia: rutina', () => {
  it('no sale del prado antes de tiempo y después llama a las crías', () => {
    const routine = new DuckRoutine(() => 0.5)
    expect(routine.whenIdle(world())).toMatchObject({ kind: 'go', purpose: 'home' })
    routine.tick(13, false)

    expect(routine.whenIdle(world())).toEqual({ kind: 'call' })
    expect(routine.withBrood).toBe(true)
    expect(routine.whenIdle(world())).toEqual({ kind: 'route', route: 'bank', purpose: 'bath', resume: false })
  })

  it('va, se baña un rato, baja flotando y vuelve al nido', () => {
    const routine = new DuckRoutine(() => 0.5)
    routine.tick(13, false)
    routine.whenIdle(world())
    routine.whenIdle(world())
    routine.afterArrival('bath', true)
    expect(routine.stage).toBe('bathing')

    expect(routine.playtime).toBe(true)

    // Se acaba el baño: un cuac para que dejen de jugar, un momento y río abajo
    routine.tick(23, true)
    expect(routine.whenIdle(world({ inWater: true }))).toEqual({ kind: 'call' })
    expect(routine.playtime).toBe(false)
    expect(routine.whenIdle(world({ inWater: true }))).toMatchObject({ kind: 'idle' })
    routine.tick(3, true)
    expect(routine.whenIdle(world({ inWater: true }))).toMatchObject({ kind: 'route', route: 'float' })
    routine.afterArrival('float', true)
    expect(routine.whenIdle(world())).toMatchObject({ kind: 'route', route: 'ashore', purpose: 'nest' })
    expect(routine.afterArrival('nest', false)).toMatchObject({ rest: true })

    expect(routine.stage).toBe('home')
    expect(routine.withBrood).toBe(false)
  })

  it('si la dejan en el agua vuelve sola río abajo, sin las crías', () => {
    const routine = new DuckRoutine(() => 0.5)

    expect(routine.whenIdle(world({ inWater: true }))).toMatchObject({ kind: 'route', route: 'float' })
    expect(routine.withBrood).toBe(false)
  })

  it('sin río a mano se queda en casa', () => {
    const routine = new DuckRoutine(() => 0.5)
    routine.tick(120, false)
    const family = { spot: () => HOME, canBathe: () => false, claimTurn: () => true }

    expect(routine.whenIdle(world({ family }))).toMatchObject({ kind: 'go', purpose: 'home' })
  })
})

describe('salida de la familia: turno en la escena', () => {
  it('con la escena llena espera en casa', () => {
    const routine = new DuckRoutine(() => 0.5)
    routine.tick(60, false)
    const family = { spot: () => HOME, canBathe: () => true, claimTurn: () => false }

    expect(routine.whenIdle(world({ family }))).toMatchObject({ kind: 'go', purpose: 'home' })
    expect(routine.stage).toBe('home')
  })

  it('pide turno al salir y lo devuelve al volver al nido', () => {
    const release = vi.fn()
    const requestTurn = vi.fn(() => release)
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      river,
      viewport: { width: 1440, height: 900 },
      pondRect: { left: 968, top: 0, width: 420, height: 336 },
      requestTurn,
      random: () => 0.5,
    })
    duck.setSceneObjects({ feeder: null, obstacles: [], bushes: [], nest: NEST, home: HOME, puddle: PUDDLE })

    for (let i = 0; i < 4000 && !release.mock.calls.length; i++) duck.update(0.05)

    expect(requestTurn).toHaveBeenCalledOnce()
    expect(release).toHaveBeenCalledOnce()
    expect(duck.familyScene().mode).toBe('home')
  })
})

describe('salida de la familia: recorridos', () => {
  it('la ida sale de la arena y remonta el río por la orilla que mira al centro, sin mojarse', () => {
    const route = bankRoute(COURSE, { x: 700, y: 400 })

    expect(route[0]).toEqual(COURSE.land)
    expect(route[route.length - 1].x).toBeCloseTo(1100, 0)
    for (const point of route.slice(1)) expect(point.y).toBeLessThan(700 - 24)
  })

  it('la vuelta baja por el centro del cauce hasta la boca', () => {
    const route = floatRoute(COURSE)

    expect(route[0]).toEqual({ x: 1100, y: 700 })
    expect(route[route.length - 1]).toEqual(COURSE.water)
  })

  it('se retoma por el punto más cercano', () => {
    const route = floatRoute(COURSE)

    expect(fromNearest(route, { x: 500, y: 640 }).length).toBeLessThan(route.length)
    expect(fromNearest(route, { x: 500, y: 640 })[0].x).toBeCloseTo(500, -2)
  })

  it('la pata completa la salida entera y vuelve al nido', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      river,
      viewport: { width: 1440, height: 900 },
      pondRect: { left: 968, top: 0, width: 420, height: 336 },
      random: () => 0.5,
    })
    duck.setSceneObjects({ feeder: null, obstacles: [], bushes: [], nest: NEST, home: HOME, puddle: PUDDLE })

    const stages: string[] = []
    let pose: DuckPose = duck.update(0)
    expect(Math.hypot(pose.x - NEST.x, pose.y - NEST.y)).toBeLessThan(1)

    for (let i = 0; i < 4000; i++) {
      pose = duck.update(0.05)
      const mode = duck.familyScene().mode
      if (stages[stages.length - 1] !== mode) stages.push(mode)
      if (stages.includes('swim') && mode === 'home') break
    }

    expect(stages).toEqual(['home', 'follow', 'swim', 'follow', 'home'])
    expect(Math.hypot(pose.x - HOME.x, pose.y - HOME.y)).toBeLessThan(140)
  })
})

describe('salida de la familia: interrupciones', () => {
  it('si la agarran a mitad de camino y la sueltan lejos, retoma la salida', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      river,
      viewport: { width: 1440, height: 900 },
      pondRect: { left: 968, top: 0, width: 420, height: 336 },
      random: () => 0.5,
    })
    duck.setSceneObjects({ feeder: null, obstacles: [], bushes: [], nest: NEST, home: HOME, puddle: PUDDLE })
    for (let i = 0; i < 4000 && duck.familyScene().mode === 'home'; i++) duck.update(0.05)
    for (let i = 0; i < 100; i++) duck.update(0.05)

    duck.startGrab(700, 200)
    for (let i = 0; i < 10; i++) duck.update(0.05)
    duck.endGrab()

    let bathed = false
    for (let i = 0; i < 4000; i++) {
      duck.update(0.05)
      bathed ||= duck.familyScene().mode === 'swim'
      if (bathed && duck.familyScene().mode === 'home') break
    }

    expect(bathed).toBe(true)
    expect(duck.familyScene().mode).toBe('home')
  })
})

describe('salida de la familia: crías', () => {
  const mom = (x: number, y: number): DuckPose =>
    ({ x, y, heading: -Math.PI / 2, state: 'swim' }) as DuckPose
  const dry = () => false

  it('en casa juegan sin salir de la zona del nido y chapotean en el charco', () => {
    let seed = 7
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const brood = new DucklingBrood(3, random)
    const onSplash = vi.fn()
    const scene: BroodScene = { mode: 'home', home: HOME, nest: NEST, puddle: PUDDLE, onSplash }
    const far = mom(1200, 200)

    let poses = brood.update(0.05, far, dry, scene)
    for (let i = 0; i < 2400; i++) {
      poses = brood.update(0.05, far, dry, scene)
      for (const pose of poses) {
        expect(Math.abs(pose.x - HOME.x)).toBeLessThan(HOME.width / 2 + 40)
        expect(Math.abs(pose.y - HOME.y)).toBeLessThan(HOME.height / 2 + 40)
      }
    }

    expect(onSplash).toHaveBeenCalled()
  })

  it('mientras mamá se baña juegan sin salirse del estanque y vuelven a la fila', () => {
    let seed = 11
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const brood = new DucklingBrood(3, random)
    const inside = (x: number, y: number) => Math.hypot(x - 600, y - 300) <= 150
    const pool = {
      contains: inside,
      pick: () => ({ x: 600 + (random() - 0.5) * 200, y: 300 + (random() - 0.5) * 200 }),
      ripple: vi.fn(),
    }
    const onSplash = vi.fn()
    const mother = mom(600, 300)
    const scene: BroodScene = { mode: 'swim', pool, onSplash }

    let dabbled = false
    let spread = 0
    let poses = brood.update(0.05, mother, () => true, scene)
    for (let i = 0; i < 1200; i++) {
      poses = brood.update(0.05, mother, () => true, scene)
      for (const pose of poses) expect(inside(pose.x, pose.y)).toBe(true)
      dabbled ||= poses.some((pose) => pose.bodyPitch > 1)
      spread = Math.max(spread, ...poses.map((pose) => Math.hypot(pose.x - mother.x, pose.y - mother.y)))
    }

    expect(dabbled).toBe(true)
    expect(spread).toBeGreaterThan(90)
    expect(onSplash).toHaveBeenCalled()
    expect(pool.ripple).toHaveBeenCalled()

    // Mamá llama: otra vez en fila detrás de ella
    for (let i = 0; i < 100; i++) poses = brood.update(0.05, mother, () => true, { mode: 'follow' })
    for (const pose of poses) {
      const gap = Math.hypot(pose.x - mother.x, pose.y - mother.y)
      expect(gap).toBeLessThan(150)
      // Detrás de mamá, nunca debajo
      expect(gap).toBeGreaterThan(36)
    }
    expect(poses.every((pose) => pose.bodyPitch < 0.2)).toBe(true)
  })

  it('río abajo nadan en fila detrás de ella y dejan estela', () => {
    const brood = new DucklingBrood(3, () => 0.5)
    const onWake = vi.fn()
    let poses: DuckPose[] = []
    for (let i = 0; i < 200; i++) {
      poses = brood.update(0.05, mom(900 - i * 3, 700), () => true, { mode: 'follow', onWake })
    }

    expect(poses.every((p) => p.inWater && p.state === 'swim' && Math.abs(p.y - 700) < 1)).toBe(true)
    const behind = poses.map((p) => p.x - 303)
    expect(behind[0]).toBeGreaterThan(36)
    expect(behind[1]).toBeGreaterThan(behind[0] + 20)
    expect(behind[2]).toBeGreaterThan(behind[1] + 20)
    expect(onWake).toHaveBeenCalled()
  })
})
