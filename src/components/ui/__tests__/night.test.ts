import { describe, expect, it, vi } from 'vitest'
import { CritterLayer } from '../critter-layer'
import { isBedtime, nightAt, sceneHour } from '../day-clock'
import { DuckController, createEllipticalNavGrid, type DuckPose } from '../duck-ai'
import { DucklingBrood, type BroodScene } from '../ducklings'
import { FamilyCare, type CareScene } from '../family-care'
import { Fox, FoxSchedule } from '../fox'

const HOME = { x: 150, y: 500, width: 160, height: 110 }
const NEST = { x: 120, y: 480, radius: 24 }
const dry = () => false

const momAt = (x: number, y: number, state = 'idle'): DuckPose => ({ x, y, heading: 0, state }) as DuckPose

/** Mamá ya en su prado, de día o de noche */
function duckAtHome(night: () => boolean) {
  const duck = new DuckController({
    nav: createEllipticalNavGrid(),
    viewport: { width: 1440, height: 900 },
    random: () => 0.5,
    bedtime: night,
  })
  duck.setSceneObjects({ feeder: null, obstacles: [], bushes: [], nest: NEST, home: HOME })
  return duck
}

function play(duck: DuckController, seconds: number) {
  let pose = duck.update(0.05)
  for (let t = 0.05; t < seconds; t += 0.05) pose = duck.update(0.05)
  return pose
}

describe('la hora', () => {
  it('es de día a mediodía, de noche a medianoche y entra poco a poco', () => {
    expect(nightAt(13)).toBe(0)
    expect(nightAt(0)).toBe(1)
    expect(nightAt(20.25)).toBeCloseTo(0.5)
    expect(nightAt(7.75)).toBeCloseTo(0.5)
  })

  it('usa la hora de quien visita salvo que se fuerce con ?hora', () => {
    const noon = new Date(2026, 0, 1, 12, 30)
    expect(sceneHour('', noon)).toBe(12.5)
    expect(sceneHour('?hora=23', noon)).toBe(23)
    expect(sceneHour('?hora=quién sabe', noon)).toBe(12.5)
    expect(sceneHour('?hora=', noon)).toBe(12.5)
    expect(isBedtime('?hora=23', noon)).toBe(true)
    expect(isBedtime('', noon)).toBe(false)
  })
})

describe('dormir', () => {
  it('quien entra de noche se la encuentra dormida, con las crías alrededor, y no sale', () => {
    const duck = duckAtHome(() => true)
    const first = duck.update(0.016)
    expect(first.sleep).toBeGreaterThan(0.95)

    const later = play(duck, 90)
    expect(later.sleep).toBeGreaterThan(0.95)
    expect(Math.hypot(later.x - NEST.x, later.y - NEST.y)).toBeLessThan(30)
    expect(duck.familyScene()).toMatchObject({ mode: 'home', huddle: { kind: 'sleep' } })
  })

  it('se acuesta al caer la noche y se levanta al hacerse de día', () => {
    let night = false
    const duck = duckAtHome(() => night)
    expect(play(duck, 1).sleep).toBe(0)

    night = true
    expect(play(duck, 40).sleep).toBeGreaterThan(0.9)

    night = false
    expect(play(duck, 20).sleep).toBeLessThan(0.1)
  })

  it('las crías se acurrucan junto a mamá y sueltan su «z»', () => {
    const brood = new DucklingBrood(3, () => 0.6)
    const onDream = vi.fn()
    const scene: BroodScene = { mode: 'home', home: HOME, nest: NEST, huddle: { kind: 'sleep' }, onDream }
    const mom = momAt(NEST.x, NEST.y)

    let chicks = brood.update(0.05, mom, dry, scene)
    for (let i = 0; i < 200; i++) chicks = brood.update(0.05, mom, dry, scene)

    for (const chick of chicks) {
      expect(Math.hypot(chick.x - mom.x, chick.y - mom.y)).toBeLessThan(40)
      expect(chick.sleep).toBeGreaterThan(0.9)
    }
    expect(onDream).toHaveBeenCalled()
  })
})

describe('lluvia y zorro: qué hace mamá', () => {
  const scene = (overrides: Partial<CareScene>): CareScene => ({
    mom: momAt(120, 480),
    mode: 'home',
    chicks: [],
    pointer: null,
    storkAloft: false,
    runaway: null,
    ...overrides,
  })

  it('cobija mientras llueve y lo deja al escampar', () => {
    const care = new FamilyCare()
    expect(care.update(0.05, scene({ raining: true }))).toEqual({ kind: 'shelter' })
    expect(care.update(0.05, scene({ raining: false }))).toBeNull()
  })

  it('al zorro le planta cara antes que nada', () => {
    const care = new FamilyCare()
    const fox = { x: 130, y: 570 }
    expect(care.update(0.05, scene({ fox, raining: true, storkAloft: true }))).toEqual({ kind: 'guard', toward: fox })
  })
})

describe('el zorro', () => {
  it('se acerca, se queda mirando, huye y se va', () => {
    const layer = new CritterLayer()
    const gone = vi.fn()
    const fox = new Fox(NEST, gone)
    layer.add(fox)
    expect(fox.threat).toBeNull()

    let closest = Infinity
    let scared = false
    for (let i = 0; i < 600 && !layer.isEmpty; i++) {
      const [sprite] = layer.step(0.05)
      if (!sprite) continue
      closest = Math.min(closest, Math.hypot(sprite.x - NEST.x, sprite.y - NEST.y))
      scared ||= sprite.frame === 5
    }

    expect(closest).toBeLessThan(120)
    expect(closest).toBeGreaterThan(60)
    expect(scared).toBe(true)
    expect(gone).toHaveBeenCalledOnce()
  })

  it('solo viene cuando toca, y lo reintenta si la escena estaba llena', () => {
    const schedule = new FoxSchedule(() => 0)
    expect(schedule.due(100, false)).toBe(false)
    expect(schedule.due(19, true)).toBe(false)
    expect(schedule.due(2, true)).toBe(true)
    expect(schedule.due(30, true)).toBe(false)
    schedule.retry()
    expect(schedule.due(7, true)).toBe(true)
  })
})
