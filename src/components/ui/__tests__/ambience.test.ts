import { describe, expect, it } from 'vitest'
import {
  createLeaf,
  createRain,
  forcesRain,
  placeFireflies,
  planCloud,
  CLOUD,
  RAIN_SECONDS,
  rainIntensity,
  sceneFilter,
  seededRandom,
  type LeafGround,
} from '../ambience'

const brightnessOf = (filter: string | null) => Number(filter?.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1)

describe('luz de la escena', () => {
  it('a pleno día y sin lluvia no hay filtro', () => {
    expect(sceneFilter(0, false)).toBeNull()
  })

  it('oscurece según avanza la noche y un poco más si llueve, sin llegar a negro', () => {
    const dusk = brightnessOf(sceneFilter(0.5, false))
    const night = brightnessOf(sceneFilter(1, false))
    const wetNight = brightnessOf(sceneFilter(1, true))
    expect(dusk).toBeLessThan(1)
    expect(night).toBeLessThan(dusk)
    expect(wetNight).toBeLessThan(night)
    expect(wetNight).toBeGreaterThan(0.35)
  })
})

describe('nubes', () => {
  it('entran y salen enteras de la pantalla', () => {
    const { from, to, seconds } = planCloud(1440, 900, seededRandom(1))
    expect(from.x).toBeLessThanOrEqual(-CLOUD.width)
    expect(to.x).toBeGreaterThanOrEqual(1440)
    expect(seconds).toBeGreaterThan(30)
  })
})

describe('chaparrón', () => {
  it('solo lo fuerza ?lluvia=1', () => {
    expect(forcesRain('?lluvia=1')).toBe(true)
    expect(forcesRain('?lluvia=0')).toBe(false)
    expect(forcesRain('')).toBe(false)
  })

  it('empieza y acaba suave', () => {
    expect(rainIntensity(0)).toBe(0)
    expect(rainIntensity(RAIN_SECONDS / 2)).toBe(1)
    expect(rainIntensity(RAIN_SECONDS)).toBe(0)
    expect(rainIntensity(RAIN_SECONDS + 5)).toBe(0)
  })

  it('cada gota salpica según dónde cae, y todo se apaga al escampar', () => {
    const rain = createRain((x) => (x < 500 ? 'water' : 'ground'), seededRandom(2))
    const size = { width: 1000, height: 800 }
    let last = rain.step(0, size, 1)
    for (let i = 0; i < 60; i++) last = rain.step(1 / 60, size, 1)
    expect(last.drops.length).toBeGreaterThan(5)
    expect(last.splashes.length).toBeGreaterThan(5)
    for (const splash of last.splashes) expect(splash.surface).toBe(splash.x < 500 ? 'water' : 'ground')

    for (let i = 0; i < 90; i++) last = rain.step(1 / 60, size, 0)
    expect(last).toEqual({ drops: [], splashes: [] })
  })
})

describe('hojas', () => {
  const tree = { x: 100, y: 100, radius: 20, wind: { x: 10, y: 0 } }

  /** Suelta una hoja y la sigue hasta que desaparece */
  function follow(ground: LeafGround) {
    const leaf = createLeaf(tree, () => ground, seededRandom(4))
    const sprites = []
    for (let i = 0; i < 60 * 60; i++) {
      const sprite = leaf.step(1 / 60)
      if (!sprite) return sprites
      sprites.push(sprite)
    }
    throw new Error('La hoja no desaparece nunca')
  }

  it('cae por el aire con la sombra cada vez más cerca y se posa en el suelo', () => {
    const sprites = follow({ kind: 'ground' })
    expect(sprites[0].layer).toBe('air')
    expect(sprites[120].shadow!.dy).toBeLessThan(sprites[0].shadow!.dy)
    expect(sprites.at(-1)).toMatchObject({ layer: 'floor', shadow: undefined })
  })

  it('en el estanque flota, y en el río se la lleva la corriente', () => {
    const [pond, river] = [follow({ kind: 'pond' }), follow({ kind: 'river', flowX: -1, flowY: 0 })]
    const drift = (sprites: typeof pond) => sprites.at(-1)!.x - sprites.find((s) => s.layer === 'water')!.x
    expect(Math.abs(drift(pond))).toBeLessThan(15)
    expect(drift(river)).toBeLessThan(-200)
  })
})

describe('luciérnagas', () => {
  it('nacen dentro de su zona y su paseo vuelve al principio', () => {
    const zone = { x: 200, y: 300, radiusX: 80, radiusY: 40, count: 12 }
    const flies = placeFireflies([zone], seededRandom(5))
    expect(flies).toHaveLength(12)
    for (const fly of flies) {
      expect(((fly.x - 200) / 80) ** 2 + ((fly.y - 300) / 40) ** 2).toBeLessThanOrEqual(1.05)
      expect(fly.path.at(-1)).toEqual(fly.path[0])
    }
  })
})
