// Photos for the backdrop: a hand-picked selection that is searched right here,
// in Spanish or English, and ordered by how well each one goes with the
// screenshot. `scripts/mockup-photos.mjs` writes the index.

import { hexToOklab, type Lab } from './color'
import { analysePalette } from './palette'

export type Photo = {
  id: string
  author: string
  /** Where it comes from, with its licence. */
  link: string
  /** Width over height. */
  aspect: number
  thumb: string
  full: string
}

export type IndexedPhoto = Photo & { colors: Lab[]; words: string[] }

/** What a photo can be of, with the words that find it. The first one names it. */
export const PHOTO_THEMES = {
  sea: 'mar playa océano costa ola agua isla sea beach ocean coast wave water',
  lake: 'lago río cascada agua fiordo lake river waterfall water',
  mountain: 'montaña pico sierra cordillera valle roca acantilado mountain peak valley cliff rock',
  snow: 'nieve nevado invierno hielo glaciar frío snow winter ice cold',
  forest: 'bosque árbol selva pino otoño forest tree woods autumn',
  field: 'campo pradera prado hierba trigo colina field grass meadow hill',
  plants: 'planta flor hoja naturaleza plant flower leaf nature',
  dunes: 'duna desierto arena cañón dune sand desert canyon',
  sky: 'cielo nube horizonte sky cloud horizon',
  sunset: 'atardecer amanecer puesta sol ocaso alba sunset sunrise sun',
  night: 'noche estrella aurora galaxia espacio cosmos luna night star galaxy space moon',
  fog: 'niebla bruma neblina fog mist',
  city: 'ciudad edificio calle urbano rascacielos puente city building street skyline urban bridge',
  geometric: 'geométrico geometría arquitectura línea simetría estructura geometric architecture line',
  abstract: 'abstracto luz luces bokeh desenfoque movimiento abstract light blur',
  texture: 'textura superficie patrón aéreo madera texture pattern surface aerial wood',
  minimal: 'minimal minimalista limpio liso simple vacío clean simple empty plain',
  road: 'carretera camino vía ruta sendero viaje road path trail travel',
} as const
export type PhotoTheme = keyof typeof PHOTO_THEMES

/** `photos.json`: each photo tells its colours, from most to least, and its themes, as a letter each. */
export type PhotoIndex = {
  themes: string[]
  photos: (string | number)[][]
}
type Row = [id: number, page: string, author: string, width: number, height: number, colors: string, themes: string]

/** Longest side asked for: enough for the largest export without a needless download. */
const FULL_WIDTH = 3840
/** Twice the width they are shown at. */
const THUMB_WIDTH = 160

/** What it takes to ask for a photo at any size. */
export type PhotoSource = { id: number; width: number; height: number }

const photoUrl = ({ id, width, height }: PhotoSource, wanted: number) => {
  const w = Math.min(wanted, width, FULL_WIDTH)
  // The service squeezes WebP so much that skies come out in blocks.
  return `https://picsum.photos/id/${id}/${w}/${Math.round((w * height) / width)}.${wanted > PREVIEW_WIDTH ? 'jpg' : 'webp'}`
}

const PREVIEW_WIDTH = 480
/**
 * Width a backdrop is asked for, up to each width it has to fill. They are few,
 * so that what is on screen shares its files, and the big ones have pixels to
 * spare, which smooths out their compression.
 */
const BACKDROP_WIDTHS: [until: number, width: number][] = [
  [THUMB_WIDTH, THUMB_WIDTH],
  [PREVIEW_WIDTH, PREVIEW_WIDTH],
  [1280, 1920],
  [1920, 2880],
  [Infinity, FULL_WIDTH],
]

/**
 * A photo as a CSS background that fills its box, over a smaller copy of itself
 * that arrives first and over `under`, which needs no connection.
 *
 * @param box Pixels it has to fill.
 */
export function photoBackdrop(photo: PhotoSource, box: { width: number; height: number }, under: string): string {
  const needed = Math.max(box.width, (box.height * photo.width) / photo.height)
  const [, width] = BACKDROP_WIDTHS.find(([until]) => needed <= until)!
  const layer = (w: number) => `url("${photoUrl(photo, w)}") center / cover no-repeat`
  return [layer(width), ...(width > PREVIEW_WIDTH ? [layer(PREVIEW_WIDTH)] : []), under].join(', ')
}

// ─── Colours ────────────────────────────────────────────────────────────────

/** Up to which hue (OKLCH degrees) each name goes: when pale, as such and when dark. */
const HUES: [until: number, pale: string, plain: string, dark: string][] = [
  [12, 'rosa claro', 'rosa', 'burdeos'],
  [42, 'salmón', 'rojo', 'granate'],
  [78, 'albaricoque', 'naranja', 'marrón'],
  [112, 'crema', 'amarillo', 'ocre'],
  [155, 'verde claro', 'verde', 'verde oscuro'],
  [205, 'verde agua', 'turquesa', 'verde azulado'],
  [245, 'celeste', 'azul cielo', 'azul petróleo'],
  [285, 'azul claro', 'azul', 'azul marino'],
  [322, 'lavanda', 'morado', 'violeta oscuro'],
  [360, 'rosa claro', 'fucsia', 'ciruela'],
]

function nameOf([lightness, a, b]: Lab): string {
  const chroma = Math.hypot(a, b)
  if (chroma < 0.022 || lightness > 0.97 || lightness < 0.14) return lightness > 0.94 ? 'blanco' : lightness > 0.78 ? 'gris claro' : lightness > 0.5 ? 'gris' : lightness > 0.27 ? 'gris oscuro' : lightness > 0.14 ? 'casi negro' : 'negro'
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360
  // Sand and wood are orange by hue, but nobody calls them that.
  if (chroma < 0.085 && hue > 30 && hue < 112) return lightness > 0.86 ? 'crema' : lightness > 0.62 ? 'beige' : 'marrón'
  const [, pale, plain, dark] = HUES.find(([until]) => hue < until) ?? HUES[0]
  return lightness > 0.8 && chroma < 0.135 ? pale : lightness > 0.46 ? plain : dark
}

/** What anyone would call a colour. */
export const colorName = (hex: string) => nameOf(hexToOklab(hex))

/** Lightness counts for less: a photo has every shade of its colours. */
const apart = (x: Lab, y: Lab) => Math.hypot((x[0] - y[0]) * 0.5, x[1] - y[1], x[2] - y[2])
/** What each step down the colours of a photo costs, since they cover less of it. */
const RANK_COST = 0.03

const costOf = ({ colors }: IndexedPhoto, target: Lab) => Math.min(...colors.map((color, i) => apart(color, target) + i * RANK_COST))

/** The photos, those closest to all the colours first. */
export function photosLike(photos: IndexedPhoto[], colors: string[]): IndexedPhoto[] {
  const targets = colors.map(hexToOklab)
  const cost = new Map(photos.map((p) => [p, targets.reduce((sum, t) => sum + costOf(p, t), 0)]))
  return [...photos].sort((a, b) => cost.get(a)! - cost.get(b)!)
}

/** The colours of a screenshot a photo should go with. */
export function photoColors(palette: string[]): string[] {
  if (palette.length === 0) return []
  const { brand, dominant } = analysePalette(palette)
  return brand.length > 0 ? brand.slice(0, 3) : [dominant]
}

// ─── Search ─────────────────────────────────────────────────────────────────

const plainText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
const wordsOf = (text: string) => plainText(text).split(/[^a-z0-9]+/).filter(Boolean)
/** Singular and plural are the same thing here. */
const stem = (word: string) => (word.length > 4 ? word.replace(/(es|s)$/, '') : word)
/** Words that say nothing about what is in the photo. */
const NOISE = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'un', 'una', 'y', 'con', 'en', 'a', 'al', 'foto', 'fotos', 'fondo', 'fondos', 'background', 'photo', 'and', 'of', 'the'])

/** Words for how light it is as a whole; the first colours cover the most. */
function toneWords(colors: Lab[]): string {
  const weights = colors.map((_, i) => 1 / (i + 1))
  const mean = (read: (color: Lab) => number) => colors.reduce((sum, c, i) => sum + read(c) * weights[i], 0) / weights.reduce((a, b) => a + b, 0)
  const lightness = mean((c) => c[0])
  const grey = mean((c) => Math.hypot(c[1], c[2])) < 0.018 ? ' monocromo gris' : ''
  return (lightness < 0.36 ? 'oscuro mate negro dark matte' : lightness > 0.76 ? 'claro luminoso blanco light bright' : '') + grey
}

export function readPhotos({ themes: names, photos }: PhotoIndex): IndexedPhoto[] {
  return (photos as Row[]).map(([id, page, author, width, height, hexes, letters]) => {
    const source = { id, width, height }
    const colors = (hexes.match(/.{6}/g) ?? []).map((hex) => hexToOklab(`#${hex}`))
    const themes = [...letters].map((letter) => PHOTO_THEMES[names[letter.charCodeAt(0) - 97] as PhotoTheme])
    return {
      id: String(id),
      author,
      link: `https://unsplash.com/photos/${page}`,
      aspect: width / height,
      thumb: photoUrl(source, THUMB_WIDTH),
      full: photoUrl(source, FULL_WIDTH),
      colors,
      // Its colours are the two that cover the most, and whatever else is vivid.
      words: wordsOf([...themes, ...colors.filter(([, a, b], i) => i < 2 || Math.hypot(a, b) > 0.07).map(nameOf), toneWords(colors), author].join(' ')),
    }
  })
}

/** The photos that match every word, in the order they came. */
export function searchPhotos(photos: IndexedPhoto[], query: string): IndexedPhoto[] {
  const wanted = wordsOf(plainText(query).replace('blanco y negro', 'monocromo'))
    .filter((word) => !NOISE.has(word))
    .map(stem)
  return photos.filter(({ words }) => wanted.every((word) => words.some((w) => w.startsWith(word))))
}
