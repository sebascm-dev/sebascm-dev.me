import { describe, expect, it } from 'vitest'
import { createGround, sliceArea, type GroundArea, type GroundSpec } from '../ground'
import { measureRiver, RIVER_PIXEL } from '../river-geometry'

const spec: GroundSpec = {
  width: 640,
  height: 420,
  quiet: [{ left: 40, top: 30, width: 260, height: 120 }],
  glades: [{ left: 480, top: 0, width: 160, height: 120 }],
  night: 0,
}
// Un río recto que cruza el lienzo de derecha a izquierda
const river = measureRiver(Array.from({ length: 81 }, (_, i) => ({ x: 640 - i * 8, y: 320, half: 14 })))
const whole = ({ cols, rows }: { cols: number; rows: number }): GroundArea => ({ x: 0, y: 0, width: cols, height: rows })

/** Luz media (0..255) de una caja en píxeles CSS */
function light(pixels: Uint8ClampedArray, cols: number, left: number, top: number, width: number, height: number) {
  let sum = 0
  let count = 0
  for (let y = top / RIVER_PIXEL; y < (top + height) / RIVER_PIXEL; y++) {
    for (let x = left / RIVER_PIXEL; x < (left + width) / RIVER_PIXEL; x++) {
      const i = (y * cols + x) * 4
      sum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3
      count++
    }
  }
  return sum / count
}

describe('suelo de la escena', () => {
  it('cubre todo el lienzo, sin huecos y sin llegar al negro de la página', () => {
    const ground = createGround(spec)
    const pixels = ground.paint(whole(ground))
    expect(pixels.length).toBe(320 * 210 * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      expect(pixels[i + 3]).toBe(255)
      expect(pixels[i + 1]).toBeGreaterThan(10)
    }
  })

  it('pintado a trozos sale igual que de una vez', () => {
    const ground = createGround(spec)
    ground.flood(river)
    ground.advance(Infinity)
    const once = ground.paint(whole(ground))
    const pieces = sliceArea(whole(ground), 5000).flatMap((slice) => [
      { ...slice, width: 133 },
      { ...slice, x: 133, width: slice.width - 133 },
    ])
    const joined = new Uint8ClampedArray(once.length)
    for (const area of pieces) {
      const part = ground.paint(area)
      for (let row = 0; row < area.height; row++) {
        joined.set(part.subarray(row * area.width * 4, (row + 1) * area.width * 4), ((area.y + row) * ground.cols + area.x) * 4)
      }
    }
    expect(joined).toEqual(once)
  })

  it('la ribera solo reverdece por donde ya ha pasado el agua', () => {
    const ground = createGround(spec)
    expect(ground.flood(river)).toBeNull()
    const dry = ground.paint(whole(ground))
    const area = ground.advance(320)!
    // Lo que queda por delante del agua ni se repinta
    expect(area.x * RIVER_PIXEL).toBeGreaterThan(200)
    const half = ground.paint(whole(ground))
    expect(light(half, ground.cols, 560, 280, 80, 80)).toBeGreaterThan(light(dry, ground.cols, 560, 280, 80, 80) + 3)
    expect(light(half, ground.cols, 0, 280, 160, 80)).toBe(light(dry, ground.cols, 0, 280, 160, 80))

    ground.advance(Infinity)
    const done = ground.paint(whole(ground))
    expect(light(done, ground.cols, 0, 280, 160, 80)).toBeGreaterThan(light(dry, ground.cols, 0, 280, 160, 80) + 3)
    // Terminado el río no queda nada por repintar
    expect(ground.advance(Infinity)).toBeNull()
  })

  it('repintar solo lo que devuelve advance deja el lienzo como si se pintara entero', () => {
    const ground = createGround(spec)
    ground.flood(river)
    const canvas = ground.paint(whole(ground))
    for (let front = 0; front < 1000; front += 45) {
      const area = ground.advance(front)
      if (!area) continue
      const part = ground.paint(area)
      for (let row = 0; row < area.height; row++) {
        canvas.set(part.subarray(row * area.width * 4, (row + 1) * area.width * 4), ((area.y + row) * ground.cols + area.x) * 4)
      }
    }
    expect(canvas).toEqual(ground.paint(whole(ground)))
  })

  it('se apaga detrás del texto y se aclara junto al estanque', () => {
    const plain = createGround({ ...spec, quiet: [], glades: [] })
    const ground = createGround(spec)
    const [without, pixels] = [plain, ground].map((g) => g.paint(whole(g)))
    expect(light(pixels, ground.cols, 40, 30, 260, 120)).toBeLessThan(light(without, ground.cols, 40, 30, 260, 120))
    expect(light(pixels, ground.cols, 480, 0, 160, 120)).toBeGreaterThan(light(without, ground.cols, 480, 0, 160, 120))
  })

  it('las franjas cubren la zona entera sin pisarse', () => {
    const slices = sliceArea({ x: 5, y: 7, width: 300, height: 101 }, 6000)
    expect(slices.every(({ width, height }) => width * height <= 6000)).toBe(true)
    expect(slices.reduce((y, slice) => (expect(slice.y).toBe(y), y + slice.height), 7)).toBe(108)
  })
})
