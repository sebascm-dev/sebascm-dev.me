import { describe, expect, it, vi } from 'vitest'
import { DucklingBrood } from '../ducklings'
import type { DuckPose } from '../duck-ai'
import {
  FishSchool,
  Frog,
  RiverFish,
  SHEETS,
  SWARM,
  Sparrow,
  Turtle,
  createPondLife,
  threatNear,
  type Animal,
  type LifeWorld,
} from '../pond-life'

const POND = { left: 900, top: 0, width: 420, height: 336 }
const SCREEN = { left: 0, top: 0, width: 1440, height: 900 }
const onScreen = (p: { x: number; y: number }) => p.x > 0 && p.x < SCREEN.width && p.y > 0 && p.y < SCREEN.height
const inPond = (x: number, y: number) => x > 940 && x < 1280 && y > 90 && y < 300

function seeded(seed = 7) {
  let value = seed
  return () => ((value = (value * 16807) % 2147483647) - 1) / 2147483646
}

function world(overrides: Partial<LifeWorld> = {}): LifeWorld {
  return {
    screen: SCREEN,
    ducks: [],
    pointer: null,
    pond: POND,
    isPondWater: inPond,
    river: { sample: () => null, pickPoint: () => null },
    lilypads: [
      { x: 1220, y: 190 },
      { x: 1180, y: 250 },
    ],
    feeder: { x: 160, y: 500 },
    rock: { x: 1220, y: 470 },
    home: { x: 100, y: 520, width: 160, height: 100 },
    requestTurn: () => () => {},
    splash: () => {},
    ...overrides,
  }
}

function run(animal: Animal, seconds: number, scene: LifeWorld) {
  let sprites = animal.step(0.05, scene)
  for (let t = 0.05; t < seconds; t += 0.05) sprites = animal.step(0.05, scene)
  return sprites
}

describe('sustos', () => {
  it('cuenta el más cercano entre patos y cursor, cada uno con su distancia', () => {
    const scene = world({ ducks: [{ x: 40, y: 0 }], pointer: { x: 20, y: 0 } })
    expect(threatNear({ x: 0, y: 0 }, scene, 50, 50)).toEqual({ x: 20, y: 0 })
    expect(threatNear({ x: 0, y: 0 }, scene, 50, 10)).toEqual({ x: 40, y: 0 })
    expect(threatNear({ x: 0, y: 0 }, scene, 10, 10)).toBeNull()
  })
})

describe('peces', () => {
  it('nadan sin salirse del agua', () => {
    const school = new FishSchool(seeded())
    for (let i = 0; i < 1200; i++) {
      for (const sprite of school.step(0.05, world())) expect(inPond(sprite.x, sprite.y)).toBe(true)
    }
  })

  it('se apartan del cursor', () => {
    const school = new FishSchool(seeded(), 1)
    const [start] = school.step(0.05, world())
    const pointer = { x: start.x + 8, y: start.y }
    const [end] = run(school, 1, world({ pointer }))
    expect(Math.hypot(end.x - pointer.x, end.y - pointer.y)).toBeGreaterThan(30)
  })

  it('salta pidiendo turno, salpica dos veces y lo devuelve', () => {
    const release = vi.fn()
    const requestTurn = vi.fn(() => release)
    const splash = vi.fn()
    const school = new FishSchool(seeded())
    const seen = new Set<string>()
    for (let i = 0; i < 260; i++) {
      for (const sprite of school.step(0.05, world({ requestTurn, splash }))) seen.add(sprite.src)
    }
    expect(requestTurn).toHaveBeenCalledWith('fish')
    expect(seen.has(SHEETS.fishJump.src)).toBe(true)
    expect(splash).toHaveBeenCalledTimes(2)
    expect(release).toHaveBeenCalledOnce()
  })

  it('sin turno no salta', () => {
    const school = new FishSchool(seeded())
    for (let i = 0; i < 600; i++) {
      for (const sprite of school.step(0.05, world({ requestTurn: () => null }))) {
        expect(sprite.src).toBe(SHEETS.fish.src)
      }
    }
  })

  it('en el río se quedan en el cauce y dan la vuelta al final', () => {
    // Un cauce recto de x=100 a x=300
    const river = {
      sample: (x: number, y: number) =>
        x >= 100 && x <= 300 && Math.abs(y - 700) < 20 ? { x, y: 700, flowX: 1, flowY: 0 } : null,
      pickPoint: () => ({ x: 200, y: 700 }),
    }
    const fish = new RiverFish(seeded())
    const xs: number[] = []
    for (let i = 0; i < 800; i++) {
      const [sprite] = fish.step(0.05, world({ river }))
      expect(river.sample(sprite.x, sprite.y)).not.toBeNull()
      xs.push(sprite.x)
    }
    expect(Math.min(...xs)).toBeLessThan(120)
    expect(Math.max(...xs)).toBeGreaterThan(280)
  })
})

describe('rana', () => {
  it('se zambulle si se arrima un pato y vuelve a una hoja cuando se va', () => {
    const splash = vi.fn()
    const frog = new Frog(seeded())
    frog.step(0.05, world())
    run(frog, 1, world({ ducks: [{ x: 1230, y: 190 }], splash }))
    expect(frog.mode).toBe('swim')
    expect(splash).toHaveBeenCalledOnce()

    run(frog, 14, world({ requestTurn: () => null }))
    expect(frog.mode).toBe('perch')
  })

  it('cambia de hoja cuando le toca y devuelve el turno al caer', () => {
    const release = vi.fn()
    const frog = new Frog(seeded())
    const scene = world({ requestTurn: () => release })
    run(frog, 14.2, scene)
    const [landed] = run(frog, 1, scene)
    expect(release).toHaveBeenCalledOnce()
    expect(landed).toMatchObject({ x: 1180, y: 250 })
  })
})

describe('tortuga', () => {
  it('se esconde ante el cursor y vuelve a asomar', () => {
    const turtle = new Turtle(seeded())
    const [start] = turtle.step(0.05, world())
    const [hidden] = turtle.step(0.05, world({ pointer: { x: start.x, y: start.y } }))
    expect(turtle.isHidden).toBe(true)
    expect(hidden.frame).toBe(4)

    run(turtle, 2, world())
    expect(turtle.isHidden).toBe(false)
  })

  it('pasea sin alejarse de su roca', () => {
    const turtle = new Turtle(seeded())
    for (let i = 0; i < 2000; i++) {
      const [sprite] = turtle.step(0.05, world())
      expect(Math.hypot(sprite.x - 1220, sprite.y - 470)).toBeLessThan(50)
    }
  })

  it('no se mete en el arroyo que pasa junto a su roca', () => {
    const turtle = new Turtle(seeded())
    const wet = (x: number) => x > 1238
    const river = {
      sample: (x: number, y: number) => (wet(x) ? { x, y, flowX: 0, flowY: 1 } : null),
      pickPoint: () => null,
    }
    const spots = new Set<number>()
    for (let i = 0; i < 4000; i++) {
      const [sprite] = turtle.step(0.05, world({ river }))
      expect(wet(sprite.x)).toBe(false)
      spots.add(Math.round(sprite.x))
    }
    expect(spots.size).toBeGreaterThan(8)
  })
})

describe('gorrión', () => {
  it('llega volando, se posa junto al comedero y huye si llega mamá', () => {
    const release = vi.fn()
    const sparrow = new Sparrow(seeded())
    const calm = world({ requestTurn: () => release })
    run(sparrow, 14, calm)
    expect(sparrow.mode).toBe('ground')
    expect(release).toHaveBeenCalledOnce()

    const [landed] = sparrow.step(0.05, calm)
    expect(Math.hypot(landed.x - 160, landed.y - 500)).toBeLessThan(60)

    sparrow.step(0.05, world({ ducks: [{ x: landed.x + 10, y: landed.y }] }))
    expect(sparrow.mode).toBe('leave')
    // Sale por el lado contrario al susto
    const flying = run(sparrow, 0.6, calm)
    expect(flying[0].x).toBeLessThan(landed.x + 1)
    run(sparrow, 7, calm)
    expect(sparrow.mode).toBe('away')
  })

  it('entra y sale siempre por un borde de la pantalla, y no siempre por el mismo', () => {
    const sparrow = new Sparrow(seeded())
    const calm = world()
    const edgeOf = (p: { x: number; y: number }) =>
      p.x <= 0 ? 'izquierda' : p.x >= SCREEN.width ? 'derecha' : p.y <= 0 ? 'arriba' : 'abajo'
    const entries = new Set<string>()
    const exits = new Set<string>()
    let previous: { x: number; y: number } | null = null

    for (let i = 0; i < 40000; i++) {
      const [sprite] = sparrow.step(0.05, calm)
      // Aparece estando aún fuera
      if (sprite && !previous) {
        expect(onScreen(sprite)).toBe(false)
        entries.add(edgeOf(sprite))
      }
      // Y deja de pintarse cuando ya ha salido
      if (!sprite && previous) {
        expect(onScreen(previous)).toBe(false)
        exits.add(edgeOf(previous))
      }
      previous = sprite ?? null
    }

    expect([...entries].sort()).toEqual(['abajo', 'arriba', 'derecha', 'izquierda'])
    expect([...exits].sort()).toEqual(['abajo', 'arriba', 'derecha', 'izquierda'])
  })

  it('no baja si ya hay alguien en el comedero', () => {
    const sparrow = new Sparrow(seeded())
    run(sparrow, 12, world({ ducks: [{ x: 160, y: 490 }] }))
    expect(sparrow.mode).toBe('away')
  })
})

describe('el conjunto', () => {
  it('sin escena no pinta nada ni falla', () => {
    const { animals } = createPondLife(seeded())
    const empty = world({ pond: null, lilypads: [], feeder: null, rock: null, home: null })
    expect(animals.flatMap((animal) => animal.step(0.05, empty))).toEqual([])
  })

  it('un enjambre de colores revolotea alrededor del picnic', () => {
    const picnic = { x: 600, y: 600, width: 200, height: 126 }
    const scene = world({ pond: null, home: null, feeder: null, rock: null, picnic })
    const { animals } = createPondLife(seeded())
    let sprites = animals.flatMap((animal) => animal.step(0.05, scene))
    for (let i = 0; i < 200; i++) sprites = animals.flatMap((animal) => animal.step(0.05, scene))
    const swarm = sprites.filter(({ src }) => src.includes('butterfly'))
    expect(swarm).toHaveLength(SWARM)
    expect(new Set(swarm.map(({ src }) => src)).size).toBeGreaterThan(4)
    for (const { x, y } of swarm) expect(Math.hypot(x - picnic.x, y - picnic.y)).toBeLessThan(230)
  })

  it('las crías persiguen a la mariposa sin salirse de casa', () => {
    const home = { x: 150, y: 500, width: 160, height: 110 }
    const butterfly = { x: 235, y: 500 }
    const brood = new DucklingBrood(1, () => 0.1)
    const mom = { x: 600, y: 200, heading: 0, state: 'idle' } as DuckPose
    let pose = brood.update(0.05, mom, () => false, { mode: 'home', home, nest: null, puddle: null, butterfly })[0]
    for (let i = 0; i < 60; i++) {
      pose = brood.update(0.05, mom, () => false, { mode: 'home', home, nest: null, puddle: null, butterfly })[0]
    }
    expect(Math.hypot(pose.x - butterfly.x, pose.y - butterfly.y)).toBeLessThan(20)
    expect(pose.x).toBeLessThanOrEqual(home.x + home.width / 2 + 0.01)
  })
})
