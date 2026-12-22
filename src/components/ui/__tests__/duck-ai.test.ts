import { describe, expect, it, vi } from 'vitest'
import {
  DuckController,
  createEllipticalNavGrid,
  createMaskNavGrid,
  type DuckSceneObjects,
} from '../duck-ai'

const POND_RECT = { left: 988, top: 0, width: 420, height: 336 }
const VIEWPORT = { width: 1440, height: 900 }
const SCENE: DuckSceneObjects = {
  feeder: { x: 102, y: 440, radius: 32 },
  obstacles: [{ id: 'rock-left', x: 136, y: 486, radius: 19 }],
  bushes: [{ id: 'bush-left', x: 78, y: 368, radius: 25 }],
}

describe('DuckController (paseo libre + comedero + arbustos + migas + grab)', () => {
  it('starts inside the pond, walks out onto land with alternating feet, and leaves wet footprints', () => {
    const onRipple = vi.fn()
    const onFootprint = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      onRipple,
      onFootprint,
      random: () => 0.25,
    })

    const initial = duck.update(0)
    expect(initial.inWater).toBe(true)

    let pose = initial
    let sawLandWalk = false
    for (let i = 0; i < 160; i++) {
      pose = duck.update(0.05)
      if (!pose.inWater && pose.state === 'walk' && Math.abs(pose.footStepL) > 0.1) {
        sawLandWalk = true
      }
    }

    expect(sawLandWalk).toBe(true)
    expect(pose.inWater).toBe(false)
    expect(onRipple).toHaveBeenCalled()
    expect(onFootprint).toHaveBeenCalled()
  })

  it('walks to the wooden feeder when called and pecks seeds in eat state', () => {
    const onEatPeck = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      onEatPeck,
      random: () => 0.5,
    })

    // Sitúa al pato cerca del comedero y lo llama a comer
    duck.startGrab(220, 440)
    duck.update(0.05)
    duck.endGrab()
    for (let i = 0; i < 10; i++) duck.update(0.05)

    expect(duck.callToFeeder()).toBe(true)

    let sawEating = false
    for (let i = 0; i < 120; i++) {
      const pose = duck.update(0.05)
      if (pose.state === 'eat') {
        sawEating = true
      }
    }

    expect(sawEating).toBe(true)
    expect(onEatPeck).toHaveBeenCalled()
  })

  it('chases and eats breadcrumbs dropped anywhere on screen', () => {
    const onCrumbEaten = vi.fn()
    const onQuack = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      onCrumbEaten,
      onQuack,
      random: () => 0.5,
    })

    const start = duck.update(0)
    const crumb = duck.addCrumb(start.x - 160, start.y + 40)

    for (let i = 0; i < 100; i++) {
      duck.update(0.05)
    }

    expect(onCrumbEaten).toHaveBeenCalledWith(crumb.id)
    expect(onQuack).toHaveBeenCalled()
  })

  it('rustles a bush and emits leaves when dropped directly onto it', () => {
    const onBushRustle = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      onBushRustle,
      random: () => 0.5,
    })

    duck.startGrab(SCENE.bushes[0].x, SCENE.bushes[0].y)
    for (let i = 0; i < 10; i++) duck.update(0.05)
    duck.endGrab()
    for (let i = 0; i < 10; i++) duck.update(0.05)

    expect(onBushRustle).toHaveBeenCalledWith('bush-left', SCENE.bushes[0].x, SCENE.bushes[0].y)
  })

  it('returns to the pond to refresh after roaming on dry land', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      random: () => 0.3,
    })

    duck.startGrab(420, 620)
    duck.update(0.05)
    duck.endGrab()
    for (let i = 0; i < 10; i++) duck.update(0.05)
    expect(duck.update(0).inWater).toBe(false)

    let returnedToWater = false
    for (let i = 0; i < 1100; i++) {
      const pose = duck.update(0.05)
      if (pose.inWater) {
        returnedToWater = true
        break
      }
    }

    expect(returnedToWater).toBe(true)
  })

  it('supports grab, drag across the screen, and drop with big splash when released into the pond', () => {
    const onRipple = vi.fn()
    const onQuack = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      sceneObjects: SCENE,
      onRipple,
      onQuack,
      random: () => 0.5,
    })

    duck.startGrab(1200, 200)
    expect(onQuack).toHaveBeenCalledTimes(1)
    duck.moveGrab(420, 520)

    let held = duck.update(0.05)
    for (let i = 0; i < 12; i++) held = duck.update(0.05)

    expect(held.state).toBe('grabbed')
    expect(held.lift).toBeGreaterThan(0.7)
    expect(Math.abs(held.x - 420)).toBeLessThan(20)
    expect(Math.abs(held.y - 520)).toBeLessThan(20)

    duck.endGrab()
    for (let i = 0; i < 10; i++) duck.update(0.05)

    // Soltarlo en el estanque genera gran chapoteo
    onRipple.mockClear()
    duck.startGrab(420, 520)
    duck.moveGrab(POND_RECT.left + POND_RECT.width * 0.5, POND_RECT.top + POND_RECT.height * 0.58)
    for (let i = 0; i < 10; i++) duck.update(0.05)
    duck.endGrab()
    let landedWet = duck.update(0.05)
    for (let i = 0; i < 10; i++) landedWet = duck.update(0.05)

    expect(landedWet.inWater).toBe(true)
    expect(onRipple).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 1.4)
  })

  it('stays strictly inside the mask navigable zone when clamping pond coordinates', () => {
    const w = 10
    const h = 10
    const depth = new Uint8Array(w * h)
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
