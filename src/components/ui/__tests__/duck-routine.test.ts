import { describe, expect, it, vi } from 'vitest'
import { DuckRoutine, type RoutineWorld } from '../duck-routine'

const NEST = { x: 100, y: 100 }
const STAND = { x: 200, y: 200 }
const POND = { x: 300, y: 300 }
const SCREEN = { x: 400, y: 400 }
const RIVER = { x: 500, y: 500 }

function world(overrides: Partial<RoutineWorld> = {}): RoutineWorld {
  return {
    inWater: false,
    hasPond: true,
    hasRiver: false,
    hasFeeder: true,
    nest: NEST,
    inPond: () => true,
    riverPoint: () => null,
    pondPoint: () => POND,
    screenPoint: () => SCREEN,
    feederStand: () => STAND,
    ...overrides,
  }
}

describe('DuckRoutine', () => {
  it('pasea dos veces, va a comer y después se refresca en el estanque', () => {
    const routine = new DuckRoutine(() => 0.6)
    const next = () => routine.whenIdle(world())

    expect(next()).toMatchObject({ kind: 'go', purpose: 'roam' })
    expect(next()).toMatchObject({ kind: 'go', purpose: 'roam' })
    expect(next()).toMatchObject({ kind: 'go', purpose: 'feeder', target: STAND })
    routine.noteMeal()
    expect(next()).toMatchObject({ kind: 'go', purpose: 'roam' })
    expect(next()).toMatchObject({ kind: 'go', purpose: 'pond', target: POND })
  })

  it('se refresca cuando lleva mucho rato en seco', () => {
    const routine = new DuckRoutine(() => 0.6)
    routine.tick(23, false)

    expect(routine.whenIdle(world())).toMatchObject({ kind: 'go', purpose: 'pond' })
  })

  it('se zambulle una vez al poco de entrar en el agua', () => {
    const routine = new DuckRoutine(() => 0.9)
    routine.enterWater()
    routine.tick(1.5, true)

    expect(routine.whenIdle(world({ inWater: true }))).toEqual({ kind: 'dive' })
    routine.noteDive()
    expect(routine.whenIdle(world({ inWater: true }))).not.toEqual({ kind: 'dive' })
  })

  it('en el río se mueve por el cauce sin zambullirse de nuevo', () => {
    const routine = new DuckRoutine(() => 0.9)
    const riverPoint = vi.fn(() => RIVER)

    expect(
      routine.whenIdle(world({ inWater: true, hasRiver: true, inPond: () => false, riverPoint }))
    ).toEqual({ kind: 'go', target: RIVER, mode: 'swim', purpose: 'pond' })
    expect(riverPoint).toHaveBeenCalledOnce()
  })

  it('vuelve al nido después de comer y se echa a descansar', () => {
    const routine = new DuckRoutine(() => 0.2)

    expect(routine.afterMeal(world())).toEqual({ kind: 'go', target: NEST, mode: 'walk', purpose: 'nest' })
    expect(routine.afterArrival('nest', false)).toMatchObject({ kind: 'idle', rest: true })
    expect(routine.afterMeal(world({ nest: null }))).toMatchObject({ kind: 'idle' })
  })
})
