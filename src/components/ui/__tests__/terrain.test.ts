import { describe, expect, it } from 'vitest'
import { buildRiverPath, findRiverMouth, RIVER_PIXEL } from '../river-geometry'
import { computeMeadow } from '../scene-stage'
import { composeTerrain, paintTerrain } from '../terrain'

type Screen = [number, number, number, number, number]

// Tres pantallas reales: [ancho, alto, base de los botones, altura del río bajo el prado, media anchura]
const SCREENS: Screen[] = [
  [1280, 720, 433, 585, 15],
  [1440, 900, 489, 700, 17],
  [2560, 1135, 489, 790, 30],
]

function build([width, height, actionsBottom, riverY, half]: Screen) {
  const meadow = computeMeadow({ viewportWidth: width, viewportHeight: height, actionsBottom })
  const curve = Array.from({ length: 200 }, (_, i) => ({ x: (i * width) / 199, y: riverY - (i - 20) * 0.6 }))
  const path = buildRiverPath(curve, half, null)
  const mouth = findRiverMouth(path, meadow.x + meadow.width * 0.14, 60)!
  return { meadow, mouth, terrain: paintTerrain(meadow, path, mouth) }
}

describe('terreno del prado', () => {
  it.each(SCREENS)('a %s px es tierra continua desde el nido hasta el agua', (...screen) => {
    const { meadow, mouth, terrain } = build(screen)
    const solid = (x: number, y: number) => {
      const col = Math.floor(x / RIVER_PIXEL) - terrain.left
      const row = Math.floor(y / RIVER_PIXEL) - terrain.top
      return terrain.full[(row * terrain.cols + col) * 4 + 3] === 255
    }
    const nest = { x: meadow.x - meadow.width * 0.136, y: meadow.y - meadow.height * 0.09 }
    const food = { x: meadow.x + meadow.width * 0.19, y: meadow.y + meadow.height * 0.135 }
    for (const [from, to] of [[nest, food], [food, { x: mouth.shoreX, y: mouth.shoreY }]]) {
      for (let t = 0; t <= 1; t += 0.02) {
        expect(solid(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t)).toBe(true)
      }
    }
  })

  it.each(SCREENS)('a %s px el prado no pisa los botones', (width, height, actionsBottom) => {
    const meadow = computeMeadow({ viewportWidth: width, viewportHeight: height, actionsBottom })
    const textLeft = (width - 1024) / 2 + 24
    const clearsSide = meadow.x + meadow.width / 2 <= textLeft - 8
    // El lado derecho del prado empieza más abajo que el izquierdo
    const clearsBelow = meadow.y - meadow.height * 0.24 >= actionsBottom
    expect(clearsSide || clearsBelow).toBe(true)
  })

  it('no cruza a la otra orilla y sin río es solo el prado', () => {
    const { meadow, mouth, terrain } = build(SCREENS[1])
    const beyond = { x: mouth.x - mouth.normalX * mouth.half * 1.5, y: mouth.y - mouth.normalY * mouth.half * 1.5 }
    const index = (Math.floor(beyond.y / RIVER_PIXEL) - terrain.top) * terrain.cols + Math.floor(beyond.x / RIVER_PIXEL) - terrain.left
    expect(terrain.full[index * 4 + 3]).toBe(0)

    const alone = paintTerrain(meadow, null, null)
    expect(alone.full).toBe(alone.meadow)
  })

  it('la bajada se descubre poco a poco y siempre igual', () => {
    const { terrain } = build(SCREENS[1])
    const painted = (progress: number) => {
      const target = new Uint8ClampedArray(terrain.full.length)
      composeTerrain(terrain, progress, target)
      let count = 0
      for (let i = 3; i < target.length; i += 4) if (target[i]) count++
      return count
    }
    expect(painted(0)).toBeLessThan(painted(0.5))
    expect(painted(0.5)).toBeLessThan(painted(1))
    expect(build(SCREENS[1]).terrain.full).toEqual(terrain.full)
  })
})
