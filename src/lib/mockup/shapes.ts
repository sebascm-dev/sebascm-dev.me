// The Shapes scene: sets of 3D pieces around the mockup, some of them in front.
// The pictures come from scripts/mockup-shapes.mjs.

import type { MockupState } from './state'
import { hexToHsv } from './palette'

export type ShapeSetId = 'glass' | 'pearl' | 'clay' | 'hologram' | 'tubes' | 'inflated' | 'chrome'
export type ShapePiece = { id: string; label: string }
export type ShapeSet = { id: ShapeSetId; label: string; pieces: ShapePiece[] }

const set = (id: ShapeSetId, label: string, pieces: Record<string, string>): ShapeSet => ({
  id,
  label,
  pieces: Object.entries(pieces).map(([piece, name]) => ({ id: piece, label: name })),
})

/**
 * Every set has twelve pieces: the six the compositions start with, from the
 * one that stands out the most to the plainest, and six more to choose from.
 */
export const SHAPE_SETS: ShapeSet[] = [
  set('glass', 'Cristal', {
    ...{ cube: 'Cubo', spring: 'Muelle', pipe: 'Tubo', gem: 'Gema', prism: 'Prisma', ring: 'Aro' },
    ...{ diamond: 'Diamante', column: 'Columna', bowl: 'Cuenco', bubbles: 'Burbujas', pyramid: 'Pirámide', dodecahedron: 'Dodecaedro' },
  }),
  set('pearl', 'Nácar', {
    ...{ trefoil: 'Lazo', geode: 'Geoda', drop: 'Gota', hook: 'Gancho', lens: 'Lente', capsule: 'Cápsula' },
    ...{ infinity: 'Infinito', clover: 'Trébol', planet: 'Planeta', ripple: 'Ondas', hourglass: 'Diábolo', bead: 'Perla' },
  }),
  set('clay', 'Plastilina', {
    ...{ knot: 'Nudo', twist: 'Rosca', daisy: 'Flor', snail: 'Caracol', plus: 'Cruz', pebble: 'Canto rodado' },
    ...{ cursor: 'Cursor', dice: 'Dado', meringue: 'Merengue', mushroom: 'Seta', rainbow: 'Arcoíris', cairn: 'Piedras' },
  }),
  set('hologram', 'Holograma', {
    ...{ ribbon: 'Cinta', pleats: 'Abanico', sparkle: 'Destello', polyhedron: 'Poliedro', spindle: 'Peonza', cone: 'Cono' },
    ...{ lotus: 'Loto', stellation: 'Estrella', gyroscope: 'Giróscopo', corkscrew: 'Tirabuzón', foil: 'Lámina', tower: 'Torre' },
  }),
  set('tubes', 'Tubos', {
    ...{ links: 'Eslabones', ess: 'Ese', wave: 'Onda', arch: 'Arco', frame: 'Marco', triangle: 'Triángulo' },
    ...{ pretzel: 'Pretzel', tangle: 'Ovillo', lasso: 'Lazada', spiral: 'Espiral', clip: 'Clip', zigzag: 'Zigzag' },
  }),
  set('inflated', 'Inflado', {
    ...{ star: 'Estrella', heart: 'Corazón', pumpkin: 'Calabaza', cloud: 'Nube', bolt: 'Rayo', cushion: 'Cojín' },
    ...{ float: 'Flotador', flower: 'Flor', balloon: 'Globo', crown: 'Corona', bubble: 'Bocadillo', candy: 'Caramelo' },
  }),
  set('chrome', 'Cromo', {
    ...{ mercury: 'Mercurio', crossing: 'Cruce', asterisk: 'Asterisco', blossom: 'Flor', moon: 'Luna', sphere: 'Esfera' },
    ...{ spikes: 'Erizo', butterfly: 'Mariposa', gyroid: 'Giroide', torque: 'Aro torcido', chain: 'Cadena', jack: 'Taba' },
  }),
]

export const findShapeSet = (id: string): ShapeSet => SHAPE_SETS.find((s) => s.id === id) ?? SHAPE_SETS[0]

/** Address of the picture of a piece: square, with the piece filling the circle inside. */
export const shapePicture = (setId: ShapeSetId, pieceId: string, mini = false): string => `/images/mockups/formas/${setId}-${pieceId}${mini ? '-mini' : ''}.webp`

type ShapePlace = {
  /** Place of the piece in its set, unless it has been swapped. */
  piece: number
  /** Centre, in % of the canvas. */
  x: number
  y: number
  /** Width, in % of the canvas reach (see `shapeReach`). */
  size: number
  /** Degrees; small ones, or the light would stop coming from above. */
  rotate: number
  /** Distance to the mockup: in front of it when positive. Out of focus as it grows. */
  depth: number
}

const at = (piece: number, x: number, y: number, size: number, depth: number, rotate = 0): ShapePlace => ({ piece, x, y, size, rotate, depth })

/** Pieces that frame the mockup, one or two of them between it and the camera. */
export const SHAPE_COMPOSITIONS: ShapePlace[][] = [
  [at(1, 18, 20, 32, -0.25, 6), at(5, 95, 27, 36, -0.1), at(0, 13, 64, 40, 0.5, -6), at(3, 87, 85, 30, 0.25, 10)],
  [at(5, 56, 10, 30, -0.4), at(1, 14, 24, 32, -0.15), at(3, 96, 28, 32, -0.2, 8), at(2, 32, 86, 36, 0.35, -8), at(0, 96, 80, 38, 0.1, 10)],
  [at(5, 80, 16, 36, -0.3), at(1, 20, 20, 30, -0.35, -8), at(3, 7, 48, 28, 0.15), at(2, 17, 82, 44, 0.6, 6), at(0, 95, 76, 34, 0.1, -8)],
  [at(4, 24, 14, 28, -0.3, -10), at(0, 10, 50, 38, 0.3), at(5, 92, 20, 34, -0.15, 6), at(2, 97, 60, 26, -0.3), at(1, 82, 88, 36, 0.4, 8)],
  [at(1, 11, 34, 34, -0.6, 8), at(4, 92, 16, 28, -0.2), at(0, 20, 80, 34, 0.2, 6), at(2, 94, 84, 50, 0.9, -8)],
]

type ShapesState = Pick<MockupState, 'shapesSet' | 'shapesComposition' | 'shapesPieces'>

export type PlacedShape = Omit<ShapePlace, 'piece'> & { slot: number; piece: ShapePiece }

const wrap = (index: number, length: number) => ((index % length) + length) % length
const compositionOf = (state: ShapesState) => SHAPE_COMPOSITIONS[wrap(state.shapesComposition, SHAPE_COMPOSITIONS.length)]
const piecesOf = (state: ShapesState) => compositionOf(state).map((place, slot) => state.shapesPieces[slot] ?? place.piece)

/** The pieces of the scene, from the furthest to the nearest. */
export function placeShapes(state: ShapesState): PlacedShape[] {
  const { pieces } = findShapeSet(state.shapesSet)
  const chosen = piecesOf(state)
  return compositionOf(state)
    .map((place, slot) => ({ ...place, slot, piece: pieces[wrap(chosen[slot], pieces.length)] }))
    .sort((a, b) => a.depth - b.depth)
}

/**
 * How far from the mockup the pieces go: 1 takes them to the edges of the
 * canvas. They come in to frame a narrow mockup, instead of the empty space at
 * its sides.
 *
 * @param mockupWidth Width of the mockup, in % of the canvas.
 */
export const shapeSpread = ({ hasMockup, hideMockup }: Pick<MockupState, 'hasMockup' | 'hideMockup'>, mockupWidth: number): number =>
  !hasMockup || hideMockup ? 1 : Math.min(1, Math.max(0.6, 0.45 + mockupWidth / 115))

/**
 * The scene as a camera that has come closer sees it: what is nearer grows
 * more than the mockup, and slides further when this is moved.
 *
 * @param closer Times the zoom of the layout.
 */
export function shapeView(depth: number, closer: number): { scale: number; slide: number; opacity: number } {
  const power = 1.2 + 0.4 * depth
  const scale = closer ** power
  return {
    scale,
    slide: power * closer ** (power - 1),
    // The pictures would not hold a closer look: by then most have left the canvas.
    opacity: Math.min(1, Math.max(0, (SHAPE_LIMIT - scale) / 1.5)),
  }
}
/** Times a piece grows before it goes away. */
const SHAPE_LIMIT = 5

/** What sizes are a percentage of: about the same amount of canvas whatever its shape. */
export const shapeReach = (width: number, height: number): number => Math.sqrt(width * height)

/** Blur of a piece as a share of the reach: they are sharp next to the mockup. */
export const shapeBlur = (depth: number): number => Math.max(0, Math.abs(depth) - 0.15) * 0.012

/** Puts a piece of the set, given by its place in it, where another one was. */
export const putShape = (state: ShapesState, slot: number, piece: number): Pick<MockupState, 'shapesPieces'> => ({
  shapesPieces: piecesOf(state).map((current, i) => (i === slot ? piece : current)),
})

/** Another composition. The pieces that were chosen stay, and new ones fill the places they do not reach. */
export function composeShapes(state: ShapesState, index: number): Pick<MockupState, 'shapesComposition' | 'shapesPieces'> {
  const shapesComposition = wrap(index, SHAPE_COMPOSITIONS.length)
  if (state.shapesPieces.length === 0) return { shapesComposition, shapesPieces: [] }
  const shapesPieces = [...state.shapesPieces]
  const free = findShapeSet(state.shapesSet).pieces.flatMap((_, i) => (shapesPieces.includes(i) ? [] : [i]))
  while (shapesPieces.length < SHAPE_COMPOSITIONS[shapesComposition].length) shapesPieces.push(free.shift() ?? 0)
  return { shapesComposition, shapesPieces }
}

/** Another piece in every place of the composition, none of them twice. */
export function shuffleShapes(state: ShapesState, random: () => number = Math.random): Pick<MockupState, 'shapesPieces'> {
  const deck = findShapeSet(state.shapesSet).pieces.map((_, i) => i)
  return {
    shapesPieces: piecesOf(state).map((current) => {
      const others = deck.filter((piece) => piece !== current)
      const dealt = others[Math.floor(random() * others.length)]
      deck.splice(deck.indexOf(dealt), 1)
      return dealt
    }),
  }
}

/** Main hue of the sets of a single colour. */
const SET_HUES: [ShapeSetId, number][] = [
  ['inflated', 14],
  ['glass', 222],
  ['hologram', 262],
  ['tubes', 335],
]

/** The set that goes with a colour, turned towards it when none is close enough. */
export function shapesFor(color: string | undefined): Pick<MockupState, 'shapesSet' | 'shapesHue'> {
  const { h, s } = color ? hexToHsv(color) : { h: 0, s: 0 }
  if (s < 0.15) return { shapesSet: 'chrome', shapesHue: 0 }
  const turn = (from: number) => wrap(h - from + 180, 360) - 180
  const [shapesSet, hue] = SET_HUES.reduce((best, next) => (Math.abs(turn(next[1])) < Math.abs(turn(best[1])) ? next : best))
  const distance = turn(hue)
  return { shapesSet, shapesHue: Math.abs(distance) > 30 ? Math.round(distance) : 0 }
}
