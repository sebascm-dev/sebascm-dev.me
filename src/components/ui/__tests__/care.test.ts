import { describe, expect, it, vi } from 'vitest'
import { DuckController, createEllipticalNavGrid, type DuckPose } from '../duck-ai'
import { DucklingBrood, type BroodScene } from '../ducklings'
import { FamilyCare, type CareScene } from '../family-care'

const HOME = { x: 150, y: 500, width: 160, height: 110 }
const NEST = { x: 120, y: 480, radius: 24 }
const LURE = { x: 150, y: 620 }
const dry = () => false

const momAt = (x: number, y: number, state = 'idle'): DuckPose => ({ x, y, heading: 0, state }) as DuckPose

function scene(overrides: Partial<CareScene> = {}): CareScene {
  return {
    mom: momAt(120, 480),
    mode: 'home',
    chicks: [{ x: 200, y: 520 }],
    pointer: null,
    storkAloft: false,
    runaway: null,
    ...overrides,
  }
}

function run(care: FamilyCare, seconds: number, input: CareScene) {
  let order = care.update(0.05, input)
  for (let t = 0.05; t < seconds; t += 0.05) order = care.update(0.05, input)
  return order
}

describe('mimos: decisiones', () => {
  it('cobija al despegar la cigüeña y lo deja pasado un rato, aunque siga fuera', () => {
    const care = new FamilyCare()
    expect(care.update(0.05, scene({ storkAloft: true }))).toEqual({ kind: 'shelter' })
    expect(run(care, 6, scene({ storkAloft: true }))).toBeNull()
  })

  it('se planta si el cursor se arrima a una cría, y se cansa si se queda', () => {
    const care = new FamilyCare()
    const near = scene({ pointer: { x: 215, y: 525 } })

    expect(care.update(0.05, near)).toEqual({ kind: 'guard', toward: { x: 215, y: 525 } })
    expect(run(care, 5, near)).toBeNull()
  })

  it('no toma por amenaza el cursor que va a por ella', () => {
    const care = new FamilyCare()
    const onMom = scene({ pointer: { x: 125, y: 485 }, chicks: [{ x: 140, y: 500 }] })

    expect(care.update(0.05, onMom)).toBeNull()
  })

  it('va a por la fugada cuando se da cuenta', () => {
    const care = new FamilyCare()
    expect(care.update(0.05, scene({ runaway: { x: 150, y: 560, away: 0.4 } }))).toBeNull()
    expect(care.update(0.05, scene({ runaway: { x: 150, y: 580, away: 3 } }))).toEqual({
      kind: 'fetch',
      target: { x: 150, y: 580 },
    })
  })

  it('fuera de casa no hay mimos', () => {
    const care = new FamilyCare()
    expect(care.update(0.05, scene({ mode: 'follow', storkAloft: true }))).toBeNull()
  })
})

describe('mimos: las crías', () => {
  const base: BroodScene = { mode: 'home', home: HOME, nest: NEST, puddle: null }

  it('una se escapa hacia abajo y vuelve cuando la recuperan', () => {
    const brood = new DucklingBrood(3, () => 0.6)
    const far = momAt(600, 200)
    for (let i = 0; i < 500 && !brood.runaway; i++) brood.update(0.05, far, dry, { ...base, lure: LURE })
    for (let i = 0; i < 100; i++) brood.update(0.05, far, dry, { ...base, lure: LURE })

    const gone = brood.runaway!
    expect(gone.y).toBeGreaterThan(HOME.y + HOME.height / 2)

    brood.bringBack(NEST)
    expect(brood.runaway).toBeNull()
    for (let i = 0; i < 70; i++) brood.update(0.05, far, dry, { ...base, lure: LURE })
    const poses = brood.update(0.05, far, dry, { ...base, lure: LURE })
    expect(Math.min(...poses.map((p) => Math.abs(p.y - gone.y)))).toBeGreaterThan(20)
  })

  it('jugando le dejan sitio a mamá en vez de meterse debajo', () => {
    let seed = 7
    const brood = new DucklingBrood(3, () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646)
    const mom = momAt(150, 500)
    for (let i = 0; i < 600; i++) {
      for (const pose of brood.update(0.05, mom, dry, base)) {
        expect(Math.hypot(pose.x - mom.x, pose.y - mom.y)).toBeGreaterThan(37)
      }
    }
  })

  it('con la cigüeña se meten debajo de mamá y se agachan', () => {
    const brood = new DucklingBrood(3, () => 0.6)
    const mom = momAt(150, 500, 'guard')
    let poses: DuckPose[] = []
    for (let i = 0; i < 60; i++) poses = brood.update(0.05, mom, dry, { ...base, huddle: { kind: 'under' } })

    for (const pose of poses) {
      expect(Math.hypot(pose.x - mom.x, pose.y - mom.y)).toBeLessThan(30)
      expect(pose.sit).toBeGreaterThan(0.9)
    }
  })

  it('ante una amenaza se ponen al otro lado de mamá', () => {
    const brood = new DucklingBrood(3, () => 0.6)
    const mom = momAt(150, 500, 'guard')
    const huddle = { kind: 'behind' as const, threat: { x: 260, y: 500 } }
    let poses: DuckPose[] = []
    for (let i = 0; i < 60; i++) poses = brood.update(0.05, mom, dry, { ...base, huddle })

    for (const pose of poses) expect(pose.x).toBeLessThan(mom.x - 20)
  })

  it.each([
    ['la izquierda', 180, 515],
    ['la derecha', 240, 520],
    ['arriba', 210, 490],
    ['abajo', 208, 550],
  ])('si mamá come desde %s, comen con ella sin quedar debajo', (_side, x, y) => {
    const brood = new DucklingBrood(3, () => 0.6)
    const feast = { x: 210, y: 520 }
    const mom = momAt(x, y, 'eat')
    let poses: DuckPose[] = []
    for (let i = 0; i < 80; i++) poses = brood.update(0.05, mom, dry, { ...base, feast })

    for (const pose of poses) {
      expect(Math.hypot(pose.x - feast.x, pose.y - feast.y)).toBeLessThan(45)
      expect(Math.hypot(pose.x - mom.x, pose.y - mom.y)).toBeGreaterThan(37)
    }
  })

  it('al dormirse sueltan una «z»', () => {
    const onDream = vi.fn()
    const brood = new DucklingBrood(3, () => 0.45)
    for (let i = 0; i < 400; i++) brood.update(0.05, momAt(600, 200), dry, { ...base, onDream })

    expect(onDream).toHaveBeenCalled()
  })
})

describe('mimos: la madre', () => {
  function family(random = () => 0.5) {
    const duck = new DuckController({ nav: createEllipticalNavGrid(), viewport: { width: 1440, height: 900 }, random })
    duck.setSceneObjects({ feeder: null, obstacles: [], bushes: [], nest: NEST, home: HOME })
    return duck
  }

  it('si va a comer porque se lo piden, el cursor no la frena', () => {
    const duck = new DuckController({ nav: createEllipticalNavGrid(), viewport: { width: 1440, height: 900 }, random: () => 0.5 })
    duck.setSceneObjects({ feeder: { x: 210, y: 520, radius: 32 }, obstacles: [], bushes: [], nest: NEST, home: HOME })
    duck.callToFeeder()
    duck.care({ kind: 'guard', toward: { x: 215, y: 525 } })

    expect(duck.update(0.05).state).toBe('curious')
  })

  it('abre las alas y se agacha para cobijarlas, y luego las cierra', () => {
    const duck = family()
    let pose = duck.update(0.05)
    for (let i = 0; i < 40; i++) {
      duck.care({ kind: 'shelter' })
      pose = duck.update(0.05)
    }
    expect(pose.state).toBe('guard')
    expect(pose.wingSpread).toBeGreaterThan(0.9)
    expect(pose.sit).toBeGreaterThan(0.4)
    expect(duck.familyScene().huddle).toEqual({ kind: 'under' })

    for (let i = 0; i < 40; i++) {
      duck.care(null)
      pose = duck.update(0.05)
    }
    expect(pose.wingSpread).toBeLessThan(0.1)
    expect(duck.familyScene().huddle).toBeNull()
  })

  it('va hacia la fugada y, al recuperarla, vuelve al nido', () => {
    const duck = family()
    const target = { x: 150, y: 620 }
    let pose = duck.update(0.05)
    // La alcanza todavía andando, a un palmo
    for (let i = 0; i < 80 && Math.hypot(pose.x - target.x, pose.y - target.y) > 46; i++) {
      duck.care({ kind: 'fetch', target })
      pose = duck.update(0.05)
    }
    expect(Math.hypot(pose.x - target.x, pose.y - target.y)).toBeLessThan(50)

    for (let i = 0; i < 100; i++) {
      duck.care(null)
      pose = duck.update(0.05)
    }
    expect(Math.hypot(pose.x - NEST.x, pose.y - NEST.y)).toBeLessThan(30)
  })
})
