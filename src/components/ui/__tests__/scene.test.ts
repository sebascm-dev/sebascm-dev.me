import { describe, expect, it, vi } from 'vitest'
import { BIRD_SPECS, createNestFlight, sampleBird } from '../bird-flight'
import { CritterLayer, type CritterSprite } from '../critter-layer'
import { SceneDirector } from '../scene-director'

const SPRITE: CritterSprite = { src: '/a.webp', frames: 1, frame: 0, size: 10, x: 0, y: 0, angle: 0 }

describe('SceneDirector', () => {
  it('no deja actuar a más de dos a la vez', () => {
    const director = new SceneDirector()
    const birds = director.request('birds')
    expect(director.request('frog')).toBeTypeOf('function')
    expect(director.request('fish')).toBeNull()

    birds?.()
    expect(director.request('fish')).toBeTypeOf('function')
  })

  it('no da dos turnos al mismo ni deja que una liberación vieja quite el nuevo', () => {
    const director = new SceneDirector()
    const first = director.request('birds')
    expect(director.request('birds')).toBeNull()

    first?.()
    director.request('birds')
    first?.()
    expect(director.busy).toBe(1)
  })
})

describe('vuelos desde el nido', () => {
  const nest = { x: 180, y: 160 }
  const viewport = { width: 1440, height: 900 }

  it.each(['out', 'in'] as const)('%s: toca el nido sin altura y cruza en lo alto', (direction) => {
    const flight = createNestFlight(nest, viewport, direction, () => 0.4)
    const at = (time: number) => sampleBird(flight, flight.members[0], time)!
    const perched = at(direction === 'out' ? 0 : flight.duration)

    expect(flight.spec).toBe(BIRD_SPECS.stork)
    expect(perched.x).toBeCloseTo(nest.x, 3)
    expect(perched.y).toBeCloseTo(nest.y, 3)
    expect(perched.altitude).toBe(0)
    expect(at(flight.duration / 2).altitude).toBe(1)
    // El rumbo apunta a la derecha al salir y a la izquierda al volver
    expect(Math.sign(perched.angle)).toBe(direction === 'out' ? 1 : -1)
  })
})

describe('CritterLayer', () => {
  it('retira al animal cuando termina y avisa una sola vez', () => {
    const layer = new CritterLayer()
    const onDone = vi.fn()
    let steps = 0
    const remove = layer.add({ step: () => (steps++ === 0 ? [SPRITE] : null), onDone })

    expect(layer.step(0.016)).toEqual([SPRITE])
    expect(layer.step(0.016)).toEqual([])
    remove()

    expect(layer.isEmpty).toBe(true)
    expect(onDone).toHaveBeenCalledOnce()
  })

  it('avisa a quien pinta cuando llega un animal', () => {
    const layer = new CritterLayer()
    const listener = vi.fn()
    const unsubscribe = layer.subscribe(listener)
    layer.add({ step: () => [] })
    unsubscribe()
    layer.add({ step: () => [] })

    expect(listener).toHaveBeenCalledOnce()
  })
})
