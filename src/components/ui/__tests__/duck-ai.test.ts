import { describe, expect, it, vi } from 'vitest'
import { DuckController, createEllipticalNavGrid, createMaskNavGrid } from '../duck-ai'

const POND_RECT = { left: 988, top: 0, width: 420, height: 336 }
const VIEWPORT = { width: 1440, height: 900 }

describe('DuckController (paseo libre + estanque + grab)', () => {
  it('starts inside the pond and walks out onto dry land across the screen with alternating feet', () => {
    const onRipple = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      onRipple,
      random: () => 0.25,
    })

    const initial = duck.update(0)
    expect(initial.inWater).toBe(true)

    // Avanza unos segundos para que salga del estanque a pasear por la pantalla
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
    // Al cruzar la orilla saliendo del estanque dejó onda en el agua
    expect(onRipple).toHaveBeenCalled()
  })

  it('returns to the pond to refresh after roaming on dry land', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      random: () => 0.3,
    })

    // Suelta al pato lejos del estanque en tierra seca
    duck.startGrab(320, 620)
    duck.update(0.05)
    duck.endGrab()
    for (let i = 0; i < 10; i++) duck.update(0.05)
    expect(duck.update(0).inWater).toBe(false)

    // Simula paseo prolongado en tierra hasta que decide volver al estanque a refrescarse
    let returnedToWater = false
    for (let i = 0; i < 900; i++) {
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
      onRipple,
      onQuack,
      random: () => 0.5,
    })

    // Agarra al pato y lo arrastra a la zona izquierda de la pantalla (tierra)
    duck.startGrab(1200, 200)
    expect(onQuack).toHaveBeenCalledTimes(1)
    duck.moveGrab(420, 520)

    let held = duck.update(0.05)
    for (let i = 0; i < 12; i++) {
      held = duck.update(0.05)
    }

    expect(held.state).toBe('grabbed')
    expect(held.lift).toBeGreaterThan(0.7)
    expect(held.wingFlap).toBeGreaterThan(0.2)
    expect(Math.abs(held.x - 420)).toBeLessThan(20)
    expect(Math.abs(held.y - 520)).toBeLessThan(20)

    // Lo suelta en tierra seca
    duck.endGrab()
    let landedDry = duck.update(0.05)
    for (let i = 0; i < 10; i++) {
      landedDry = duck.update(0.05)
    }
    expect(landedDry.lift).toBe(0)
    expect(landedDry.inWater).toBe(false)

    // Ahora lo vuelve a agarrar y lo suelta dentro del estanque → gran chapoteo
    onRipple.mockClear()
    duck.startGrab(420, 520)
    duck.moveGrab(POND_RECT.left + POND_RECT.width * 0.5, POND_RECT.top + POND_RECT.height * 0.58)
    for (let i = 0; i < 10; i++) duck.update(0.05)
    duck.endGrab()
    let landedWet = duck.update(0.05)
    for (let i = 0; i < 10; i++) {
      landedWet = duck.update(0.05)
    }

    expect(landedWet.inWater).toBe(true)
    expect(onRipple).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 1.4)
  })

  it('quacks on quick click and walks toward pond clicks from anywhere on screen', () => {
    const onQuack = vi.fn()
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      onQuack,
      random: () => 0.5,
    })

    duck.triggerQuack()
    expect(onQuack).toHaveBeenCalledTimes(1)
    const quacking = duck.update(0.12)
    expect(quacking.state).toBe('quack')
    expect(quacking.beakOpen).toBeGreaterThan(0)

    // Clic en la zona izquierda del estanque
    const attracted = duck.handlePondClick(
      POND_RECT.left + POND_RECT.width * 0.3,
      POND_RECT.top + POND_RECT.height * 0.55
    )
    expect(attracted).toBe(true)
    expect(duck.update(0.05).state).toBe('curious')
  })

  it('turns its head toward the cursor anywhere on screen while idle', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      viewport: VIEWPORT,
      pondRect: POND_RECT,
      random: () => 0.5,
    })

    duck.setPointer(200, 600)
    let pose = duck.update(0.05)
    for (let i = 0; i < 15; i++) {
      pose = duck.update(0.05)
    }

    expect(Math.abs(pose.headYaw)).toBeGreaterThan(0.1)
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
