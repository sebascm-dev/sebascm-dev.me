import { describe, expect, it } from 'vitest'
import {
  buildRiverField,
  buildRiverPath,
  findRiverMouth,
  frameRiverMouth,
  labelDrop,
  minBendRadius,
  nearestOnRiver,
  placeRiverBloom,
  placeRiverDecorations,
  riverHalfWidth,
  RIVER_MIN_BEND,
  RIVER_PIXEL,
  RIVER_RATIO_SCALE,
  smoothRiverLevels,
} from '../river-geometry'
import { BIRD_SPECS, createFlight, isFlightOver, sampleBird } from '../bird-flight'
import { DuckController, createEllipticalNavGrid } from '../duck-ai'
import { documentRiver, heroRiver, registerRiver, riverEntry, type DuckRiver } from '../river-store'
import {
  arrivalOpacity,
  decorationGrowth,
  easeFront,
  frontPace,
  hasWaterArrived,
  isRevealOver,
  pointAlong,
  popScale,
  revealFront,
  stepSpray,
  type SprayParticle,
} from '../river-reveal'

// Curva de la más antigua (izquierda) a la de hoy (derecha)
const curve = [
  { x: 0, y: 300 },
  { x: 200, y: 200 },
  { x: 400, y: 300 },
]

describe('cauce del río', () => {
  it('nace en el desagüe del estanque y corre hacia el pasado', () => {
    const path = buildRiverPath(curve, 30, { x: 420, y: 80, half: 24 })
    const first = path.vertices[0]
    const last = path.vertices[path.vertices.length - 1]

    expect(first).toMatchObject({ x: 420, y: 80 })
    expect(first.half).toBe(24) // arranca con la anchura del desagüe
    expect(last).toMatchObject({ x: 0, y: 300, half: 30 })
    expect(path.total).toBeGreaterThan(400)
  })

  it('sin estanque nace en el día de hoy', () => {
    const path = buildRiverPath(curve, 20, null)
    expect(path.vertices[0]).toMatchObject({ x: 400, y: 300 })
  })

  it('da el punto más cercano y el sentido de la corriente', () => {
    const path = buildRiverPath(curve, 20, null)
    const hit = nearestOnRiver(path, 300, 250)

    expect(hit?.distance).toBeLessThan(1)
    expect(hit?.flowX).toBeLessThan(0) // hacia la izquierda
  })

  it('codifica distancia recorrida y distancia al eje en la textura', () => {
    const path = buildRiverPath([{ x: 0, y: 50 }, { x: 1000, y: 50 }], 20, null)
    const { data, cols } = buildRiverField(path, 1000, 100)
    const pixel = (x: number, y: number) => {
      const i = (Math.floor(y / RIVER_PIXEL) * cols + Math.floor(x / RIVER_PIXEL)) * 4
      return { along: data[i] * 256 + data[i + 1], ratio: data[i + 2] / RIVER_RATIO_SCALE, alpha: data[i + 3] }
    }

    expect(pixel(900, 50).along).toBeCloseTo(50, -1) // nace a la derecha
    expect(pixel(100, 50).along).toBeCloseTo(450, -1) // más de 255: usa los dos bytes
    expect(pixel(500, 70).ratio).toBeCloseTo(1, 0)
    expect(pixel(500, 5).alpha).toBe(0)
  })

  it('reparte las orillas siempre igual, fuera del agua y respetando los claros', () => {
    const path = buildRiverPath([{ x: 0, y: 200 }, { x: 1500, y: 200 }], 30, null)
    const decorations = placeRiverDecorations(path)

    expect(decorations.length).toBeGreaterThan(20)
    expect(placeRiverDecorations(path)).toEqual(decorations)
    expect(decorations.every((d) => Math.abs(d.y - 200) > 27)).toBe(true)

    const cleared = placeRiverDecorations(path, [{ x: 750, y: 200, radius: 200 }])
    expect(cleared.every((d) => Math.hypot(d.x - 750, d.y - 200) >= 200)).toBe(true)
  })

  it('no baraja las piedras si el cauce se mueve unos píxeles', () => {
    const place = (y: number) =>
      placeRiverDecorations(buildRiverPath([{ x: 0, y }, { x: 1500, y }], 30, null)).map(({ kind, x, variant }) => ({ kind, x, variant }))
    expect(place(203)).toEqual(place(200))
  })

  it('hace brotar juncos y flores bajo el río según la actividad', () => {
    const path = buildRiverPath([{ x: 0, y: 200 }, { x: 1500, y: 200 }], 30, null)
    const lush = placeRiverBloom(path, () => 1)

    expect(placeRiverBloom(path, () => 0)).toEqual([])
    expect(lush.length).toBeGreaterThan(placeRiverBloom(path, () => 0.3).length)
    expect(lush.every((d) => d.y > 200 + 30)).toBe(true)
    expect(placeRiverBloom(path, (x) => (x > 750 ? 1 : 0)).every((d) => d.x > 730)).toBe(true)
  })

  it('ensancha el río con la pantalla, dentro de unos límites', () => {
    expect(riverHalfWidth(390)).toBe(8)
    expect(riverHalfWidth(2560)).toBe(30)
  })
})

describe('meandros amplios', () => {
  // Año con picos bruscos de un día para otro, como los commits de verdad
  const levels = Array.from({ length: 365 }, (_, i) => 3 + 2.5 * Math.sin(i / 7) + (i % 11 === 0 ? 3 : 0))
  const toPoints = (values: number[], stepX: number, stepY: number) =>
    values.map((value, i) => ({ x: i * stepX, y: -value * stepY }))

  it.each([
    ['2560', 2560, 30],
    ['1440', 1440, 17],
    ['móvil', 390, 8],
  ])('respeta el radio mínimo de giro a %s px', (_, width, half) => {
    const stepX = width / 364
    const smooth = smoothRiverLevels(levels, half, stepX, 40)
    // Con una ventana más fina que la del propio filtro tampoco aparecen quiebros
    expect(minBendRadius(toPoints(smooth, stepX, 40), half * 0.6)).toBeGreaterThan(half * 2.6)
    expect(minBendRadius(toPoints(smooth, stepX, 40), half)).toBeGreaterThanOrEqual(half * RIVER_MIN_BEND)
  })

  it('no mueve el día de hoy y conserva la forma general', () => {
    const slow = Array.from({ length: 365 }, (_, i) => 4 + 3 * Math.sin((i / 365) * Math.PI * 4) + (i % 2))
    const smooth = smoothRiverLevels(slow, 30, 7, 60)
    expect(smooth[364]).toBeCloseTo(slow[364], 5)
    expect(smooth[45]).toBeGreaterThan(smooth[137] + 3) // más commits, río más arriba
    expect(Math.min(...smooth)).toBeGreaterThanOrEqual(0)
  })

  it('mide el radio de una circunferencia y da infinito en una recta', () => {
    const circle = Array.from({ length: 60 }, (_, i) => ({ x: 100 * Math.cos(i / 20), y: 100 * Math.sin(i / 20) }))
    expect(minBendRadius(circle, 30)).toBeCloseTo(100, 3)
    expect(minBendRadius([0, 50, 100].map((x) => ({ x, y: 0 })), 30)).toBe(Infinity)
  })

  it('el arroyo que baja del estanque enlaza con la gráfica sin quiebros', () => {
    const flat = Array.from({ length: 100 }, (_, i) => ({ x: i * 7, y: 700 }))
    const path = buildRiverPath(flat, 30, { x: 693 + 78, y: 345, half: 28 })
    expect(minBendRadius(path.vertices, 30)).toBeGreaterThan(30 * 2.5)
  })

  it('no amontona piedras en la orilla interior de una curva', () => {
    // Media vuelta de radio 100 con el agua a 30 px del eje
    const bend = Array.from({ length: 80 }, (_, i) => {
      const angle = (i / 79) * Math.PI
      return { x: 500 + 100 * Math.cos(angle), y: 500 - 100 * Math.sin(angle) }
    })
    for (let seed = 1; seed <= 20; seed++) {
      const inside = placeRiverDecorations(buildRiverPath(bend, 30, null), [], seed)
        .filter((d) => Math.hypot(d.x - 500, d.y - 500) < 100)
      inside.forEach((a, i) =>
        inside.slice(i + 1).forEach((b) =>
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.size + b.size) * 0.5)
        )
      )
    }
  })

  it('baja más los rótulos en los tramos en pendiente', () => {
    const flat = Array.from({ length: 50 }, (_, i) => ({ x: i * 10, y: 100 }))
    const steep = flat.map((p) => ({ x: p.x, y: p.x * 0.6 }))
    expect(labelDrop(flat, 25, 30, 80)).toBe(30)
    expect(labelDrop(steep, 25, 30, 80)).toBeGreaterThan(50)
  })
})

describe('erosión: el agua abre el cauce', () => {
  const path = buildRiverPath([{ x: 0, y: 200 }, { x: 1000, y: 200 }], 20, null)

  it('avanza siempre, sin prisa al arrancar, y recorre todo el río en unos 6 s', () => {
    let previous = -1
    for (let t = 0; t < 7.1; t += 0.1) {
      const front = revealFront(t, 4000)
      expect(front).toBeGreaterThanOrEqual(previous)
      previous = front
    }
    expect(revealFront(0, 4000)).toBe(0)
    expect(revealFront(5, 4000)).toBeLessThan(4000)
    expect(revealFront(6.2, 4000)).toBeGreaterThan(4000)
    expect(revealFront(20, 4000)).toBe(Infinity)
    expect(isRevealOver(Infinity)).toBe(true) // movimiento reducido
    expect(easeFront(1)).toBeCloseTo(1)
  })

  it('distingue la orilla exterior de la interior en las curvas', () => {
    // Arco cuyo centro está abajo: la orilla de arriba es la exterior
    const arc = Array.from({ length: 80 }, (_, i) => {
      const angle = Math.PI - (i / 79) * Math.PI
      return { x: 250 + 120 * Math.cos(angle), y: 250 - 120 * Math.sin(angle) }
    })
    const { data, cols } = buildRiverField(buildRiverPath(arc, 20, null), 500, 400)
    const bend = (x: number, y: number) => data[(Math.floor(y / RIVER_PIXEL) * cols + Math.floor(x / RIVER_PIXEL)) * 4 + 3]
    expect(bend(250, 108)).toBeGreaterThan(150)
    expect(bend(250, 152)).toBeLessThan(106)
    expect(bend(250, 152)).toBeGreaterThan(0) // el 0 se reserva para «fuera del río»
  })

  it('localiza el frente sobre el eje y nada fuera del cauce', () => {
    expect(pointAlong(path, 250)).toMatchObject({ x: 750, y: 200, half: 20, flowX: -1 })
    expect(pointAlong(path, 1001)).toBeNull()
    expect(pointAlong(path, -1)).toBeNull()
  })

  it('saca las piedras cuando las rebasa el agua', () => {
    expect(decorationGrowth(500, 400, 700)).toBe(0)
    expect(decorationGrowth(500, 600, 700)).toBeGreaterThan(0)
    expect(decorationGrowth(500, Infinity, 700)).toBe(1)
    expect(popScale(0)).toBe(0)
    expect(popScale(0.7)).toBeGreaterThan(1) // rebote
    expect(popScale(1)).toBe(1)
  })

  it('los rótulos se ven enteros si no hay animación en marcha', () => {
    expect(arrivalOpacity(123.4)).toContain('var(--river-front, 1000000) - 123')
  })

  it('lanza terrones y gotas desde el frente, sin pasarse, y todos acaban cayendo', () => {
    const front = pointAlong(path, 500)!
    let particles: SprayParticle[] = []
    for (let i = 0; i < 200; i++) particles = stepSpray(particles, 0.016, front, frontPace(4000), Math.random)
    expect(particles.length).toBeGreaterThan(10)
    expect(particles.length).toBeLessThanOrEqual(90)
    expect(particles.every((p) => p.z >= 0)).toBe(true)

    for (let i = 0; i < 100; i++) particles = stepSpray(particles, 0.016, null, frontPace(4000), Math.random)
    expect(particles).toEqual([])
  })

  it('el pato no encuentra agua donde todavía no ha llegado', () => {
    let front = 300
    const unregister = registerRiver({
      element: document.createElement('div'),
      path,
      front: () => front,
      addRipple: () => {},
    })
    expect(hasWaterArrived(290, front)).toBe(false) // recién abierto: aún es un reguero
    expect(heroRiver.sample(800, 200)).not.toBeNull()
    expect(heroRiver.sample(300, 200)).toBeNull()
    expect(heroRiver.pickPoint(300, 200, () => 0)).toBeNull()

    front = Infinity
    expect(heroRiver.sample(300, 200)).not.toBeNull()
    unregister()
    expect(heroRiver.sample(300, 200)).toBeNull()
  })
})

describe('boca del río bajo el prado', () => {
  // Cauce en pendiente: baja hacia la izquierda, como el de la portada
  const path = buildRiverPath(Array.from({ length: 101 }, (_, i) => ({ x: i * 10, y: 500 - i * 2 })), 30, null)
  const mouth = findRiverMouth(path, 400, 70)!

  it('se abre en la orilla de arriba, perpendicular al cauce', () => {
    expect(mouth.normalY).toBeLessThan(0)
    expect(mouth.normalX * 10 + mouth.normalY * -2).toBeCloseTo(0, 5)
    expect(Math.hypot(mouth.shoreX - mouth.x, mouth.shoreY - mouth.y)).toBeCloseTo(30, 5)
    expect(findRiverMouth(path, 5000, 70)).toBeNull()
  })

  it('no deja piedras en el paso y lo enmarca por los dos lados, siempre en tierra', () => {
    const framed = frameRiverMouth(path, mouth, placeRiverDecorations(path))
    const inland = framed.filter((d) => (d.x - mouth.x) * mouth.normalX + (d.y - mouth.y) * mouth.normalY > 0)
    const near = inland.filter((d) => Math.abs(d.along - mouth.along) < mouth.reach * 1.75)

    expect(near.every((d) => Math.abs(d.along - mouth.along) > mouth.reach)).toBe(true)
    expect(near.some((d) => d.along < mouth.along)).toBe(true)
    expect(near.some((d) => d.along > mouth.along)).toBe(true)
    expect(near.every((d) => nearestOnRiver(path, d.x, d.y)!.distance > 30)).toBe(true)
  })

  it('da el punto de entrada en pantalla: agua donde se flota y arena delante', () => {
    let front = 0
    const unregister = registerRiver({
      element: { getBoundingClientRect: () => ({ left: 0, top: -120 }) } as Element,
      path, mouth, front: () => front, addRipple: () => {},
    })
    expect(riverEntry()!.ready).toBe(false)
    front = Infinity
    const entry = riverEntry()!
    expect(entry.ready).toBe(true)
    expect(entry.water.y).toBeCloseTo(mouth.y - 120 + mouth.normalY * 18, 5) // sigue al scroll
    expect(heroRiver.sample(entry.water.x, entry.water.y)).not.toBeNull()
    expect(heroRiver.sample(entry.land.x, entry.land.y)).toBeNull()
    unregister()
    expect(riverEntry()).toBeNull()
  })
})

describe('vuelos de pájaros', () => {
  const viewport = { width: 1440, height: 900 }

  it('cruzan la pantalla de un lado a otro y terminan', () => {
    const flight = createFlight(viewport, () => 0.3)
    const [leader] = flight.members
    const start = sampleBird(flight, leader, 0)!
    const end = sampleBird(flight, leader, flight.duration)!

    expect(Math.abs(end.x - start.x)).toBeGreaterThan(viewport.width)
    expect(isFlightOver(flight, flight.duration * 0.5)).toBe(false)
    expect(isFlightOver(flight, flight.duration + 5)).toBe(true)
  })

  it('miran hacia donde vuelan y alternan aleteo con planeo', () => {
    const flight = createFlight(viewport, () => 0.3) // entra por la izquierda
    const member = { delay: 0, side: 0, phase: 0 }
    const flapping = sampleBird(flight, member, 0.2)!
    const gliding = sampleBird(flight, member, BIRD_SPECS.swallow.flapTime + 0.1)!

    expect(flapping.angle).toBeGreaterThan(0) // rumbo al este
    expect(flapping.angle).toBeLessThan(180)
    expect(flapping.frame).toBeGreaterThan(0)
    expect(gliding.frame).toBe(0)
  })
})

describe('pato en el río', () => {
  // Río horizontal en y = 500 que corre hacia la izquierda
  const river: DuckRiver = {
    sample: (x, y) => (Math.abs(y - 500) < 25 ? { x, y: 500, flowX: -1, flowY: 0 } : null),
    pickPoint: () => null,
    ripple: () => {},
  }

  it('flota donde hay río y la corriente lo arrastra', () => {
    const duck = new DuckController({
      nav: createEllipticalNavGrid(),
      river,
      viewport: { width: 1440, height: 900 },
      random: () => 0.9,
    })
    duck.startGrab(700, 500)
    for (let i = 0; i < 60; i++) duck.update(0.016)
    duck.endGrab()
    for (let i = 0; i < 20; i++) duck.update(0.016)

    const landed = duck.update(0.016)
    for (let i = 0; i < 60; i++) duck.update(0.016)
    const later = duck.update(0.016)

    expect(landed.inWater).toBe(true)
    expect(later.x).toBeLessThan(landed.x - 10)
  })
})

describe('el río visto desde la página', () => {
  it('pregunta en coordenadas de ventana y responde en las del documento', () => {
    const asked: number[] = []
    const screen: DuckRiver = {
      sample: (x, y) => (asked.push(y), { x, y: 100, flowX: -1, flowY: 0 }),
      pickPoint: (x, y) => (asked.push(y), { x, y: 120 }),
      ripple: (_x, y) => void asked.push(y),
      course: () => ({ points: [{ x: 0, y: 10, half: 20 }], water: { x: 1, y: 20 }, land: { x: 2, y: 30 } }),
    }
    const page = documentRiver(screen, () => 300)

    expect(page.sample(5, 400)).toEqual({ x: 5, y: 400, flowX: -1, flowY: 0 })
    expect(page.pickPoint(5, 500, Math.random)).toEqual({ x: 5, y: 420 })
    page.ripple(5, 650, 1)
    expect(asked).toEqual([100, 200, 350])
    expect(page.course?.()).toEqual({ points: [{ x: 0, y: 310, half: 20 }], water: { x: 1, y: 320 }, land: { x: 2, y: 330 } })
  })
})
