import { describe, expect, it } from 'vitest'
import { computeSceneLayout } from '../HeroNatureScene'
import { buildRiverPath, nearestOnRiver, riverHalfWidth, type Point } from '../river-geometry'
import { POND_HEIGHT, POND_OUTLET, POND_WIDTH } from '../pond-shader'
import { findNook, nookFits, NOOK_PIECES } from '../turtle-nook'

const POND_ASPECT = POND_HEIGHT / POND_WIDTH

/** Río como el de la portada: del desagüe del estanque a una gráfica cuya altura de hoy es `today` */
function scene(width: number, height: number, today: number) {
  const pondWidth = Math.min(520, Math.max(380, width * 0.31))
  const pond = { left: width - pondWidth - 10, top: 0, width: pondWidth, height: pondWidth * POND_ASPECT }
  const half = riverHalfWidth(width)
  const plotRight = width - 220
  const curve: Point[] = Array.from({ length: 60 }, (_, i) => ({
    x: (i / 59) * plotRight,
    y: today + (height * 0.86 - today) * (1 - i / 59) + Math.sin(i / 5) * 18,
  }))
  const path = buildRiverPath(curve, half, {
    x: pond.left + pondWidth * POND_OUTLET.u,
    y: pondWidth * POND_ASPECT * POND_OUTLET.v,
    half: pondWidth * POND_OUTLET.half,
  })
  const head = curve[curve.length - 1]
  const clearings = [{ x: head.x - half - 20, y: head.y - half - 20, radius: 52 }]
  return { viewport: { width, height }, pond, path, clearings }
}

const SIZES = [[1280, 720], [1366, 768], [1440, 900], [1536, 730], [1600, 900], [1920, 950], [2560, 1272]]

describe('rincón de la tortuga', () => {
  it.each(SIZES)('nunca queda dentro del río en %i×%i, esté hoy alta o baja la actividad', (width, height) => {
    let placed = 0
    for (let level = 0.58; level <= 0.8; level += 0.02) {
      const { viewport, pond, path, clearings } = scene(width, height, height * level)
      const { rockRight, bushRight, objects } = computeSceneLayout(viewport, pond, null, { path, clearings })
      if (!rockRight || !bushRight) {
        expect(objects.turtleRock).toBeUndefined()
        continue
      }
      placed++
      for (const piece of [rockRight, bushRight]) {
        const hit = nearestOnRiver(path, piece.x, piece.y)!
        expect(hit.distance).toBeGreaterThan(hit.half * 1.4 + piece.radius)
        // En el recodo: por encima del río o a la izquierda del arroyo
        expect(piece.y < hit.y || piece.x < hit.x).toBe(true)
      }
      expect(objects.turtleRock).toEqual({ x: rockRight.x, y: rockRight.y })
    }
    expect(placed).toBeGreaterThan(8)
  })

  it('se queda en su sitio de siempre si está libre o si no hay río', () => {
    const { viewport, pond, path } = scene(1920, 1000, 700)
    const usual = computeSceneLayout(viewport, pond, null).rockRight!
    const space = { path, labels: [], pond, left: 1000, right: 1912, bottom: 992 }
    expect(nookFits(usual, space)).toBe(true)
    expect(findNook(usual, space)).toBe(usual)
  })

  it('no se coloca encima de un rótulo ni del estanque', () => {
    const { pond, path } = scene(1920, 1000, 700)
    const preferred = { x: 1500, y: 560 }
    const space = { path, labels: [{ x: 1500, y: 560, radius: 52 }], pond, left: 1000, right: 1912, bottom: 992 }
    const spot = findNook(preferred, space)!
    expect(Math.hypot(spot.x - 1500, spot.y - 560)).toBeGreaterThan(52)
    expect(nookFits({ x: pond.left + 200, y: 200 }, space)).toBe(false)
  })

  it('si no cabe, no sale', () => {
    const { pond, path } = scene(1536, 730, 500)
    expect(findNook({ x: 1300, y: 450 }, { path, labels: [], pond, left: 1290, right: 1320, bottom: 470 })).toBeNull()
    expect(NOOK_PIECES.rock.radius).toBeGreaterThan(20)
  })
})
