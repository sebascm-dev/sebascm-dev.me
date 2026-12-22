import { describe, expect, it } from 'vitest'
import { chaseFront, finishedFront } from '../river-reveal'
import { BROOD, DUCK_HEADINGS, familyGoal, headingColumn, JourneyFamily } from '../journey-family'
import {
  alongAtY,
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
