import { describe, expect, it, vi } from 'vitest'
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
