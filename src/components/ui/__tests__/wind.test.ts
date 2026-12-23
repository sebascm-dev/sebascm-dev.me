import { describe, expect, it } from 'vitest'
import { seededRandom } from '../ambience'
import { cloudSize, paintCloud, planClouds } from '../clouds'
import { RIVER_PIXEL } from '../river-geometry'
import { crosswind, downwind, frontAt, gustArrival, gustReach, isGustOver, nextGustDelay, planGust, SETTLE, springBack, WIND } from '../wind'
import { rustleFrames } from '../wind-rustle'

const VIEWS = [
  { left: 0, top: 0, width: 1920, height: 950 },
  { left: 0, top: 600, width: 1440, height: 900 },
  { left: 0, top: 1800, width: 390, height: 844 },
]

describe('ráfagas de viento', () => {
  it.each(VIEWS)('pasan por lo que se está viendo ($width × $height)', (view) => {
    const random = seededRandom(5)
    for (let i = 0; i < 60; i++) {
      const gust = planGust(view, 10, random)
      let strongest = 0
      for (let y = view.top; y < view.top + view.height; y += 20) {
        for (let x = 0; x < view.width; x += 20) strongest = Math.max(strongest, gustReach(gust, x, y))
      }
      expect(strongest).toBeGreaterThan(0.6)
      expect(strongest).toBeLessThanOrEqual(1)
    }
  })

  it('no barren toda la pantalla: siempre queda hierba en calma', () => {
    const random = seededRandom(9)
    const [view] = VIEWS
    for (let i = 0; i < 40; i++) {
      const gust = planGust(view, 0, random)
      let [windy, all] = [0, 0]
      for (let y = 0; y < view.height; y += 20) {
        for (let x = 0; x < view.width; x += 20) {
          all++
          if (gustReach(gust, x, y) > 0.1) windy++
        }
      }
      expect(windy / all).toBeLessThan(0.75)
    }
  })

  it('nacen fuera de su recorrido, avanzan a favor del viento y se acaban cuando la hierba ya está quieta', () => {
    const gust = planGust(VIEWS[0], 10, seededRandom(2))
    expect(isGustOver(gust, 10)).toBe(false)
    expect(frontAt(gust, 10)).toBe(gust.from)
    const end = gust.born + (gust.to - gust.from) / gust.speed
    expect(isGustOver(gust, end + SETTLE - 0.1)).toBe(false)
    expect(isGustOver(gust, end + SETTLE + 0.1)).toBe(true)
    // Un punto más a favor del viento la recibe después, a la velocidad del frente
    const [x, y] = [600, 300]
    const later = gustArrival(gust, x + WIND.x * 100, y + WIND.y * 100) - gustArrival(gust, x, y)
    expect(later).toBeCloseTo(100 / gust.speed, 3)
    expect(downwind(x + WIND.x * 100, y + WIND.y * 100) - downwind(x, y)).toBeCloseTo(100, 0)
    expect(crosswind(x + WIND.x * 100, y + WIND.y * 100)).toBeCloseTo(crosswind(x, y), 5)
  })

  it('dejan respirar a la escena entre una y otra', () => {
    const random = seededRandom(4)
    const delays = Array.from({ length: 400 }, () => nextGustDelay(random))
    const mean = delays.reduce((sum, delay) => sum + delay, 0) / delays.length
    expect(Math.min(...delays)).toBeGreaterThan(0.5)
    expect(mean).toBeGreaterThan(3)
    expect(mean).toBeLessThan(5)
  })
})

describe('la hierba responde como un muelle', () => {
  const curve = Array.from({ length: 301 }, (_, i) => springBack((i / 100)))

  it('se tumba deprisa, se pasa de largo al soltarla y acaba quieta', () => {
    expect(springBack(-1)).toBe(0)
    expect(springBack(0.25)).toBeGreaterThan(0.8)
    expect(Math.max(...curve)).toBeLessThan(1.2)
    expect(Math.min(...curve)).toBeLessThan(-0.12)
    expect(curve.indexOf(Math.min(...curve))).toBeGreaterThan(110)
    expect(Math.abs(springBack(SETTLE))).toBeLessThan(0.02)
  })

  it('no da saltos', () => {
    for (let i = 1; i < curve.length; i++) expect(Math.abs(curve[i] - curve[i - 1])).toBeLessThan(0.1)
  })

  it('las plantas grandes giran menos que las pequeñas, y todas acaban en su sitio', () => {
    const turns = (size: number) =>
      Math.max(...rustleFrames(size, 1).map(({ transform }) => Math.abs(Number(/rotate\((.+)deg/.exec(String(transform))![1]))))
    expect(turns(200)).toBeLessThan(turns(50))
    expect(rustleFrames(120, 1).at(-1)).toEqual({ transform: 'translate(0.00px, 0.00px) rotate(0.00deg)' })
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
