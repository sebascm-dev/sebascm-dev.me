import { describe, expect, it } from 'vitest'
import { chaseFront, finishedFront } from '../river-reveal'
import { buildRiverField, placeRiverBloom, placeRiverDecorations, RIVER_PIXEL, RIVER_RATIO_SCALE } from '../river-geometry'
import { BROOD, DUCK_HEADINGS, familyGoal, headingColumn, JourneyFamily } from '../journey-family'
import { paintGrove, composeGrove, RIM_PAD } from '../grove'
import {
  alongAtY,
  axisXAt,
  buildFamilyRoute,
  buildJourneyPath,
  JOURNEY_HALF,
  journeyWaypoints,
  nestMeadow,
  type JourneyLayout,
} from '../journey-path'

/** Maquetación parecida a la real: tablones al 63 % de la columna, alternando de lado */
function layoutFor(width: number, boardHeights: number[]): JourneyLayout {
  const pondWidth = Math.min(width, 560)
  const columnWidth = Math.min(width, 560)
  const left = (width - columnWidth) / 2
  const introTop = pondWidth * 0.71 + 12
  const introBottom = introTop + 460
  let y = introBottom + 90
  const stops = boardHeights.map((height, i) => {
    const stop = { side: i % 2 ? ('right' as const) : ('left' as const), top: y, bottom: y + height }
    y += height + 160
    return stop
  })
  const nest = { top: y + 64, height: Math.min(width * 0.64, 250) }
  return {
    height: nest.top + nest.height + 500,
    column: { left, width: columnWidth },
    pond: { left, top: -30, width: pondWidth },
    intro: { top: introTop, bottom: introBottom },
    title: { left: left + 24, top: introTop + 30, width: 240, height: 140 },
    stops,
    nest,
  }
}

const boardBox = (layout: JourneyLayout, side: 'left' | 'right') => {
  const width = Math.min(330, (layout.column.width - 40) * 0.63)
  const right = layout.column.left + layout.column.width - 20
  return side === 'left' ? { from: layout.column.left + 20, to: layout.column.left + 20 + width } : { from: right - width, to: right }
}

const CASES = [320, 360, 390, 430, 768, 1023].flatMap((width) =>
  [[], [75], [300], [75, 290], [75, 340, 300], [290, 290, 290, 290], [75, 75, 75, 75, 75]].map((boards) => ({ width, boards }))
)

describe('trazado del río del móvil', () => {
  it.each(CASES)('no pasa por debajo de tablones ni prado ($width px, $boards)', ({ width, boards }) => {
    const layout = layoutFor(width, boards)
    const { vertices } = buildJourneyPath(layout)
    for (const stop of layout.stops) {
      const box = boardBox(layout, stop.side)
      for (const v of vertices.filter(({ y }) => y >= stop.top && y <= stop.bottom)) {
        const clearance = stop.side === 'left' ? v.x - box.to : box.from - v.x
        expect(clearance).toBeGreaterThan(JOURNEY_HALF)
      }
    }
    const meadow = nestMeadow(layout)
    for (const v of vertices.filter(({ y }) => y >= meadow.y - meadow.height * 0.4 && y <= meadow.y + meadow.height / 2)) {
      expect(v.x - (meadow.x + meadow.width / 2)).toBeGreaterThan(0)
    }
  })

  it.each(CASES)('siempre baja y no se sale de la pantalla ($width px, $boards)', ({ width, boards }) => {
    const layout = layoutFor(width, boards)
    const { vertices } = buildJourneyPath(layout)
    vertices.forEach((v, i) => {
      if (i) expect(v.y).toBeGreaterThan(vertices[i - 1].y)
      expect(v.x).toBeGreaterThan(0)
      expect(v.x).toBeLessThan(width)
    })
    expect(vertices.at(-1)!.y).toBeGreaterThan(layout.height)
  })

  it('no retrocede aunque un texto sea más alto de lo previsto', () => {
    const layout = layoutFor(390, [200])
    layout.intro.bottom = layout.stops[0].bottom + 40
    const ys = journeyWaypoints(layout).map(({ y }) => y)
    expect(ys).toEqual([...ys].sort((a, b) => a - b))
  })

  it('traduce una altura de la página en distancia recorrida', () => {
    const path = buildJourneyPath(layoutFor(390, [75, 290]))
    expect(alongAtY(path, -100)).toBe(0)
    expect(alongAtY(path, 1e6)).toBe(path.total)
    expect(alongAtY(path, path.vertices[40].y)).toBeCloseTo(path.lengths[40], 3)
    expect(alongAtY(path, 900)).toBeGreaterThan(alongAtY(path, 800))
  })
})

describe('agua empujada por el scroll', () => {
  it('avanza hacia la meta, sin pasarse, y no vuelve atrás al subir', () => {
    let front = 0
    for (let i = 0; i < 300; i++) front = chaseFront(front, 500, 1 / 30, 3000)
    expect(front).toBeCloseTo(500, 0)
    expect(chaseFront(front, 100, 1 / 30, 3000)).toBe(front)
  })

  it('termina del todo al llegar al final', () => {
    let front = 0
    for (let i = 0; i < 900; i++) front = chaseFront(front, finishedFront(3000), 1 / 30, 3000)
    expect(front).toBe(Infinity)
  })
})

describe('familia de patos del móvil', () => {
  const layout = layoutFor(390, [75, 290, 290])
  const route = buildFamilyRoute(layout, buildJourneyPath(layout))
  const run = (family: JourneyFamily, goal: number, seconds: number, night = false) => {
    let result = family.step(0, goal, night)
    for (let t = 0; t < seconds; t += 1 / 60) result = family.step(1 / 60, goal, night)
    return result.sprites
  }

  it('se queda en el estanque sin scroll y acaba en el nido al llegar abajo', () => {
    expect(familyGoal(route, 0, 800)).toBe(0)
    expect(familyGoal(route, layout.height, 800)).toBe(route.path.total)
    expect(familyGoal(route, 900, 800)).toBeGreaterThan(familyGoal(route, 500, 800))
  })

  it('da vueltas dentro del estanque', () => {
    for (const { x, y } of run(new JourneyFamily(route), 0, 12)) {
      expect(Math.abs(x - route.pond.x)).toBeLessThan(route.pond.radiusX + 12)
      expect(Math.abs(y - route.pond.y)).toBeLessThan(route.pond.radiusY + 12)
    }
  })

  it('las crías siguen a la madre en fila por el agua', () => {
    const goal = familyGoal(route, 900, 800)
    const [mother, ...brood] = run(new JourneyFamily(route), goal, 6)
    expect(brood).toHaveLength(BROOD)
    expect(alongAtY(route.swim, mother.y)).toBeCloseTo(goal, -1)
    brood.reduce((ahead, duckling) => {
      expect(duckling.y).toBeLessThan(ahead.y)
      return duckling
    }, mother)
  })

  it('se sientan en el nido y de noche duermen', () => {
    const family = new JourneyFamily(route)
    const day = run(family, route.path.total, 8)
    expect(family.home).toBe(true)
    expect(day.every(({ row }) => row === 6)).toBe(true)
    expect(run(family, route.path.total, 1, true).every(({ row }) => row === 7)).toBe(true)
  })

  it('al volver arriba regresan al estanque', () => {
    const family = new JourneyFamily(route)
    run(family, familyGoal(route, 900, 800), 4)
    const [mother] = run(family, 0, 8)
    expect(Math.abs(mother.y - route.pond.y)).toBeLessThan(route.pond.radiusY + 12)
  })

  it('aletea al tocarla y aguanta un cambio de tamaño', () => {
    const family = new JourneyFamily(route)
    family.step(0, 0)
    family.quack()
    const rows = Array.from({ length: 40 }, () => family.step(1 / 60, 0).sprites[0].row)
    expect(rows).toContain(8)
    const wide = layoutFor(768, [75, 290, 290])
    family.setRoute(buildFamilyRoute(wide, buildJourneyPath(wide)))
    for (const { x, y } of family.step(1 / 60, 0).sprites) expect(Number.isFinite(x + y)).toBe(true)
  })

  it('elige la columna del sprite por el rumbo', () => {
    expect(headingColumn(0)).toBe(0)
    expect(headingColumn(Math.PI * 2)).toBe(0)
    expect(headingColumn(-Math.PI / 2)).toBe(DUCK_HEADINGS * 0.75)
  })
})

describe('pozas de proyecto', () => {
  const path = buildJourneyPath(layoutFor(390, [75, 250, 250]))
  const axisX = (y: number) => axisXAt(path, y)
  const pool = { left: 149, top: 1050, width: 221, height: 138 }
  const text = { left: 149, top: 1212, width: 221, height: 84 }
  const alphaAt = (layer: { left: number; top: number; cols: number; pixels: Uint8ClampedArray }, x: number, y: number) =>
    layer.pixels[((Math.floor(y / 2) - layer.top) * layer.cols + Math.floor(x / 2) - layer.left) * 4 + 3]

  it('el eje del río se lee bien a cualquier altura', () => {
    const { x, y } = path.vertices[60]
    expect(axisX(y)).toBeCloseTo(x, 3)
    expect(axisX(-1e4)).toBe(path.vertices[0].x)
    expect(axisX(1e6)).toBe(path.vertices.at(-1)!.x)
  })

  it('deja ver la captura en el centro y le tapa las esquinas', () => {
    const { rim, plants } = paintGrove({ side: 'right', pool, text }, axisX)
    expect(rim).not.toBeNull()
    expect(alphaAt(rim!, pool.left + 110, pool.top + 69)).toBe(0)
    for (const x of [pool.left + 1, pool.left + pool.width - 2]) {
      for (const y of [pool.top + 1, pool.top + pool.height - 2]) expect(alphaAt(rim!, x, y)).toBe(255)
    }
    expect(rim!.cols).toBe(Math.ceil(pool.width / 2) + RIM_PAD * 2)
    expect(plants.length).toBeGreaterThan(8)
    // Nada tapa el nombre
    for (const plant of plants) expect(plant.y + plant.size / 2).toBeLessThan(text.top + 4)
  })

  it.each(['left', 'right'] as const)('la hierba llega al agua, pero no cruza a la otra orilla (%s)', (side) => {
    const river = () => (side === 'left' ? 356 : 34)
    const spot = side === 'left' ? { side, pool: { ...pool, left: 20 }, text: { ...text, left: 20 } } : { side, pool, text }
    const { ground } = paintGrove(spot, river)
    const y = pool.top + 69
    const inward = side === 'left' ? -1 : 1
    expect(alphaAt(ground, river() + inward * 8, y)).toBe(255)
    let crossed = 0
    for (let row = 0; row < ground.rows; row++) {
      for (let col = 0; col < ground.cols; col++) {
        const past = ((ground.left + col) * 2 - river()) * -inward
        // Las briznas asoman unos píxeles; el agua las tapa
        if (past > 24 && ground.pixels[(row * ground.cols + col) * 4 + 3]) crossed++
      }
    }
    expect(crossed).toBe(0)
  })

  it('sin captura solo hay claro, y brota de menos a más', () => {
    const { ground, rim, plants } = paintGrove({ side: 'left', pool: null, text: { ...text, left: 20 } }, () => 356)
    expect(rim).toBeNull()
    expect(plants).toHaveLength(0)
    const count = (progress: number) => {
      const target = new Uint8ClampedArray(ground.pixels.length)
      composeGrove(ground, progress, target)
      return target.filter((value, i) => i % 4 === 3 && value > 0).length
    }
    expect(count(0)).toBe(0)
    expect(count(0.5)).toBeGreaterThan(0)
    expect(count(1)).toBeGreaterThan(count(0.5))
  })
})

describe('final del recorrido', () => {
  /** El contacto y el pie miden lo mismo en todos los móviles; lo que cambia es la pantalla */
  const seaside = (width: number, boards = [75, 250, 250]): JourneyLayout => {
    const layout = layoutFor(width, boards)
    const top = layout.nest.top + layout.nest.height + 170
    return { ...layout, sea: { top }, height: top + 220 }
  }

  it.each([390, 320, 768].flatMap((width) => [568, 664, 740, 844, 932, 1024].map((viewport) => ({ width, viewport }))))(
    'la familia llega al nido antes de acabarse la página ($width × $viewport)',
    ({ width, viewport }) => {
      for (const layout of [seaside(width), { ...seaside(width), height: seaside(width).height - 150 }]) {
        const route = buildFamilyRoute(layout, buildJourneyPath(layout))
        const end = layout.height - viewport
        expect(familyGoal(route, end, viewport, end)).toBe(route.path.total)
        expect(familyGoal(route, end - 60, viewport, end)).toBe(route.path.total)
        // Y sin volver nunca hacia atrás por el camino
        let before = 0
        for (let scroll = 0; scroll <= end; scroll += 10) {
          const goal = familyGoal(route, scroll, viewport, end)
          expect(goal).toBeGreaterThanOrEqual(before)
          before = goal
        }
      }
    }
  )

  it('el mar ocupa todo el ancho y la playa queda por encima', () => {
    const layout = seaside(768)
    const path = buildJourneyPath(layout)
    const { data, cols, rows } = buildRiverField(path, 768, layout.height)
    const ratioAt = (x: number, y: number) =>
      data[(Math.floor(y / RIVER_PIXEL) * cols + Math.floor(x / RIVER_PIXEL)) * 4 + 2] / RIVER_RATIO_SCALE
    for (const x of [4, 200, 400, 764]) {
      expect(ratioAt(x, layout.height - 6)).toBeLessThan(0.1)
      expect(ratioAt(x, path.sea!.shore(x) + 12)).toBeLessThan(1)
    }
    expect(ratioAt(200, path.sea!.shore(200) - 30)).toBeGreaterThan(1)
    expect(rows).toBe(Math.ceil(layout.height / RIVER_PIXEL))
    // El frente tiene recorrido de sobra para llenarlo entero
    const farthest = path.sea!.along + Math.hypot(768 * 0.8, 220)
    expect(finishedFront(path.total)).toBeGreaterThan(farthest)
  })

  it('en la arena no crecen plantas de río ni hay piedras', () => {
    const path = buildJourneyPath(seaside(390))
    const all = [...placeRiverDecorations(path), ...placeRiverBloom(path, () => 1)]
    expect(all.length).toBeGreaterThan(20)
    for (const { x, y } of all) expect(y).toBeLessThan(path.sea!.shore(x))
  })
})
