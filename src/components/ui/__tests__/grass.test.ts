import { describe, expect, it } from 'vitest'
import { bladesBetween, BLADE_REACH, BLADE_VERTICES, isGrassColor, plantOnGreen, plantTufts, REST_SCALE, type Tuft } from '../grass'
import { createGround, type GroundSpec } from '../ground'
import { noise } from '../terrain-brush'

const tuft = (x: number, y: number, blades = 1): Tuft => ({ x, y, blades, length: 4, turn: 0, own: 0.5, glow: 1, give: 1 })
const spec: GroundSpec = { width: 640, height: 420, quiet: [{ left: 40, top: 30, width: 260, height: 120 }], glades: [], night: 0, bare: true }

describe('briznas de hierba', () => {
  it('se ordenan por filas, para pintar solo las que se ven', () => {
    const blades = plantTufts([tuft(5, 60), tuft(9, 2, 3), tuft(1, 60, 2), tuft(4, 30)], 100, (i, seed) => noise(i, seed, 1))
    expect(blades.count).toBe(7)
    const rowOf = (blade: number) => blades.roots[blade * BLADE_VERTICES * 2 + 1]
    expect(Array.from({ length: 7 }, (_, i) => rowOf(i))).toEqual([2, 2, 2, 30, 60, 60, 60])
    expect(bladesBetween(blades, 25, 35)).toEqual({ first: 3, count: 1 })
    // Una brizna de fuera puede asomar la punta
    expect(bladesBetween(blades, 60 + BLADE_REACH - 1, 90).count).toBe(3)
    expect(bladesBetween(blades, -50, 500)).toEqual({ first: 0, count: 7 })
    expect(bladesBetween(blades, 200, 300).count).toBe(0)
  })

  it('cada una son dos trazos seguidos, de la raíz a la punta', () => {
    const { traits, rests } = plantTufts([tuft(5, 5)], 10, () => 0.5)
    expect([0, 1, 2, 3].map((i) => traits[i * 4])).toEqual([0, 128, 128, 255])
    const reach = Math.hypot(rests[0], rests[1]) / REST_SCALE
    expect(reach).toBeGreaterThan(3)
    // Ni tumbada del todo se sale del aire que se deja alrededor
    expect(reach * 1.6).toBeLessThan(BLADE_REACH)
  })

  it('en un dibujo nacen solo en lo verde', () => {
    expect(isGrassColor(64, 110, 72, 255)).toBe(true)
    expect(isGrassColor(107, 87, 66, 255)).toBe(false)
    expect(isGrassColor(92, 88, 84, 255)).toBe(false)
    expect(isGrassColor(64, 110, 72, 0)).toBe(false)
    const [cols, rows] = [120, 80]
    const pixels = new Uint8ClampedArray(cols * rows * 4)
    for (let i = 0; i < cols * rows; i++) pixels.set(i % cols < 60 ? [64, 110, 72, 255] : [107, 87, 66, 255], i * 4)
    const { count, roots } = plantOnGreen(pixels, cols, rows, noise)
    expect(count).toBeGreaterThan(200)
    for (let i = 0; i < roots.length; i += 2) expect(roots[i]).toBeLessThan(60)
  })

  it('cubren el suelo entero, más ralas detrás del texto', () => {
    const ground = createGround(spec)
    const { count, roots } = ground.sprout()
    const inside = (left: number, top: number, width: number, height: number) => {
      let found = 0
      for (let i = 0; i < count; i++) {
        const [x, y] = [roots[i * BLADE_VERTICES * 2] * 2, roots[i * BLADE_VERTICES * 2 + 1] * 2]
        if (x >= left && x < left + width && y >= top && y < top + height) found++
      }
      return found / (width * height)
    }
    const open = createGround({ ...spec, quiet: [] }).sprout().count
    expect(count).toBeLessThan(open)
    for (let x = 0; x < 640; x += 160) for (let y = 0; y < 420; y += 140) expect(inside(x, y, 160, 140)).toBeGreaterThan(0.004)
    // El suelo de debajo se queda sin matas pintadas: si no, se verían dobles
    const area = { x: 0, y: 0, width: ground.cols, height: ground.rows }
    expect(createGround({ ...spec, bare: false }).paint(area)).not.toEqual(ground.paint(area))
  })
})
