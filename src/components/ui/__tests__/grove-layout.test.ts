import { describe, expect, it } from 'vitest'
import { computeSceneLayout } from '../HeroNatureScene'
import { paintGrove, type Box } from '../grove'
import { groveBox, placeGroves, type GroveOrder, type GroveSpace } from '../grove-layout'
import { POND_HEIGHT, POND_OUTLET, POND_WIDTH } from '../pond-shader'
import { groveKinds } from '../grove-theme'
import { buildRiverField, buildRiverPath, nearestOnRiver, riverHalfWidth, type Point } from '../river-geometry'
import { heroTextLeftFor } from '../scene-stage'
import { plantTrees } from '../woods'

const POND_ASPECT = POND_HEIGHT / POND_WIDTH

/** Portada parecida a la real: presentación a la izquierda, estanque en la esquina y río por debajo */
function scene(width: number, height: number): GroveSpace {
  const pondWidth = width >= 1536 ? 480 : width >= 1400 ? 420 : 340
  const pond = { left: width - pondWidth - (width >= 1536 ? 48 : width >= 1400 ? 32 : 8), top: 0, width: pondWidth, height: pondWidth * POND_ASPECT }
  const half = riverHalfWidth(width)
  const short = height <= 800
  const actionsBottom = short ? 460 : 515
  const [high, low] = [actionsBottom + 70 + half, height - 96 - half]
  const curve: Point[] = Array.from({ length: 120 }, (_, i) => ({
    x: (i / 119) * (width - pondWidth * 0.42),
    y: high + (low - high) * (0.55 + 0.4 * Math.sin(i / 14)),
  }))
  const path = buildRiverPath(curve, half, {
    x: pond.left + pondWidth * POND_OUTLET.u,
    y: pond.height * POND_OUTLET.v,
    half: pondWidth * POND_OUTLET.half,
  })
  const left = heroTextLeftFor(width)
  const texts = [
    { left, top: actionsBottom - 340, width: 722, height: 170 },
    { left, top: actionsBottom - 160, width: 440, height: 28 },
    { left, top: actionsBottom - 110, width: 584, height: 52 },
    { left, top: actionsBottom - 42, width: 588, height: 42 },
  ]
  const head = curve[curve.length - 1]
  return { width, height, texts, pond, path, labels: [{ x: head.x - half - 20, y: head.y - half - 20, radius: 52 }] }
}

const THREE: GroveOrder[] = [{ theme: 'raft', sign: 128 }, { theme: 'blanket', keepsake: 'rackets', sign: 160 }, { theme: 'slab', keepsake: 'stones', sign: 128 }]

const overlap = (a: Box, b: Box) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height

const SIZES = [[1280, 720], [1366, 768], [1440, 900], [1536, 730], [1920, 950], [2407, 1074], [2560, 1272]]

describe('sitio de los proyectos en la ribera', () => {
  it.each(SIZES)('no pisan las letras, el cauce ni a los demás en %i×%i', (width, height) => {
    const space = scene(width, height)
    const places = placeGroves(THREE.slice(1), space)
    expect(places).toHaveLength(2)
    const boxes = places.map(groveBox)
    boxes.forEach((box, i) => {
      for (const text of space.texts) expect(overlap(box, text)).toBe(false)
      for (const other of boxes.slice(i + 1)) expect(overlap(box, other)).toBe(false)
      expect(box.left + box.width).toBeLessThan(width)
      const { pool } = places[i]
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        for (const v of [0, 0.5, 1]) {
          const hit = nearestOnRiver(space.path!, pool.left + pool.width * u, pool.top + pool.height * v)!
          expect(hit.distance).toBeGreaterThan(hit.half)
        }
      }
    })
  })

  it.each(SIZES)('la losa queda por encima de la manta y más lejos del agua en %i×%i', (width, height) => {
    const space = scene(width, height)
    const places = placeGroves(THREE.slice(1), space)
    const [blanket, slab] = places.map(({ pool }) => {
      const [x, y] = [pool.left + pool.width / 2, pool.top + pool.height / 2]
      const hit = nearestOnRiver(space.path!, x, y)!
      return { y, gap: hit.distance - hit.half }
    })
    expect(slab.y).toBeLessThan(blanket.y)
    expect(slab.gap).toBeGreaterThan(blanket.gap * 0.8)
  })

  it.each(SIZES)('los árboles no tapan letras, capturas ni río en %i×%i', (width, height) => {
    const space = scene(width, height)
    const places = placeGroves(THREE.slice(1), space)
    const trees = plantTrees(space, places)
    expect(trees.length).toBeGreaterThanOrEqual(2)
    expect(new Set(trees.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(2)
    for (const { x, y, size } of trees) {
      const crown = { left: x - size * 0.3, top: y - size * 0.3, width: size * 0.6, height: size * 0.6 }
      for (const box of [...space.texts, ...places.flatMap(({ pool, text }) => [pool, text])]) expect(overlap(crown, box)).toBe(false)
      const hit = nearestOnRiver(space.path!, x, y)!
      expect(hit.distance).toBeGreaterThan(hit.half + size * 0.3)
    }
  })

  it('la senda de la manta acaba en una playa de su orilla', () => {
    const space = scene(1920, 950)
    const [{ pool, beach, neck }] = placeGroves(THREE.slice(1, 2), space)
    expect(neck).toEqual({ x: beach!.shoreX, y: beach!.shoreY })
    // Se abre hacia la manta, no hacia la otra orilla
    const toBlanket = (pool.left + pool.width / 2 - beach!.x) * beach!.normalX + (pool.top + pool.height / 2 - beach!.y) * beach!.normalY
    expect(toBlanket).toBeGreaterThan(beach!.half)
  })

  it('pone tres como mucho, mayores cuanto más sitio hay', () => {
    const big = scene(2560, 1272)
    expect(placeGroves([...THREE, ...THREE], big)).toHaveLength(3)
    expect(placeGroves([], big)).toEqual([])
    expect(placeGroves(THREE.slice(0, 1), big)[0].pool.width).toBeGreaterThan(placeGroves(THREE, scene(1366, 768))[0].pool.width)
  })

  it('sin río, la balsa se queda en charca', () => {
    const places = placeGroves(THREE, { ...scene(1920, 950), path: null, labels: [] })
    expect(places).toHaveLength(3)
    for (const place of places) expect(place.bay ?? place.neck).toBeUndefined()
    expect(paintGrove(places[0], null).rim).not.toBeNull()
  })

  it('el río se ensancha hasta la balsa y se puede llegar a él por el agua', () => {
    const { path, ...space } = scene(1920, 950)
    const [{ bay, pool }] = placeGroves(THREE.slice(0, 1), { path, ...space })
    const field = buildRiverField(path!, space.width, space.height, [bay!])
    const ratioAt = (x: number, y: number) => {
      const index = (Math.floor(y / 2) * field.cols + Math.floor(x / 2)) * 4
      return field.data[index + 3] === 0 ? Infinity : field.data[index + 2] / 100
    }
    const center = { x: pool.left + pool.width / 2, y: pool.top + pool.height / 2 }
    const hit = nearestOnRiver(path!, center.x, center.y)!
    for (let t = 0; t <= 1; t += 0.05) {
      expect(ratioAt(center.x + (hit.x - center.x) * t, center.y + (hit.y - center.y) * t)).toBeLessThan(1)
    }
    // La orilla de enfrente no se mueve
    const [dx, dy] = [(hit.x - center.x) / hit.distance, (hit.y - center.y) / hit.distance]
    expect(ratioAt(hit.x + dx * hit.half * 1.25, hit.y + dy * hit.half * 1.25)).toBeGreaterThan(1)
  })

  it.each(THREE)('en $theme nada tapa la captura', (order) => {
    const [place] = placeGroves([order], scene(1920, 950))
    const { rim } = paintGrove(place, null)
    const { left, top, width, height } = place.pool
    const alpha = rim!.pixels[((Math.floor((top + height * 0.25) / 2) - rim!.top) * rim!.cols + Math.floor((left + width * 0.5) / 2) - rim!.left) * 4 + 3]
    expect(alpha).toBe(0)
  })

  it('la tortuga no se sienta encima y los patos los rodean', () => {
    const space = scene(1920, 950)
    const places = placeGroves(THREE, space)
    const viewport = { width: space.width, height: space.height }
    const { rockRight, objects } = computeSceneLayout(viewport, space.pond, null, { path: space.path!, clearings: space.labels }, places)
    for (const place of places) {
      if (rockRight) expect(overlap(groveBox(place), { left: rockRight.x - 20, top: rockRight.y - 14, width: 40, height: 28 })).toBe(false)
    }
    expect(objects.obstacles.filter(({ id }) => id?.startsWith('grove-'))).toHaveLength(places.length * 2)
  })
})

describe('qué sitio le toca a cada proyecto', () => {
  const project = (title: string, summary?: string) => ({ title, summary })

  it('lo dice su ficha, con tildes o sin ellas', () => {
    expect(groveKinds([project('Condado', 'Web de una academia de pádel'), project('App Fisioterapia')])).toEqual([
      { theme: 'blanket', keepsake: 'rackets' },
      { theme: 'slab', keepsake: 'stones' },
    ])
  })

  it('nunca repite, tampoco con proyectos del mismo tipo o sin pistas', () => {
    for (const title of ['Pádel', 'Proyecto', 'Clínica']) {
      expect(new Set(groveKinds([project(title), project(title), project(title)]).map(({ theme }) => theme)).size).toBe(3)
    }
  })
})
