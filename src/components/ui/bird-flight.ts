// Vuelos de pájaros vistos desde arriba. Módulo puro: decide por dónde cruza cada bandada y
// en cada instante dónde está, hacia dónde mira y qué fotograma de aleteo toca.

export type BirdKind = 'swallow' | 'stork'

interface Point {
  x: number
  y: number
}

export interface BirdSpec {
  kind: BirdKind
  /** Lado del fotograma en píxeles de arte */
  frame: number
  /** Lado en pantalla en píxeles CSS */
  size: number
  /** Velocidad de crucero en px/s */
  speed: number
  flapFps: number
  /** Segundos aleteando y planeando en cada ciclo */
  flapTime: number
  glideTime: number
  /** Amplitud del culebreo lateral */
  wobble: number
}

export const BIRD_FRAMES = 8

export const BIRD_SPECS: Record<BirdKind, BirdSpec> = {
  swallow: { kind: 'swallow', frame: 32, size: 48, speed: 230, flapFps: 20, flapTime: 0.8, glideTime: 0.7, wobble: 16 },
  stork: { kind: 'stork', frame: 64, size: 96, speed: 95, flapFps: 8, flapTime: 2, glideTime: 2.6, wobble: 4 },
}

export interface BirdMember {
  /** Retraso respecto al guía, en segundos */
  delay: number
  /** Separación lateral respecto a la ruta del guía, en px */
  side: number
  /** Desfase del aleteo para que no batan las alas a la vez */
  phase: number
}

export interface Flight {
  spec: BirdSpec
  from: Point
  control1: Point
  control2: Point
  to: Point
  /** Segundos que tarda un pájaro en cruzar */
  duration: number
  members: BirdMember[]
  /** El extremo que está posado en el nido: despega de él o aterriza en él */
  perch?: 'from' | 'to'
}

export interface BirdPose {
  x: number
  y: number
  /** Rumbo en grados (0 = hacia arriba, 90 = hacia la derecha) */
  angle: number
  frame: number
  /** 0 posado, 1 en lo alto: separa la sombra del cuerpo */
  altitude: number
}

/** Fuera de pantalla por este margen se considera fuera de la vista */
const OFFSCREEN = 140
/** Segundos que tarda en ganar o perder altura junto al nido */
const CLIMB = 1.6

export function createFlight(
  viewport: { width: number; height: number },
  random: () => number = Math.random
): Flight {
  const spec = BIRD_SPECS[random() < 0.72 ? 'swallow' : 'stork']
  const { width, height } = viewport
  const fromLeft = random() < 0.5
  const y = () => height * (0.04 + random() * 0.8)

  const from = { x: fromLeft ? -OFFSCREEN : width + OFFSCREEN, y: y() }
  const to = { x: fromLeft ? width + OFFSCREEN : -OFFSCREEN, y: y() }
  const bend = () => (random() - 0.5) * height * 0.7
  const control1 = { x: from.x + (to.x - from.x) * 0.33, y: from.y + bend() }
  const control2 = { x: from.x + (to.x - from.x) * 0.67, y: to.y + bend() }

  // Las golondrinas van en grupos pequeños; la cigüeña, sola
  const count = spec.kind === 'stork' ? 1 : 1 + Math.floor(random() * 3)
  const members: BirdMember[] = Array.from({ length: count }, (_, i) => ({
    delay: i * (0.16 + random() * 0.14),
    side: i === 0 ? 0 : (i % 2 ? 1 : -1) * (26 + random() * 26),
    phase: random() * 2,
  }))

  const chord = Math.hypot(to.x - from.x, to.y - from.y)
  return { spec, from, control1, control2, to, members, duration: (chord * 1.08) / spec.speed }
}

/** Vuelo de la cigüeña que sale del nido (`out`) o vuelve a él (`in`) por el lado derecho */
export function createNestFlight(
  nest: Point,
  viewport: { width: number; height: number },
  direction: 'out' | 'in',
  random: () => number = Math.random
): Flight {
  const spec = BIRD_SPECS.stork
  const far = { x: viewport.width + OFFSCREEN, y: viewport.height * (0.1 + random() * 0.7) }
  const from = direction === 'out' ? nest : far
  const to = direction === 'out' ? far : nest
  const bend = () => (random() - 0.5) * viewport.height * 0.5
  const control1 = { x: from.x + (to.x - from.x) * 0.33, y: from.y + (to.y - from.y) * 0.33 + bend() }
  const control2 = { x: from.x + (to.x - from.x) * 0.67, y: from.y + (to.y - from.y) * 0.67 + bend() }
  const chord = Math.hypot(to.x - from.x, to.y - from.y)
  return {
    spec,
    from,
    control1,
    control2,
    to,
    members: [{ delay: 0, side: 0, phase: 0 }],
    duration: (chord * 1.08) / spec.speed,
    perch: direction === 'out' ? 'from' : 'to',
  }
}

/** Avance por la curva: junto al nido arranca y frena despacio */
function progress(flight: Flight, k: number) {
  if (!flight.perch) return k
  const clamped = Math.max(0, Math.min(1, k))
  return flight.perch === 'from' ? clamped ** 1.5 : 1 - (1 - clamped) ** 1.5
}

function altitudeAt(flight: Flight, time: number) {
  if (!flight.perch) return 1
  const k = Math.max(0, Math.min(1, (flight.perch === 'from' ? time : flight.duration - time) / CLIMB))
  return k * k * (3 - 2 * k)
}

function bezier(flight: Flight, t: number) {
  const { from: a, control1: b, control2: c, to: d } = flight
  const u = 1 - t
  return {
    x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x,
    y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y,
    dx: 3 * u * u * (b.x - a.x) + 6 * u * t * (c.x - b.x) + 3 * t * t * (d.x - c.x),
    dy: 3 * u * u * (b.y - a.y) + 6 * u * t * (c.y - b.y) + 3 * t * t * (d.y - c.y),
  }
}

/** Posición de un miembro de la bandada a los `elapsed` segundos, o null si no está en vuelo */
export function sampleBird(flight: Flight, member: BirdMember, elapsed: number): BirdPose | null {
  const { spec } = flight
  const time = elapsed - member.delay
  if (time < 0 || time > flight.duration) return null

  const altitude = altitudeAt(flight, time)
  const position = (at: number) => {
    const p = bezier(flight, progress(flight, at / flight.duration))
    const length = Math.hypot(p.dx, p.dy) || 1
    // Desplazamiento perpendicular: sitio en la bandada más un culebreo suave
    // Sin culebreo al posarse, para caer justo en el nido
    const offset =
      altitudeAt(flight, at) *
      (member.side +
        Math.sin(at * 2.1 + member.phase * 3) * spec.wobble +
        Math.sin(at * 0.9 + member.phase) * spec.wobble * 0.6)
    return { x: p.x - (p.dy / length) * offset, y: p.y + (p.dx / length) * offset }
  }

  const here = position(time)
  // Al final de un aterrizaje no hay «más adelante»: el rumbo sale de donde venía
  const [behind, ahead] = time + 0.05 <= flight.duration ? [here, position(time + 0.05)] : [position(time - 0.05), here]
  const cycle = (time + member.phase) % (spec.flapTime + spec.glideTime)

  return {
    x: here.x,
    y: here.y,
    angle: (Math.atan2(ahead.x - behind.x, behind.y - ahead.y) * 180) / Math.PI,
    altitude,
    // Despegando y posándose aletea sin planear
    frame:
      altitude < 1
        ? Math.floor(time * spec.flapFps) % BIRD_FRAMES
        : cycle < spec.flapTime
          ? Math.floor(cycle * spec.flapFps) % BIRD_FRAMES
          : 0,
  }
}

export function isFlightOver(flight: Flight, elapsed: number): boolean {
  return elapsed > flight.duration + Math.max(...flight.members.map((m) => m.delay))
}

/** Segundos de cielo vacío entre un vuelo y el siguiente */
export function nextFlightDelay(random: () => number = Math.random): number {
  return 12 + random() * 20
}
