import { describe, expect, it } from 'vitest'
import { camera, curve, entranceX, trailX, flightKeys, guidePath, HOME_Y, PERIOD, planFlight, preserveFlightProgress, presence, STEP, type ScenePlan } from '../flight-path'
import { CANOPIES } from '../flight-woods'

const plan: ScenePlan[] = [
  { kind: 'home', shapes: [], hasWords: true, side: 'right' },
  { kind: 'home', shapes: [], hasWords: true, side: 'right' },
  { kind: 'shots', shapes: ['wide', 'tall'], hasWords: true, side: 'left' },
  { kind: 'view', shapes: [], hasWords: true, side: 'right' },
  { kind: 'shots', shapes: ['wide'], hasWords: true, side: 'left' },
  { kind: 'shots', shapes: ['tall', 'wide', 'wide'], hasWords: false, side: 'right' },
  { kind: 'view', shapes: [], hasWords: true, side: 'left' },
]
const flight = planFlight(plan)
const views = [{ width: 1600, height: 850, px: 4, home: { ax: 0.31, ay: 0.4 } }, { width: 402, height: 760, px: 1.68, home: { ax: 0.5, ay: 0.26 } }, { width: 2560, height: 1300, px: 5, home: { ax: 0.35, ay: 0.36 } }]
const times = Array.from({ length: 2400 }, (_, i) => -1 + (i / 2399) * (flight.end + 2))

describe('plano secuencia', () => {
  it('las capturas se alternan a los lados de la senda y bajan, como el scroll', () => {
    // La tercera parada y la última son vistas del valle
    expect(flight.shots.map(({ y }) => y / STEP)).toEqual([1, 2, 4, 5, 6, 7])
    expect(flight.shots.map(({ x }) => Math.sign(x))).toEqual([1, -1, -1, 1, -1, 1])
    flight.shots.slice(1).forEach((shot, i) => expect(shot.from).toBeGreaterThan(flight.shots[i].to))
  })

  it.each(views)('empieza de frente a la portada, donde la deja la bajada desde el Hero, en $width×$height', (view) => {
    expect(camera(flightKeys(flight, view))(0)).toMatchObject({ x: 0, y: HOME_Y, zoom: 1, pitch: 0, roll: 0, ...view.home })
  })

  it.each(views)('la cámara nunca va hacia arriba en $width×$height', (view) => {
    const pose = camera(flightKeys(flight, view))
    // El repaso de una captura de móvil sí puede subir un poco
    times.slice(1).forEach((t, i) => expect(pose(t).y - pose(times[i]).y).toBeGreaterThan(-1))
    expect(pose(flight.end).y).toBeGreaterThan(pose(0).y + STEP * 7)
  })

  it('un texto que no cabe alarga su escena y retrasa las siguientes', () => {
    const longer = planFlight(plan, [0, 0.8])
    expect(longer.scenes[1].to - flight.scenes[1].to).toBeCloseTo(0.8)
    expect(longer.end - flight.end).toBeCloseTo(0.8)
  })

  it('sin capturas ni texto se queda en la portada', () => {
    const alone = planFlight(plan.slice(0, 1))
    for (const view of views) expect(camera(flightKeys(alone, view))(alone.end).y).toBeLessThan(HOME_Y + 40)
    expect(guidePath(alone)(alone.end).y).toBeCloseTo(HOME_Y + 134)
  })

  it.each(views)('cada captura se puede leer mientras la cámara está con ella en $width×$height', (view) => {
    const pose = camera(flightKeys(flight, view))
    for (const { x, y, from, to, width, height } of flight.shots) {
      const at = pose(from + (to - from) * 0.6)
      expect(Math.abs(at.x - x)).toBeLessThan(2)
      expect(Math.abs(at.y - y)).toBeLessThan(14)
      expect(Math.abs(at.roll)).toBeLessThan(4)
      expect(at.pitch).toBeLessThan(16)
      expect(width * view.px * at.zoom).toBeLessThanOrEqual(view.width * 0.93)
      expect(height * view.px * at.zoom).toBeLessThanOrEqual(view.height * 0.8)
    }
  })

  it.each(views)('no da tirones en $width×$height', (view) => {
    const pose = camera(flightKeys(flight, view))
    times.slice(1).forEach((t, i) => {
      const [a, b] = [pose(times[i]), pose(t)]
      expect(Math.abs(b.roll - a.roll)).toBeLessThan(2)
      expect(Math.abs(b.pitch - a.pitch)).toBeLessThan(2.5)
      expect(Math.abs(Math.log(b.zoom / a.zoom))).toBeLessThan(0.06)
    })
  })

  it.each(views)('ninguna copa tapa la captura en $width×$height', (view) => {
    const pose = camera(flightKeys(flight, view))
    const depth = view.height * 1.5
    /** Ampliación de lo que está a esa altura, con la cámara casi de frente */
    const grow = (zoom: number, z: number) => depth / (depth - depth * (1 - 1 / zoom) - z * view.px)
    flight.shots.forEach(({ x, y, from, to, width, height }) => {
      const at = pose(from + (to - from) * 0.55)
      for (const copy of [-1, 0, 1]) for (const tree of CANOPIES) {
        const scale = grow(at.zoom, tree.z) / at.zoom
        const base = Math.round(at.y / PERIOD) * PERIOD + copy * PERIOD
        // Descontando la parte vacía del dibujo
        const [dx, dy, half] = [(tree.x - at.x) * scale + at.x - x, (tree.y + base - at.y) * scale + at.y - y, tree.width * 0.44 * scale]
        const isOver = scale > 0 && Math.abs(dx) < width / 2 + half && Math.abs(dy) < height / 2 + half
        expect(isOver, `${tree.src} (${tree.x}, ${tree.y}) sobre la captura de y=${y}`).toBe(false)
      }
    })
  })

  it('el guía va siempre hacia delante y espera junto a cada captura', () => {
    const at = guidePath(flight)
    times.slice(1).forEach((t, i) => expect(at(t).y).toBeGreaterThanOrEqual(at(times[i]).y - 1e-6))
    for (const { x, y, from, to, width, height } of flight.shots) {
      const place = at((from + to) / 2)
      expect(place.y - y - height / 2).toBeCloseTo(26, 0)
      expect(Math.abs(place.x - x)).toBeLessThan(width / 2)
    }
  })

  it('dos textos nunca se ven a la vez', () => {
    for (const t of times) expect(flight.scenes.filter(({ from, to }) => presence(t, from, to) > 0.1).length).toBeLessThanOrEqual(1)
  })

  it('la curva pasa por los puntos sin pasarse', () => {
    const f = curve([0, 1, 2], [0, 10, 10])
    expect([f(-1), f(0), f(1), f(1.5), f(3)]).toEqual([0, 0, 10, 10, 10])
  })
})

it('une el cartel con la curva sin saltos laterales', () => {
  expect(entranceX(HOME_Y + 134)).toBe(0)
  expect(entranceX(138)).toBe(trailX(138))
  for (let y = -26; y < 150; y++) expect(Math.abs(entranceX(y + 1) - entranceX(y))).toBeLessThan(1)
})

it.each(views)('avanza sin detenerse en dos textos sin imagen a $width px', (view) => {
  const story = planFlight([plan[0], plan[3], plan[3], plan[2]])
  const pose = camera(flightKeys(story, view))
  for (const { from, to } of story.scenes.filter(({ kind }) => kind === 'view')) {
    for (let t = from; t < to; t += 0.02) {
      expect(pose(t + 0.02).y).toBeGreaterThan(pose(t).y)
      expect(Math.abs(pose(t).roll)).toBeLessThan(4)
    }
  }
})

it('conserva el recorrido si un panel no se puede medir al montar', () => {
  expect(planFlight(plan, [NaN, Infinity, -1])).toEqual(flight)
})

it('conserva el avance de lectura y del trayecto cuando se gira el móvil', () => {
  const resized = planFlight(plan, [1.1, 0.6, 0.9])
  const reading = flight.scenes[1]
  const next = flight.scenes[2]
  const resizedReading = resized.scenes[1]
  const resizedNext = resized.scenes[2]
  expect(preserveFlightProgress(flight, resized, (reading.from + reading.to) / 2))
    .toBeCloseTo((resizedReading.from + resizedReading.to) / 2)
  expect(preserveFlightProgress(flight, resized, (reading.to + next.from) / 2))
    .toBeCloseTo((resizedReading.to + resizedNext.from) / 2)
  expect(preserveFlightProgress(flight, resized, 0)).toBe(0)
})

it('encuadra la captura junto al texto en un móvil horizontal', () => {
  const view = { width: 780, height: 360, px: 1.5, home: { ax: 0.25, ay: 0.5 } }
  const shot = flight.shots[0]
  const at = camera(flightKeys(flight, view))((shot.from + shot.to) / 2)
  expect(at.ax).toBeCloseTo(0.735)
  expect(at.ay).toBeCloseTo(0.5)
  expect(at.zoom * shot.height * view.px).toBeLessThan(view.height * 0.78)
})
