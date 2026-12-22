import { describe, expect, it, vi } from 'vitest'
import { DuckController, createEllipticalNavGrid, createMaskNavGrid } from '../duck-ai'

describe('DuckController', () => {
  it('reacts with quack + splash + sound when clicked directly on the duck', () => {
    const onRipple = vi.fn()
    const onQuack = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      onRipple,
      onQuack,
      random: () => 0.5,
    })

    const initial = duck.update(0)
    const outcome = duck.handleClick(initial.u, initial.v)

    expect(outcome).toBe('quack')
    expect(onQuack).toHaveBeenCalledTimes(1)
    expect(onRipple).toHaveBeenCalledWith(initial.u, initial.v, expect.any(Number))

    const midQuack = duck.update(0.15)
    expect(midQuack.state).toBe('quack')
    expect(midQuack.beakOpen).toBeGreaterThan(0)
  })

  it('swims curiously toward clicks elsewhere in the pond and leaves wake ripples', () => {
    const onRipple = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      onRipple,
      random: () => 0.5,
    })

    const start = duck.update(0)
    const outcome = duck.handleClick(0.32, 0.55)
    expect(outcome).toBe('curious')

    let latest = start
    for (let i = 0; i < 40; i++) {
      latest = duck.update(0.05)
    }

    expect(latest.u).toBeLessThan(start.u)
    expect(onRipple).toHaveBeenCalled()
  })

  it('turns its head toward the cursor while hovering the pond in idle', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      random: () => 0.5,
    })

    duck.setPointer(0.85, 0.55)
    let pose = duck.update(0.05)
    for (let i = 0; i < 15; i++) {
      pose = duck.update(0.05)
    }

    expect(Math.abs(pose.headYaw)).toBeGreaterThan(0.1)
  })

  it('stays strictly inside the mask navigable zone even when clicking rocks outside the water', () => {
    const w = 10
    const h = 10
    const depth = new Uint8Array(w * h)
    // Only central 4x4 region is navigable water
    for (let y = 4; y < 8; y++) {
      for (let x = 3; x < 7; x++) {
        depth[y * w + x] = 255
      }
    }
    const nav = createMaskNavGrid(depth, w, h)
    expect(nav.isNavigable(0.05, 0.05)).toBe(false)
    expect(nav.isNavigable(0.5, 0.55)).toBe(true)

    const clamped = nav.clampToWater(0.02, 0.02)
    expect(nav.isNavigable(clamped.u, clamped.v)).toBe(true)
  })
})
