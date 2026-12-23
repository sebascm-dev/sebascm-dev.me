import { describe, expect, it } from 'vitest'
import { seededRandom } from '../ambience'
import { cloudSize, paintCloud, planClouds } from '../clouds'
import { createGround, type GroundArea } from '../ground'
import { RIVER_PIXEL } from '../river-geometry'
import { createBreeze, grassMask, gustLanes, isGustOver, planGust, swayGrass, WIND, type Gust } from '../wind'
import { mergeAreas } from '../wind-store'

const view = { left: 0, top: 600, width: 1440, height: 900 }
const gust: Gust = { x: 200, y: 200, along: 120, across: 100, speed: 100, born: 0, life: 4, seed: 3 }

describe('ráfagas de viento', () => {
  it('pasan por la parte de la página que se está viendo', () => {
    const random = seededRandom(5)
    for (let i = 0; i < 40; i++) {
      const planned = planGust(view, 10, random)
      const half = (planned.speed * planned.life) / 2
      const middle = { x: planned.x + WIND.x * half, y: planned.y + WIND.y * half }
      expect(middle.x).toBeGreaterThan(view.left)
      expect(middle.x).toBeLessThan(view.left + view.width)
      expect(middle.y).toBeGreaterThan(view.top)
      expect(middle.y).toBeLessThan(view.top + view.height)
      expect(isGustOver(planned, 10)).toBe(false)
      expect(isGustOver(planned, 10 + planned.life)).toBe(true)
    }
    expect([390, 1024, 2560].map(gustLanes)).toEqual([1, 1, 3])
  })

  it('solo mueven la hierba dentro de la zona que anuncian, y en calma no hay viento', () => {
    expect(createBreeze([gust], -1)).toBeNull()
    expect(createBreeze([gust], 4)).toBeNull()
    const breeze = createBreeze([gust], 1.5)!
    const [area] = breeze.areas
    let strongest = 0
    for (let y = 0; y < 500; y += 6) {
      for (let x = 0; x < 700; x += 6) {
        const { lean, shine } = breeze.sample(x, y)
        expect(lean).toBeLessThanOrEqual(1)
        expect(shine).toBeLessThanOrEqual(1)
        strongest = Math.max(strongest, lean)
        const [col, row] = [x / RIVER_PIXEL, y / RIVER_PIXEL]
        const inside = col >= area.x && row >= area.y && col < area.x + area.width && row < area.y + area.height
        if (!inside) expect(lean + shine).toBe(0)
      }
    }
    expect(strongest).toBeGreaterThan(0.7)
  })

  it('avanzan a favor del viento', () => {
    const [before, after] = [1, 2].map((now) => createBreeze([gust], now)!.areas[0])
    expect(after.x).toBeGreaterThan(before.x + 40)
    expect(after.y).toBeGreaterThan(before.y)
  })

  it('el suelo cambia bajo la ráfaga y vuelve a quedar como estaba', () => {
    const ground = createGround({ width: 700, height: 500, quiet: [], glades: [], night: 0 })
    const breeze = createBreeze([gust], 1.5)!
    const [zone] = breeze.areas
    const still = ground.paint(zone)
    const blown = ground.paint(zone, breeze)
    let moved = 0
    for (let i = 0; i < still.length; i += 4) if (still[i + 1] !== blown[i + 1]) moved++
    expect(moved / (still.length / 4)).toBeGreaterThan(0.1)
    expect(ground.paint(zone)).toEqual(still)
    // Lejos de la ráfaga no se toca nada
    const far: GroundArea = { x: 280, y: 200, width: 60, height: 40 }
    expect(ground.paint(far, breeze)).toEqual(ground.paint(far))
  })

  it('en el prado se mueve la hierba, pero no la tierra ni las piedras', () => {
    const layer: GroundArea = { x: 100, y: 60, width: 120, height: 90 }
    const pixels = new Uint8ClampedArray(layer.width * layer.height * 4)
    const isEarth = (x: number) => x > 50 && x < 70
    for (let i = 0; i < pixels.length / 4; i++) {
      const x = i % layer.width
      pixels.set(isEarth(x) ? [107, 87, 66, 255] : i % 3 ? [64, 110, 72, 255] : [123, 165, 82, 255], i * 4)
    }
    const swayed = swayGrass(pixels, grassMask(pixels), layer, layer, createBreeze([gust], 1.5)!)
    let moved = 0
    for (let i = 0; i < pixels.length / 4; i++) {
      const same = pixels[i * 4 + 1] === swayed[i * 4 + 1]
      if (isEarth(i % layer.width)) expect(same).toBe(true)
      else if (!same) moved++
      expect(swayed[i * 4 + 3]).toBe(255)
    }
    expect(moved).toBeGreaterThan(1000)
  })

  it('las zonas que se pisan se repintan juntas, y las sueltas, aparte', () => {
    const areas = [
      { x: 0, y: 0, width: 10, height: 10 },
      { x: 50, y: 50, width: 10, height: 10 },
      { x: 5, y: 5, width: 10, height: 10 },
    ]
    expect(mergeAreas(areas)).toEqual([{ x: 50, y: 50, width: 10, height: 10 }, { x: 0, y: 0, width: 15, height: 15 }])
  })
})

describe('sombras de nubes', () => {
  it.each([[390, 2551], [768, 2722], [1440, 900], [2560, 1272]])('a %s × %s son grandes y cubren toda la página', (width, height) => {
    const size = cloudSize(width)
    expect(size.width).toBeGreaterThanOrEqual(Math.min(width, 640))
    expect(size.width).toBeGreaterThan(width * 0.55)
    const lanes = planClouds(width, height)
    expect(lanes.length).toBeGreaterThanOrEqual(2)
    // Todas las capas tienen que calcular lo mismo
    expect(planClouds(width, height)).toEqual(lanes)
    // A ninguna altura de la página le falta su nube
    for (let y = 0; y < height; y += 40) {
      expect(lanes.some(({ top }) => y > top - 90 && y < top + size.height + 90)).toBe(true)
    }
    for (const { top, seconds } of lanes) {
      expect(Math.abs(top % RIVER_PIXEL)).toBe(0)
      expect(seconds).toBeGreaterThan(20)
    }
  })

  it('tienen cuerpo y orla, sin cortes en el borde del lienzo', () => {
    const [cols, rows] = [320, 186]
    for (const shape of [0, 1]) {
      const pixels = paintCloud(cols, rows, shape)
      const alpha = (x: number, y: number) => pixels[(y * cols + x) * 4 + 3]
      let body = 0
      let rim = 0
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (alpha(x, y) === 255) body++
          else if (alpha(x, y) > 0) rim++
        }
      }
      expect(body / (cols * rows)).toBeGreaterThan(0.25)
      expect(rim).toBeGreaterThan(500)
      for (let x = 0; x < cols; x++) expect(alpha(x, 0) + alpha(x, rows - 1)).toBe(0)
      for (let y = 0; y < rows; y++) expect(alpha(0, y) + alpha(cols - 1, y)).toBe(0)
    }
  })
})
