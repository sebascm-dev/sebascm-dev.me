// How things move: the curves, and what an entrance or an exit does to a mockup
// or to a piece of text at each moment. Times come from animation.ts; here
// everything goes from 0 to 1.

import { createRandom } from './effects'

// ─── Curves ─────────────────────────────────────────────────────────────────

export type CurveId = 'linear' | 'spring' | 'glide' | 'bounce'

export const CURVES: { id: CurveId; label: string }[] = [
  { id: 'linear', label: 'Lineal' },
  { id: 'spring', label: 'Muelle' },
  { id: 'glide', label: 'Suave' },
  { id: 'bounce', label: 'Rebote' },
]

/** Y of a cubic Bézier that goes from (0, 0) to (1, 1), at `x`. */
export function bezier([x1, y1, x2, y2]: readonly [number, number, number, number], x: number): number {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const at = (a: number, b: number, t: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
  let low = 0
  let high = 1
  // Twenty halvings are finer than any screen.
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2
    if (at(x1, x2, middle) < x) low = middle
    else high = middle
  }
  return at(y1, y2, (low + high) / 2)
}

/** Starts slowly, crosses fast and takes its time to stop. */
const GLIDE = [0.5, 0, 0.15, 1] as const
/** A spring that never goes past its place: how fast it gets there. */
const SPRING_SPEED = 7.5
/** One that does, by some 7 %. */
const BOUNCE = { damping: 0.648, speed: 10.3 }

/** Part of the way done at `p`; `bounce` goes past 1 before it stops. */
export function ease(curve: CurveId, p: number): number {
  if (p <= 0) return 0
  if (p >= 1) return 1
  if (curve === 'linear') return p
  if (curve === 'glide') return bezier(GLIDE, p)
  if (curve === 'spring') {
    const x = SPRING_SPEED * p
    // Divided by what it lacks at the end, so that it does arrive.
    return (1 - (1 + x) * Math.exp(-x)) / (1 - (1 + SPRING_SPEED) * Math.exp(-SPRING_SPEED))
  }
  const { damping, speed } = BOUNCE
  const swing = Math.sqrt(1 - damping ** 2)
  const wave = (t: number) => 1 - Math.exp(-damping * speed * t) * (Math.cos(speed * swing * t) + (damping / swing) * Math.sin(speed * swing * t))
  return wave(p) + (1 - wave(1)) * p ** 4
}

/** Part of its time that has gone by when a curve is halfway. */
export function halfway(curve: CurveId): number {
  let low = 0
  let high = 1
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2
    if (ease(curve, middle) < 0.5) low = middle
    else high = middle
  }
  return low
}

/** SVG path of a curve in a box, for its button and for the blocks of the timeline. */
export function curvePath(curve: CurveId, { width, height, from = 0 }: { width: number; height: number; from?: number }): string {
  const points = Array.from({ length: 25 }, (_, i) => {
    const p = i / 24
    return `${round(from + p * width)} ${round(height - ease(curve, p) * height)}`
  })
  return `M${points.join('L')}`
}

const round = (value: number) => Math.round(value * 100) / 100

// ─── Taking turns ───────────────────────────────────────────────────────────

/**
 * Progress of one of several that go one after the other within the same time.
 *
 * @param p Progress of all of them.
 * @param overlap What each one waits for the one before, 0 (none) to 1 (all of it).
 */
export function inTurn(p: number, index: number, count: number, overlap: number): number {
  const length = 1 / (1 + overlap * (count - 1))
  return clamp01((p - index * overlap * length) / length)
}

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
export const lerp = (from: number, to: number, p: number) => from + (to - from) * p

// ─── The mockup ─────────────────────────────────────────────────────────────

/** What is done to a mockup that is not quite there. */
export type MockupLook = {
  opacity: number
  /** In hundredths and a half of the two sides of the canvas together. */
  blur: number
  scale: number
  /** Way to the outside of the canvas on each axis, -1 to 1. */
  awayX: number
  awayY: number
  /** Shift in parts of the height of the canvas. */
  y: number
  /** Part of it in sight, from its left. */
  wipe: number
}

export const STILL: MockupLook = { opacity: 1, blur: 0, scale: 1, awayX: 0, awayY: 0, y: 0, wipe: 1 }

export type MockupMotionId = 'fade' | 'focus' | 'zoom-in' | 'zoom-out' | 'left' | 'right' | 'top' | 'bottom' | 'rise' | 'drop' | 'pop' | 'emerge' | 'reveal'

type MockupMotionPreset = {
  id: MockupMotionId
  /** What it is called when the mockup comes, and when it goes. */
  enter: string
  exit: string
  curve: CurveId
  /** Where it comes from, and where it goes. */
  from: Partial<MockupLook>
}

export const MOCKUP_MOTIONS: MockupMotionPreset[] = [
  { id: 'fade', enter: 'Fundido', exit: 'Fundido', curve: 'linear', from: { opacity: 0 } },
  { id: 'focus', enter: 'Enfocar', exit: 'Desenfocar', curve: 'linear', from: { opacity: 0, blur: 8 } },
  { id: 'zoom-in', enter: 'Acercar', exit: 'Alejar', curve: 'glide', from: { opacity: 0.1, scale: 0.65, blur: 2 } },
  { id: 'zoom-out', enter: 'Alejar', exit: 'Acercar', curve: 'glide', from: { opacity: 0.15, scale: 1.45, blur: 3 } },
  { id: 'left', enter: 'Desde la izquierda', exit: 'Por la izquierda', curve: 'spring', from: { awayX: -1 } },
  { id: 'right', enter: 'Desde la derecha', exit: 'Por la derecha', curve: 'spring', from: { awayX: 1 } },
  { id: 'top', enter: 'Desde arriba', exit: 'Por arriba', curve: 'spring', from: { awayY: -1 } },
  { id: 'bottom', enter: 'Desde abajo', exit: 'Por abajo', curve: 'spring', from: { awayY: 1 } },
  { id: 'rise', enter: 'Subir', exit: 'Hundirse', curve: 'glide', from: { opacity: 0, y: 0.45, blur: 4 } },
  { id: 'drop', enter: 'Caer', exit: 'Elevarse', curve: 'glide', from: { opacity: 0, y: -0.45, scale: 1.08, blur: 2 } },
  { id: 'pop', enter: 'Saltar', exit: 'Encogerse', curve: 'bounce', from: { opacity: 0, scale: 0.45, blur: 1 } },
  { id: 'emerge', enter: 'Emerger', exit: 'Desvanecerse', curve: 'glide', from: { opacity: 0, scale: 0.82, blur: 7 } },
  { id: 'reveal', enter: 'Descubrir', exit: 'Cubrir', curve: 'linear', from: { wipe: 0 } },
]

export const findMockupMotion = (id: MockupMotionId): MockupMotionPreset => MOCKUP_MOTIONS.find((m) => m.id === id) ?? MOCKUP_MOTIONS[0]

/** The mockup at a point of an entrance, from 0 (not there) to 1 (in its place). */
export function mockupLook(id: MockupMotionId, curve: CurveId, p: number): MockupLook {
  if (p >= 1) return STILL
  const done = ease(curve, p)
  const from = { ...STILL, ...findMockupMotion(id).from }
  const mix = (key: keyof MockupLook) => lerp(from[key], STILL[key], done)
  return { opacity: clamp01(mix('opacity')), blur: Math.max(0, mix('blur')), scale: mix('scale'), awayX: mix('awayX'), awayY: mix('awayY'), y: mix('y'), wipe: clamp01(mix('wipe')) }
}

// ─── Text ───────────────────────────────────────────────────────────────────

/** What is done to a letter, a word, a line or the whole block. Lengths are in ems. */
export type TextLook = {
  opacity: number
  x: number
  y: number
  scale: number
  /** In degrees. */
  rotate: number
  blur: number
  /** Part of it in sight, from its left. */
  wipe: number
}

export const PLAIN: TextLook = { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, blur: 0, wipe: 1 }

export type TextUnit = 'letter' | 'word' | 'line' | 'block'

export const TEXT_UNITS: { id: TextUnit; label: string }[] = [
  { id: 'letter', label: 'Letra' },
  { id: 'word', label: 'Palabra' },
  { id: 'line', label: 'Línea' },
  { id: 'block', label: 'Bloque' },
]

export type TextOrder = 'forward' | 'backward' | 'center' | 'random'

export const TEXT_ORDERS: { id: TextOrder; label: string }[] = [
  { id: 'forward', label: 'Del principio al final' },
  { id: 'backward', label: 'Del final al principio' },
  { id: 'center', label: 'Del centro hacia fuera' },
  { id: 'random', label: 'Al azar' },
]

const REVERSED: Record<TextOrder, TextOrder> = { forward: 'backward', backward: 'forward', center: 'center', random: 'random' }
/** The order in which pieces go away for it to look like their coming, played backwards. */
export const reversed = (order: TextOrder): TextOrder => REVERSED[order]

export type TextMotionId =
  | 'fade'
  | 'typewriter'
  | 'focus'
  | 'pop'
  | 'cascade'
  | 'scatter'
  | 'reveal'
  | 'fade-up'
  | 'fade-down'
  | 'slide-left'
  | 'slide-right'
  | 'rise'
  | 'drop'
  | 'zoom-in'
  | 'zoom-out'
  | 'letters-rise'

type TextMotionPreset = {
  id: TextMotionId
  enter: string
  exit: string
  curve: CurveId
  /** What goes at a time unless told otherwise. */
  unit: TextUnit
  /** Part of the time that is dealt out among the pieces, in %; 35 by default. */
  stagger?: number
  from: Partial<TextLook>
}

export const TEXT_MOTIONS: TextMotionPreset[] = [
  { id: 'fade', enter: 'Fundido', exit: 'Fundido', curve: 'glide', unit: 'word', from: { opacity: 0 } },
  { id: 'typewriter', enter: 'Escribir', exit: 'Borrar', curve: 'linear', unit: 'letter', stagger: 100, from: { opacity: 0 } },
  { id: 'focus', enter: 'Enfocar', exit: 'Desenfocar', curve: 'glide', unit: 'word', from: { opacity: 0, blur: 0.5 } },
  { id: 'pop', enter: 'Saltar', exit: 'Encogerse', curve: 'bounce', unit: 'letter', from: { opacity: 0, scale: 0 } },
  { id: 'cascade', enter: 'Cascada', exit: 'Cascada', curve: 'glide', unit: 'letter', from: { opacity: 0, y: -0.7, rotate: -8 } },
  { id: 'scatter', enter: 'Reunirse', exit: 'Dispersarse', curve: 'glide', unit: 'letter', from: { opacity: 0, x: 1.6, y: 1.2, rotate: 45, scale: 0.4 } },
  { id: 'reveal', enter: 'Descubrir', exit: 'Cubrir', curve: 'glide', unit: 'line', from: { wipe: 0 } },
  { id: 'fade-up', enter: 'Subir', exit: 'Bajar', curve: 'glide', unit: 'block', from: { opacity: 0, y: 0.6 } },
  { id: 'fade-down', enter: 'Bajar', exit: 'Subir', curve: 'glide', unit: 'block', from: { opacity: 0, y: -0.6 } },
  { id: 'slide-left', enter: 'Desde la derecha', exit: 'Hacia la derecha', curve: 'glide', unit: 'word', from: { opacity: 0, x: 1.2 } },
  { id: 'slide-right', enter: 'Desde la izquierda', exit: 'Hacia la izquierda', curve: 'glide', unit: 'word', from: { opacity: 0, x: -1.2 } },
  { id: 'rise', enter: 'Emerger', exit: 'Hundirse', curve: 'spring', unit: 'word', from: { opacity: 0, y: 0.8, blur: 0.2 } },
  { id: 'drop', enter: 'Caer', exit: 'Elevarse', curve: 'spring', unit: 'word', from: { opacity: 0, y: -0.8 } },
  { id: 'zoom-in', enter: 'Acercar', exit: 'Alejar', curve: 'glide', unit: 'block', from: { opacity: 0, scale: 0.8 } },
  { id: 'zoom-out', enter: 'Alejar', exit: 'Acercar', curve: 'glide', unit: 'block', from: { opacity: 0, scale: 1.2 } },
  { id: 'letters-rise', enter: 'Letras que suben', exit: 'Letras que bajan', curve: 'spring', unit: 'letter', from: { opacity: 0, y: 0.5 } },
]

export const findTextMotion = (id: TextMotionId): TextMotionPreset => TEXT_MOTIONS.find((m) => m.id === id) ?? TEXT_MOTIONS[0]

/** Which way a piece is thrown when they scatter; always the same for the same piece. */
const thrown = (index: number) => {
  const random = createRandom(index * 7919 + 13)
  const side = () => (random() < 0.5 ? -1 : 1) * (0.35 + 0.65 * random())
  return { x: side(), y: side(), rotate: side() }
}

/** A piece of text at a point of its entrance, from 0 (not there) to 1 (in its place). */
export function textLook(id: TextMotionId, p: number, index: number): TextLook {
  if (p >= 1) return PLAIN
  // Typed letters are there or they are not.
  if (id === 'typewriter') return p > 0 ? PLAIN : { ...PLAIN, opacity: 0 }
  const { curve, from: change } = findTextMotion(id)
  const done = ease(curve, p)
  const way = id === 'scatter' ? thrown(index) : { x: 1, y: 1, rotate: 1 }
  const from = { ...PLAIN, ...change }
  return {
    opacity: clamp01(lerp(from.opacity, 1, done)),
    x: lerp(from.x * way.x, 0, done),
    y: lerp(from.y * way.y, 0, done),
    scale: Math.max(0, lerp(from.scale, 1, done)),
    rotate: lerp(from.rotate * way.rotate, 0, done),
    blur: Math.max(0, lerp(from.blur, 0, done)),
    wipe: clamp01(lerp(from.wipe, 1, done)),
  }
}

/** Turn of each of `count` pieces, from 0 for the first to go to 1 for the last. */
export function turnOf(order: TextOrder, index: number, count: number): number {
  if (count < 2) return 0
  const last = count - 1
  if (order === 'backward') return 1 - index / last
  if (order === 'center') return Math.abs(index - last / 2) / (last / 2)
  if (order === 'random') return shuffled(count)[index] / last
  return index / last
}

const shuffles = new Map<number, number[]>()
/** A deal of the turns that is always the same for as many pieces. */
function shuffled(count: number): number[] {
  const ready = shuffles.get(count)
  if (ready) return ready
  const random = createRandom(count * 104729)
  const turns = Array.from({ length: count }, (_, i) => i)
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[turns[i], turns[j]] = [turns[j], turns[i]]
  }
  shuffles.set(count, turns)
  return turns
}

// ─── Emphasis ───────────────────────────────────────────────────────────────

export type EmphasisId = 'wave' | 'shimmer' | 'twinkle' | 'pulse' | 'grow' | 'shrink'

export const EMPHASES: { id: EmphasisId; label: string; unit: TextUnit; /** Lasts as long as the text, rather than going round. */ whole?: boolean }[] = [
  { id: 'wave', label: 'Onda', unit: 'letter' },
  { id: 'shimmer', label: 'Brillo', unit: 'letter' },
  { id: 'twinkle', label: 'Destellos', unit: 'letter' },
  { id: 'pulse', label: 'Latido', unit: 'block' },
  { id: 'grow', label: 'Crecer', unit: 'block', whole: true },
  { id: 'shrink', label: 'Encoger', unit: 'block', whole: true },
]

export const findEmphasis = (id: EmphasisId) => EMPHASES.find((e) => e.id === id) ?? EMPHASES[0]

/** Pieces between two crests of a wave. */
const WAVELENGTH = { letter: 16, word: 5, line: 3, block: 1 } as const

/**
 * What an emphasis adds to a piece of text.
 *
 * @param turns Times round since the text came, for those that go round.
 * @param through Part of the life of the text gone by, for the others.
 * @param amount Strength in %.
 */
export function emphasisLook(id: EmphasisId, { turns, through, amount, index, unit }: { turns: number; through: number; amount: number; index: number; unit: TextUnit }): TextLook {
  const phase = turns - index / WAVELENGTH[unit]
  /** Up and down, smoothly, once round. */
  const swell = 0.5 - 0.5 * Math.cos(2 * Math.PI * phase)
  const force = amount / 25
  if (id === 'wave') return { ...PLAIN, y: -0.25 * force * swell }
  // A band of light that runs along: what it is not on stays dim.
  if (id === 'shimmer') return { ...PLAIN, opacity: clamp01(1 - 0.62 * Math.min(1, force) * (1 - swell ** 3)) }
  if (id === 'twinkle') {
    const random = createRandom(index * 6151 + 7)
    const own = 0.5 - 0.5 * Math.cos(2 * Math.PI * (turns * (0.7 + 0.6 * random()) + random()))
    return { ...PLAIN, opacity: clamp01(1 - 0.75 * Math.min(1, force) * own ** 2) }
  }
  if (id === 'pulse') return { ...PLAIN, scale: 1 + 0.06 * force * swell }
  return { ...PLAIN, scale: id === 'grow' ? 1 + (amount / 100) * through : 1 + (amount / 100) * (1 - through) }
}

/** Two things done to the same piece at once. */
export const blendLooks = (a: TextLook, b: TextLook): TextLook => ({
  opacity: a.opacity * b.opacity,
  x: a.x + b.x,
  y: a.y + b.y,
  scale: a.scale * b.scale,
  rotate: a.rotate + b.rotate,
  blur: a.blur + b.blur,
  wipe: Math.min(a.wipe, b.wipe),
})
