import { describe, expect, it } from 'vitest'
import { DuckController, createEllipticalNavGrid, type DuckPose } from '../duck-ai'
import { DucklingBrood } from '../ducklings'

/** Madre mirando a la derecha (heading PI/2) en el punto indicado */
const mom = (x: number, y: number, state: DuckPose['state'] = 'walk') =>
  ({ x, y, heading: Math.PI / 2, state }) as DuckPose

const dry = () => false

describe('patitos', () => {
  it('nacen en fila detrás de la madre', () => {
    const [first, second, third] = new DucklingBrood().update(0.016, mom(500, 300), dry)

    expect(first.x).toBeLessThan(500)
    expect(second.x).toBeLessThan(first.x)
    expect(third.x).toBeLessThan(second.x)
    expect(first.y).toBeCloseTo(300)
  })

  it('siguen su rastro, también al doblar la esquina', () => {
    const brood = new DucklingBrood()
    let poses = brood.update(0.016, mom(300, 300), dry)
    // Anda 300 px a la derecha y 60 hacia abajo
    for (let x = 300; x <= 600; x += 4) poses = brood.update(0.05, mom(x, 300), dry)
    for (let y = 300; y <= 360; y += 4) poses = brood.update(0.05, mom(600, y), dry)
    for (let i = 0; i < 60; i++) poses = brood.update(0.05, mom(600, 360, 'idle'), dry)

    const [first, , third] = poses
    expect(first.x).toBeCloseTo(600, -1)
    expect(first.y).toBeCloseTo(314, -1) // 46 px por detrás, aún en el tramo vertical
    expect(third.y).toBeCloseTo(300, -1) // la última todavía no ha doblado
    expect(third.state).toBe('idle')
  })

  it('no levantan el vuelo cuando la madre está en volandas, y flotan si hay agua', () => {
    const brood = new DucklingBrood()
    const before = brood.update(0.016, mom(500, 300), () => true)
    const after = brood.update(0.05, mom(900, 100, 'grabbed'), () => true)

    expect(after[0].x).toBe(before[0].x)
    expect(after[0].y).toBe(before[0].y)
    expect(after[0].inWater).toBe(true)
  })
})

describe('nido', () => {
  it('después de comer va al nido y se echa', () => {
    const nest = { x: 300, y: 600, radius: 30 }
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: { width: 1440, height: 900 },
      sceneObjects: { feeder: { x: 500, y: 600, radius: 32 }, obstacles: [], bushes: [], nest },
      random: () => 0.2,
    })
    duck.startGrab(500, 600)
    for (let i = 0; i < 60; i++) duck.update(0.016)
    duck.endGrab()

    let pose = duck.update(0.016)
    let rested = false
    for (let i = 0; i < 600 && !rested; i++) {
      pose = duck.update(0.05)
      rested = pose.state === 'idle' && Math.hypot(pose.x - nest.x, pose.y - nest.y) < 20
    }

    expect(rested).toBe(true)
  })
})
