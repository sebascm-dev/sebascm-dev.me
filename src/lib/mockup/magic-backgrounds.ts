// "Magic" backgrounds: every one is made with the colours of the screenshot.
// No model involved — the palette is read from its pixels and these recipes
// decide which colour plays which part, instantly, offline and for free.

import type { BackgroundPreset, BackgroundTone } from './catalog'
import { blend, hexToOklab, lightnessAndChroma, shade, turnHue } from './color'
import { createRandom } from './effects'
import { bands, glows, mesh, paintingFallback, type Painting } from './painting'
import { analysePalette } from './palette'

export const MAGIC_FAMILIES = [
  { id: 'color', label: 'Colores' },
  { id: 'aurora', label: 'Auroras' },
  { id: 'mesh', label: 'Mallas' },
  { id: 'texture', label: 'Texturas' },
] as const

export type MagicFamilyId = (typeof MAGIC_FAMILIES)[number]['id']

/** The parts colours play in a background. */
type Cast = {
  /** Main colours, ready to fill a canvas: neither murky nor washed out. */
  a: string
  b: string
  c: string
  /** Shades of the main colour, from nearly black to nearly white. */
  night: string
  deep: string
  mid: string
  soft: string
  pale: string
  paper: string
  /** Same ends for the second colour. */
  deepB: string
  softB: string
  paleB: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
/** Moves a colour into the range where its hue shows. */
const lively = (hex: string) => shade(hex, clamp(lightnessAndChroma(hex).lightness, 0.52, 0.82))

/**
 * The first colour, then always the one least like those already taken: a
 * screenshot with three oranges and a teal gives orange and teal, not two
 * oranges.
 */
function spread(colors: string[]): string[] {
  const labs = new Map(colors.map((hex) => [hex, hexToOklab(hex)]))
  // Hue tells colours apart more than lightness does.
  const distance = (x: string, y: string) => {
    const [p, q] = [labs.get(x)!, labs.get(y)!]
    return Math.hypot((p[0] - q[0]) * 0.35, p[1] - q[1], p[2] - q[2])
  }
  const [first, ...rest] = colors
  const picked = [first]
  while (rest.length > 0) {
    const nearest = rest.map((hex) => Math.min(...picked.map((other) => distance(hex, other))))
    picked.push(...rest.splice(nearest.indexOf(Math.max(...nearest)), 1))
  }
  return picked
}

/**
 * Hands out the parts. The turn passes the lead to the next colour, so the same
 * recipe gives another background from the same screenshot.
 */
function cast(palette: string[], turn: number): Cast {
  const { brand } = analysePalette(palette)
  // A black-and-white screenshot stays black and white: greys lead instead.
  const leads = brand.length > 0 ? spread(brand) : [...palette].sort((x, y) => Math.abs(lightnessAndChroma(x).lightness - 0.6) - Math.abs(lightnessAndChroma(y).lightness - 0.6)).slice(0, 3)
  const at = (i: number) => leads[(turn + i) % leads.length]
  const a = lively(at(0))
  const muted = brand.length === 0
  const step = muted ? 0.16 : 0
  // Few colours to choose from: neighbours of the lead keep it company.
  const b = leads.length > 1 ? lively(at(1)) : shade(turnHue(a, turn % 2 ? -30 : 30), clamp(lightnessAndChroma(a).lightness + (turn % 2 ? -0.06 : 0.08) - step, 0.35, 0.85))
  const c = leads.length > 2 ? lively(at(2)) : shade(turnHue(a, turn % 2 ? 36 : -36), clamp(lightnessAndChroma(a).lightness - 0.06 + step, 0.4, 0.9))
  return {
    a,
    b,
    c,
    night: shade(a, 0.14, 0.4),
    deep: shade(a, 0.32, 0.85),
    mid: shade(a, 0.5),
    soft: shade(a, 0.8, 0.8),
    pale: shade(a, 0.92, 0.42),
    paper: shade(a, 0.975, 0.16),
    deepB: shade(b, 0.32, 0.85),
    softB: shade(b, 0.8, 0.8),
    paleB: shade(b, 0.92, 0.42),
  }
}

type Recipe = [label: string, base: string, painting: Painting]

/** Light over a horizon: ramps that lean and bend, and glows in the dark. */
function auroras({ a, b, c, night, deep, mid, soft, pale, paper, deepB, softB, paleB }: Cast, flip: boolean): Recipe[] {
  const side = flip ? -1 : 1
  return [
    ['Horizonte', mid, bands([[night, 0.02], [deep, 0.26], [a, 0.5], [pale, 0.6], [b, 0.8]], { bend: 0.13 * side, waves: 3.2, phase: 0.4, length: 1.15 })],
    ['Marea', mid, bands([[night, 0.06], [mid, 0.36], [soft, 0.5], [a, 0.62], [b, 0.95]], { bend: -0.17 * side, waves: 2.6, phase: 0.9, length: 1.2, fan: 0.35 * side })],
    ['Corriente', a, bands([[deep, 0.04], [a, 0.34], [paleB, 0.47], [b, 0.6], [deepB, 0.98]], { angle: 28 * side, bend: 0.12, waves: 3.8, phase: -0.6, length: 1.35 })],
    ['Ladera', mid, bands([[night, 0.1], [deep, 0.36], [a, 0.58], [pale, 0.72], [soft, 0.95]], { angle: 42 * side, length: 1.5 })],
    ['Filo', deep, bands([[night, 0.24], [deep, 0.42], [a, 0.52], [pale, 0.57], [deep, 0.72], [night, 0.96]], { angle: 38 * side, bend: 0.05, waves: 2.2, length: 1.5 })],
    ['Cruce', b, bands([[deepB, 0.02], [b, 0.32], [paleB, 0.5], [a, 0.72], [deep, 1]], { angle: -36 * side, length: 1.55, fan: 0.25 })],
    ['Diagonal', a, bands([[a, 0.08], [soft, 0.42], [softB, 0.58], [b, 0.92]], { angle: 48 * side, length: 1.6 })],
    ['Arco', mid, bands([[night, 0.12], [deep, 0.38], [a, 0.56], [pale, 0.68], [paper, 0.86]], { arc: -0.55, length: 1.15, offset: -0.06 })],
    ['Brasa', night, glows(night, [{ color: deep, x: 0, y: 0.5, rx: 1.3, ry: 1 }, { color: a, x: 0, y: 0.56, rx: 0.95, ry: 0.62 }, { color: soft, x: 0, y: 0.6, rx: 0.62, ry: 0.34 }, { color: pale, x: 0, y: 0.62, rx: 0.36, ry: 0.2 }])],
    ['Amanecer', night, glows(night, [{ color: deepB, x: -0.3 * side, y: 0.45, rx: 1, ry: 0.95 }, { color: deep, x: 0.4 * side, y: 0.5, rx: 0.9, ry: 0.9 }, { color: b, x: -0.38 * side, y: 0.56, rx: 0.72, ry: 0.6 }, { color: a, x: 0.36 * side, y: 0.6, rx: 0.74, ry: 0.6 }, { color: pale, x: 0.04 * side, y: 0.66, rx: 0.5, ry: 0.26 }])],
    ['Resplandor', night, glows(shade(a, 0.09, 0.3), [{ color: mid, x: 0, y: 0.62, rx: 1.5, ry: 0.7 }, { color: soft, x: 0, y: 0.72, rx: 1.1, ry: 0.42 }])],
    ['Dos luces', night, glows(night, [{ color: a, x: -0.52 * side, y: -0.52, rx: 0.75, ry: 0.75 }, { color: b, x: 0.52 * side, y: 0.52, rx: 0.75, ry: 0.75 }])],
    ['Cenital', mid, glows(deep, [{ color: a, x: 0, y: -0.42, rx: 1.1, ry: 0.72 }, { color: soft, x: 0, y: -0.58, rx: 0.72, ry: 0.42 }, { color: pale, x: 0, y: -0.68, rx: 0.42, ry: 0.24 }])],
    ['Pastel', paper, glows(paper, [{ color: pale, x: -0.4 * side, y: -0.3, rx: 0.85, ry: 0.8 }, { color: softB, x: 0.45 * side, y: 0.45, rx: 0.7, ry: 0.6, strength: 0.8 }, { color: soft, x: -0.5 * side, y: 0.5, rx: 0.5, ry: 0.5, strength: 0.6 }])],
    ['Bruma', paper, bands([[paper, 0.2], [pale, 0.45], [soft, 0.68], [paleB, 0.9]], { bend: 0.09 * side, waves: 3, length: 1.3 })],
    ['Aurora clara', paper, bands([[paleB, 0.02], [paper, 0.3], [pale, 0.5], [soft, 0.74], [a, 1.02]], { angle: 24 * side, bend: 0.1, waves: 3.3, phase: 1.2, length: 1.35 })],
    ['Crema', paper, glows(paper, [{ color: pale, x: 0, y: 0.45, rx: 1.3, ry: 0.85 }, { color: soft, x: 0, y: 0.56, rx: 1.05, ry: 0.55 }, { color: a, x: 0, y: 0.66, rx: 0.85, ry: 0.4 }, { color: b, x: 0, y: 0.76, rx: 0.6, ry: 0.28 }])],
    ['Foco', deep, glows(deep, [{ color: a, x: 0, y: 0, rx: 0.72, ry: 0.72 }, { color: soft, x: 0, y: 0, rx: 0.4, ry: 0.4 }, { color: pale, x: 0, y: 0, rx: 0.2, ry: 0.2 }])],
    ['Esquinas', a, glows(a, [{ color: b, x: 0.5 * side, y: -0.5, rx: 0.8, ry: 0.8 }, { color: deep, x: -0.55 * side, y: 0.55, rx: 0.85, ry: 0.85 }, { color: pale, x: 0.55 * side, y: -0.55, rx: 0.32, ry: 0.32 }])],
    ['Intenso', a, bands([[a, 0.05], [b, 0.5], [c, 0.95]], { angle: 32 * side, bend: 0.1, waves: 3, length: 1.4 })],
    ['Fusión', b, bands([[c, 0], [a, 0.34], [soft, 0.48], [b, 0.66], [deepB, 1]], { angle: -20 * side, bend: 0.16, waves: 3.4, phase: 0.5, length: 1.25 })],
    ['Eclipse', night, bands([[night, 0.3], [deep, 0.46], [a, 0.55], [pale, 0.6], [b, 0.68], [deepB, 0.82], [night, 1]], { arc: 0.6, length: 1.35, offset: 0.06 })],
  ]
}

const MESH_SHAPES: [number, number, number][][] = [
  [[-0.5, -0.5, 1], [0.5, -0.45, 1], [0.45, 0.5, 1], [-0.45, 0.45, 1], [0.05, 0, 0.7]],
  [[-0.35, -0.2, 1.1], [0.4, -0.5, 0.9], [0.55, 0.25, 1], [-0.15, 0.55, 1], [-0.6, 0.5, 0.7]],
  [[0, -0.55, 1], [-0.55, 0, 0.9], [0.15, 0.1, 1], [0.55, 0.05, 0.9], [-0.1, 0.6, 1]],
  [[-0.55, -0.55, 0.9], [-0.05, -0.25, 0.9], [0.5, -0.1, 1.1], [-0.4, 0.35, 1.1], [0.35, 0.6, 0.9]],
]

/** Soft clouds of colour. Four shapes in four moods. */
function meshes({ a, b, c, night, deep, mid, soft, pale, paper, deepB, softB, paleB }: Cast, seed: number): Recipe[] {
  const moods: [string, string, string[]][] = [
    ['Seda clara', paper, [paper, soft, paleB, pale, paper]],
    ['Vivo', a, [a, b, c, soft, softB]],
    ['Nocturno', deep, [night, deep, a, deepB, night]],
    ['Caramelo', soft, [b, pale, a, paleB, softB]],
    ['Algodón', paper, [paleB, paper, soft, paper, pale]],
    ['Contraste', mid, [a, night, b, deep, soft]],
    ['Penumbra', night, [night, mid, night, deepB, deep]],
    ['Fruta', b, [c, a, softB, b, pale]],
  ]
  const next = createRandom(seed * 31 + 5)
  // Barajar: the colours change places and the points drift a little.
  const shuffled = (colors: string[]) => {
    if (seed === 0) return colors
    const out = [...colors]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
  }
  const drift = () => (seed === 0 ? 0 : (next() - 0.5) * 0.3)
  return Array.from({ length: 16 }, (_, i): Recipe => {
    const [label, base, colors] = moods[i % moods.length]
    const shape = MESH_SHAPES[(i + Math.floor(i / moods.length)) % MESH_SHAPES.length]
    const points = shuffled(colors).map((color, j): [string, number, number, number] => [color, shape[j][0] + drift(), shape[j][1] + drift(), shape[j][2]])
    return [i < moods.length ? label : `${label} 2`, base, mesh(points, seed * 1.7 + i)]
  })
}

/** Surfaces and light: cloth, ink, glass, water… */
function textures({ a, b, c, night, deep, mid, soft, pale, paper, deepB, softB, paleB }: Cast, seed: number): Recipe[] {
  const s = seed * 2.3
  const make = (program: Painting['program'], colors: string[], params: number[], at = 0, grain = 0): Painting => ({ program, colors, params, seed: s + at, grain })
  return [
    ['Pliegue', a, make('fold', [soft, a, mid, deep], [0.5, 1.7, 1.0, 1.1, 0.9, 0.08], 0.2)],
    ['Papel', pale, make('fold', [paper, pale, soft], [-0.6, 2.2, 0.9, 1.3, 1.3, 0.03], 1.1, 0.55)],
    ['Tela', mid, make('fold', [softB, b, a, deep], [1.1, 1.4, 1.5, 0.8, 0.8, 0.1], 2.4)],
    ['Duna', a, make('grain', [night, deep, a, soft], [0, 1.25, 0.55, 0.5], 0.4)],
    ['Esquina', b, make('grain', [paper, softB, b, a, deep], [1, 0.9, 0.34, 0.3], 0)],
    ['Tinta', night, make('ink', [night, deep, a, soft], [0.72, 2.1, 1.25, 0.08], 0.7)],
    ['Seda', mid, make('silk', [deep, a, soft, b], [2.1, 0.62, 0.42, 0.16, 0.5, 0.95], 0.9)],
    ['Rayos', night, make('rays', [night, a, softB, pale], [0.08, -0.62, 0.95, 1.2], 1.3, 0.1)],
    ['Tramado', deep, make('dither', [night, a], [0, 3.6, 1.6, 1.0], 0.2)],
    ['Marejada', pale, make('dither', [paper, a], [1, 3.6, 5.2, 1.0], 0.5)],
    ['Neurona', night, make('web', [night, mid, a, pale], [1.7, 13, 1.0, 1.0], 0.6)],
    ['Filamento', paper, make('web', [paper, pale, a, deep], [1.5, 15, 0.9, 0.85], 1.9)],
    ['Células', a, make('cells', [night, a, b, soft, mid, c], [4.2, 0.035, 0.34, 0.3], 0.3)],
    ['Agua', soft, make('water', [soft, pale, paper], [3.2, 9, 0.9], 0.2)],
    ['Paneles', deep, make('panels', [night, deep, a, soft, b, softB], [7, 0.24, 0.34, 0.42, 0.82, 0.035], 0.4, 0.06)],
    ['Cristal', soft, make('fluted', [paleB, a, b, soft, paper], [11, 0.2, 0, 1.9, 0.16, 0], 0.5, 0.06)],
    ['Cristal oscuro', night, make('fluted', [night, a, deepB, b, deep], [16, 0.16, 0, 1.8, 0.14, 0.35], 1.4, 0.08)],
    ['Anillos', a, make('fluted', [deep, a, soft, a], [9, 0.24, 1, 1.5, 0.14, 0], 0.2, 0.06)],
    ['Relieve', paper, make('contour', [paper, pale, a], [1.3, 15, 1.5], 0.4)],
    ['Semitono', a, make('halftone', [a, b, night, deep], [46, 0.4, 3.6, 1.05], 0.6)],
    ['Globos', night, make('globs', [night, a, b, softB, soft], [8, 0.135, 0.37], 0.4)],
    ['Espiral', a, make('spiral', [a, soft, paleB, b], [2, 0.62, 0.5, 0, 0.04], 0.2)],
  ]
}

/** Colours of the inks on a slide without a screenshot. */
const DEFAULT_INKS = ['#ff6432', '#7b2eff', '#22d3ee']
/** Gradients that open the list of inks; the rest are textures. */
export const INK_GRADIENTS = 4

/**
 * Fills for the letters, ids `ink-<n>`: the same painting as the backgrounds,
 * with brighter mixes and smaller patterns, since they show through a word.
 */
export function buildMagicInks(palette: string[]): BackgroundPreset[] {
  const { a, b, c, night, deep, mid, soft, pale, softB, paleB } = cast(palette.length > 0 ? palette : DEFAULT_INKS, 0)
  const make = (program: Painting['program'], colors: string[], params: number[], seed = 0, grain = 0): Painting => ({ program, colors, params, seed, grain })
  const inks: [label: string, painting: Painting][] = [
    ['Mezcla', bands([[a, 0.05], [b, 0.5], [c, 0.95]], { angle: 62, length: 2.4 }, 0)],
    ['Brillo', bands([[pale, 0.1], [soft, 0.38], [a, 0.66], [mid, 1]], { length: 0.9 }, 0)],
    ['Reflejo', bands([[a, 0.08], [paleB, 0.42], [b, 0.6], [soft, 0.95]], { angle: 74, bend: 0.1, waves: 3, length: 2.4 }, 0)],
    ['Espectro', bands([[softB, 0], [a, 0.3], [c, 0.55], [b, 0.78], [pale, 1]], { angle: 84, length: 2.6 }, 0)],
    ['Cromo', make('silk', ['#3a3d45', '#c9ced8', '#ffffff', '#8b919e'], [3.2, 0.7, 0.62, 0.2, 0.6, 1.1], 1.4)],
    ['Metal', make('silk', [deep, soft, '#ffffff', a], [3, 0.7, 0.6, 0.2, 0.6, 1.1], 2.6)],
    ['Líquido', make('ink', [night, a, soft, pale], [1.3, 2.1, 1.2, 0.08], 0.7)],
    ['Nube', mesh([[a, -0.45, -0.3], [pale, -0.1, 0.35], [b, 0.2, -0.35], [softB, 0.45, 0.3]], 0.5, 0)],
    ['Grano', make('grain', [pale, soft, a, deep], [1, 1.1, 0.3, 0.3], 0.3)],
    ['Lamas', make('fluted', [pale, a, softB, b, soft], [26, 0.2, 0, 1.9, 0.16, 0], 0.5)],
    ['Pliegue', make('fold', [pale, a, b, deep], [0.8, 3.4, 1.0, 1.1, 0.9, 0.08], 0.2)],
    ['Rayos', make('rays', [mid, a, pale, '#ffffff'], [0, -0.9, 1.1, 1.3], 1.3)],
    ['Camuflaje', make('cells', [deep, a, b, soft, mid, c], [9, 0.0, 0.1, 0.1], 0.3)],
    ['Mosaico', make('cells', [night, a, b, soft, mid, c], [13, 0.05, 0.34, 0.3], 1.1)],
    ['Orbe', glows(a, [{ color: pale, x: -0.3, y: -0.3, rx: 0.5, ry: 0.7 }, { color: b, x: 0.35, y: 0.3, rx: 0.6, ry: 0.8 }], 0)],
    ['Semitono', make('halftone', [pale, a, deep, mid], [70, 0.4, 3.6, 1.05], 0.6)],
  ]
  return inks.map(([label, painting], i) => ({ id: `ink-${i}`, label, css: paintingFallback(painting), painting }))
}

/** Seconds until an ink is back where it was, and the turns it gives meanwhile across and down. */
const INK_RUN: Partial<Record<Painting['program'], [seconds: number, across: number, down: number]>> = {
  bands: [4, 1, 1],
  mesh: [5, 1, 1],
  glows: [5, 1, 1],
  silk: [14, 0, 1],
  fold: [14, 0, 1],
  fluted: [10, 0, 1],
}
const SLOW_RUN: [number, number, number] = [45, 0, 1]

/**
 * How far an ink has run over the letters in a film, in parts of its picture:
 * colours and metals go down them, and what has a drawing hardly moves.
 */
export function inkRun({ painting }: BackgroundPreset, time: number): { x: number; y: number } {
  const [seconds, across, down] = (painting && INK_RUN[painting.program]) ?? SLOW_RUN
  const turn = (time / seconds) % 1
  return { x: across * turn, y: down * turn }
}

/** How a background reads, judged by the colour that covers most of it. */
function toneOf(base: string): BackgroundTone {
  const { lightness, chroma } = lightnessAndChroma(base)
  if (lightness < 0.42) return 'dark'
  if (lightness > 0.86) return 'light'
  if (chroma > 0.07) return 'vivid'
  return lightness < 0.66 ? 'dark' : 'light'
}

/**
 * Every Magic background of a palette, ids `magic-<family>-<n>`. Any of them
 * can be shuffled with the seed; 0 is the canonical version.
 */
export function buildMagicBackgrounds(palette: string[], seed = 0): BackgroundPreset[] {
  if (palette.length === 0) return []
  const parts = cast(palette, seed)
  const { brand } = analysePalette(palette)
  const family = (group: MagicFamilyId, recipes: Recipe[]): BackgroundPreset[] =>
    recipes.map(([label, base, painting], i) => ({ id: `magic-${group}-${i}`, label, css: paintingFallback(painting), tone: toneOf(base), group, painting }))

  return [
    // The screenshot's own colours, the vivid ones first.
    ...[...brand, ...palette.filter((hex) => !brand.includes(hex))].map(
      (hex, i): BackgroundPreset => ({ id: `magic-color-${i}`, label: hex, css: hex, tone: toneOf(hex), group: 'color' }),
    ),
    ...family('aurora', auroras(parts, seed % 2 === 1)),
    ...family('mesh', meshes(parts, seed)),
    ...family('texture', textures(parts, seed)),
  ]
}

/** Average of what a background is made of, for whoever needs a single colour. */
export function averageColor(preset: BackgroundPreset): string {
  const colors = preset.painting?.colors ?? preset.css.match(/#[0-9a-f]{6}/gi) ?? ['#808080']
  return colors.reduce((mix, color, i) => blend(mix, color, 1 / (i + 1)))
}

/** Ids of the first version of Magic, still present in saved slides. */
export function migrateMagicId(id: string): string {
  const old = /^magic-(\d+)$/.exec(id)
  if (!old) return id
  const n = Number(old[1])
  return n < 3 ? `magic-color-${n}` : n < 10 ? `magic-aurora-${n}` : n < 14 ? `magic-mesh-${n - 10}` : `magic-aurora-${n}`
}
