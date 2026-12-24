// Text layers of a slide: the model, the fonts and fills on offer, and the
// typographic templates of the right column.

import { clearStyles, styleRange, type HighlightId, type RunStyle, type TextMark } from './rich-text'

export const TEXT_WEIGHTS = [
  { id: 300, label: 'Light' },
  { id: 400, label: 'Regular' },
  { id: 500, label: 'Medium' },
  { id: 700, label: 'Bold' },
] as const

export type TextWeight = (typeof TEXT_WEIGHTS)[number]['id']

type FontRecord = {
  id: string
  label: string
  /** CSS custom property next/font defines in fonts.ts. */
  variable: string
  group: 'Sans' | 'Serif' | 'Titulares' | 'A mano' | 'Mono'
  /** Weights the family really has. */
  weights: readonly TextWeight[]
}

const ALL = [300, 400, 500, 700] as const
const NO_LIGHT = [400, 500, 700] as const
const ONE = [400] as const

export const TEXT_FONTS = [
  { id: 'inter', label: 'Inter', variable: '--font-studio', group: 'Sans', weights: ALL },
  { id: 'geist', label: 'Geist', variable: '--font-geist-text', group: 'Sans', weights: ALL },
  { id: 'dm-sans', label: 'DM Sans', variable: '--font-dm-sans', group: 'Sans', weights: ALL },
  { id: 'manrope', label: 'Manrope', variable: '--font-manrope', group: 'Sans', weights: ALL },
  { id: 'jost', label: 'Jost', variable: '--font-jost', group: 'Sans', weights: ALL },
  { id: 'bricolage', label: 'Bricolage Grotesque', variable: '--font-bricolage', group: 'Sans', weights: ALL },
  { id: 'space-grotesk', label: 'Space Grotesk', variable: '--font-space-grotesk', group: 'Sans', weights: ALL },
  { id: 'sora', label: 'Sora', variable: '--font-sora', group: 'Sans', weights: ALL },
  { id: 'outfit', label: 'Outfit', variable: '--font-outfit', group: 'Sans', weights: ALL },
  { id: 'poppins', label: 'Poppins', variable: '--font-poppins', group: 'Sans', weights: ALL },
  { id: 'nunito', label: 'Nunito', variable: '--font-nunito', group: 'Sans', weights: ALL },
  { id: 'fredoka', label: 'Fredoka', variable: '--font-fredoka', group: 'Sans', weights: ALL },
  { id: 'instrument-serif', label: 'Instrument Serif', variable: '--font-instrument-serif', group: 'Serif', weights: ONE },
  { id: 'playfair', label: 'Playfair Display', variable: '--font-playfair', group: 'Serif', weights: NO_LIGHT },
  { id: 'fraunces', label: 'Fraunces', variable: '--font-fraunces', group: 'Serif', weights: ALL },
  { id: 'dm-serif', label: 'DM Serif Display', variable: '--font-dm-serif', group: 'Serif', weights: ONE },
  { id: 'libre-caslon', label: 'Libre Caslon', variable: '--font-libre-caslon', group: 'Serif', weights: ONE },
  { id: 'cinzel', label: 'Cinzel', variable: '--font-cinzel', group: 'Serif', weights: NO_LIGHT },
  { id: 'cutive', label: 'Cutive', variable: '--font-cutive', group: 'Serif', weights: ONE },
  { id: 'archivo-black', label: 'Archivo Black', variable: '--font-archivo-black', group: 'Titulares', weights: ONE },
  { id: 'anton', label: 'Anton', variable: '--font-anton', group: 'Titulares', weights: ONE },
  { id: 'bebas', label: 'Bebas Neue', variable: '--font-bebas', group: 'Titulares', weights: ONE },
  { id: 'syne', label: 'Syne', variable: '--font-syne', group: 'Titulares', weights: NO_LIGHT },
  { id: 'unbounded', label: 'Unbounded', variable: '--font-unbounded', group: 'Titulares', weights: ALL },
  { id: 'russo-one', label: 'Russo One', variable: '--font-russo-one', group: 'Titulares', weights: ONE },
  { id: 'michroma', label: 'Michroma', variable: '--font-michroma', group: 'Titulares', weights: ONE },
  { id: 'chango', label: 'Chango', variable: '--font-chango', group: 'Titulares', weights: ONE },
  { id: 'shrikhand', label: 'Shrikhand', variable: '--font-shrikhand', group: 'Titulares', weights: ONE },
  { id: 'caveat', label: 'Caveat', variable: '--font-caveat', group: 'A mano', weights: NO_LIGHT },
  { id: 'kalam', label: 'Kalam', variable: '--font-kalam', group: 'A mano', weights: [300, 400, 700] },
  { id: 'permanent-marker', label: 'Permanent Marker', variable: '--font-permanent-marker', group: 'A mano', weights: ONE },
  { id: 'kaushan', label: 'Kaushan Script', variable: '--font-kaushan', group: 'A mano', weights: ONE },
  { id: 'yellowtail', label: 'Yellowtail', variable: '--font-yellowtail', group: 'A mano', weights: ONE },
  { id: 'jetbrains-mono', label: 'JetBrains Mono', variable: '--font-jetbrains-mono', group: 'Mono', weights: ALL },
] as const satisfies readonly FontRecord[]

export type FontId = (typeof TEXT_FONTS)[number]['id']

export const findFont = (id: FontId): FontRecord => TEXT_FONTS.find((f) => f.id === id) ?? TEXT_FONTS[0]

export const fontFamily = (id: FontId): string => `var(${findFont(id).variable}), system-ui, sans-serif`

/** Closest weight the family has: a faked bold smears the letters. */
export function fontWeight(id: FontId, weight: TextWeight): TextWeight {
  return findFont(id).weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best))
}

/** What the bold button switches to, or null if the family has a single weight. */
export function toggledBold(id: FontId, weight: TextWeight): TextWeight | null {
  const { weights } = findFont(id)
  if (weights.length === 1) return null
  return fontWeight(id, weight) === 700 ? 400 : 700
}

export type TextItem = {
  id: string
  content: string
  fontId: FontId
  /** Font size as % of the canvas width when the block size is at 50 %. */
  size: number
  weight: TextWeight
  italic: boolean
  uppercase: boolean
  /** In ems; null picks what suits the size. */
  lineHeight: number | null
  tracking: number | null
  /** A hex colour, any CSS gradient, or the id of a Magic ink. */
  fill: string
  /** Relief of a Magic ink, 0-100. */
  depth: number
  /** 0-100. */
  opacity: number
  /** Characters with a look of their own. */
  marks: TextMark[]
}

export type TextStyle = Omit<TextItem, 'id' | 'content' | 'marks'>

export type TextPosition = 'left' | 'top' | 'right' | 'bottom'
export type TextAlign = 'left' | 'center' | 'right'
export type TextVerticalAlign = 'start' | 'center' | 'end'

export const TEXT_LIMITS = { size: { min: 0.8, max: 16 }, lineHeight: { min: 0.7, max: 2 }, tracking: { min: -0.1, max: 0.3 }, count: 6 } as const

const DEFAULT_TEXT_STYLE: TextStyle = {
  fontId: 'inter',
  size: 5.2,
  weight: 700,
  italic: false,
  uppercase: false,
  lineHeight: null,
  tracking: null,
  fill: '#ffffff',
  depth: 50,
  opacity: 100,
}

/** Titles are set tight and small print is given air. */
const isTitle = (size: number) => size >= 3.5
export const lineHeightOf = ({ lineHeight, size }: Pick<TextStyle, 'lineHeight' | 'size'>) => lineHeight ?? (isTitle(size) ? 1.08 : 1.35)
export const trackingOf = ({ tracking, size }: Pick<TextStyle, 'tracking' | 'size'>) => tracking ?? (isTitle(size) ? -0.03 : -0.01)

export const isGradient = (fill: string) => fill.includes('gradient(')
export const isInk = (fill: string) => fill.startsWith('ink-')
export const isFlat = (fill: string) => fill.startsWith('#')

export const TEXT_COLORS = [
  '#ffffff', '#d4d4d8', '#a1a1aa', '#71717a', '#18181b', '#000000', '#ef4444', '#f97316', '#facc15',
  '#22c55e', '#14b8a6', '#22d3ee', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#fb7185', '#b45309',
]

export const TEXT_GRADIENTS = [
  'linear-gradient(180deg, #ffffff 20%, #8b8b95 100%)',
  'linear-gradient(90deg, #ff6432, #ff0065, #7b2eff)',
  'linear-gradient(90deg, #22d3ee, #6366f1)',
  'linear-gradient(90deg, #facc15, #f97316)',
  'linear-gradient(90deg, #34d399, #22d3ee)',
  'linear-gradient(90deg, #f472b6, #a855f7)',
  'linear-gradient(180deg, #18181b 20%, #71717a 100%)',
  'linear-gradient(135deg, #fde68a, #b45309)',
]

/**
 * Width that font sizes are a percentage of. Tall canvases are narrow, so text
 * measured on their width alone would come out tiny next to the mockup.
 */
export function textReferenceWidth(width: number, height: number): number {
  return width * Math.min(1.5, Math.max(1, Math.sqrt((height / width) * (4 / 3))))
}

/** A word of the line dressed differently from the rest. */
export type Accent = { word: 'first' | 'last' | 'all'; style: RunStyle }

export type TextTemplate = {
  id: string
  label: string
  /** How many lines the template styles. */
  count: 1 | 2 | 3
  styles: TextStyle[]
  samples: string[]
  accents: (Accent | undefined)[]
}

type Line = { text: string; accent?: Accent } & Partial<TextStyle>

const STYLE_KEYS = Object.keys(DEFAULT_TEXT_STYLE) as (keyof TextStyle)[]
const pickStyle = (from: TextStyle) => Object.fromEntries(STYLE_KEYS.map((key) => [key, from[key]])) as TextStyle

const t = (id: string, label: string, ...lines: Line[]): TextTemplate => ({
  id,
  label,
  count: lines.length as 1 | 2 | 3,
  samples: lines.map((line) => line.text),
  styles: lines.map((line) => pickStyle({ ...DEFAULT_TEXT_STYLE, ...line })),
  accents: lines.map((line) => line.accent),
})

const mark = (word: Accent['word'], id: HighlightId, color: string | null = null): Accent => ({ word, style: { highlight: { id, color } } })
/** Small print under a title. */
const note: Omit<Line, 'text'> = { weight: 400, size: 2.2, opacity: 75 }
/** Capitals above a title. */
const eyebrow: Omit<Line, 'text'> = { size: 1.6, uppercase: true, tracking: 0.08, opacity: 70 }

export const TEXT_TEMPLATES: TextTemplate[] = [
  t('one-clean', 'Limpio', { text: 'Diseñado para ti' }),
  t('one-serif', 'Editorial', { text: 'Hecho con calma', fontId: 'instrument-serif', weight: 400, size: 7 }),
  t('one-poster', 'Cartel', { text: 'Ya disponible', fontId: 'anton', weight: 400, uppercase: true, size: 8, tracking: -0.01 }),
  t('one-italic', 'Itálica', { text: 'Con mucho gusto', fontId: 'playfair', weight: 500, italic: true, size: 6.4 }),
  t('one-marker', 'Rotulador', { text: 'Más fácil que nunca', fontId: 'geist', size: 5.4, accent: mark('last', 'marker') }),
  t('one-fade', 'Degradado', { text: 'Hola de nuevo', fill: TEXT_GRADIENTS[0], size: 6.4 }),
  t('one-wide', 'Ancho', { text: 'Edición nueva', fontId: 'unbounded', size: 4.6 }),
  t('one-chrome', 'Cromo', { text: 'Más metal', fontId: 'archivo-black', weight: 400, size: 7.4, fill: 'ink-4', depth: 60 }),
  t('one-pill', 'Píldora', { text: 'Listo en minutos', fontId: 'dm-sans', size: 5.6, accent: mark('last', 'pill') }),
  t('one-soft', 'Redondo', { text: 'Así de simple', fontId: 'fredoka', weight: 500, size: 6 }),
  t('one-circle', 'Rodeado', { text: 'Tu próxima idea', fontId: 'bricolage', size: 5.8, accent: mark('last', 'circle') }),
  t('one-hand', 'A mano', { text: '¡Pruébalo!', fontId: 'caveat', size: 8 }),
  t('one-retro', 'Retro', { text: 'Buen rollo', fontId: 'shrikhand', weight: 400, size: 7, fill: TEXT_GRADIENTS[3] }),
  t('one-code', 'Código', { text: 'npm run deploy', fontId: 'jetbrains-mono', weight: 400, size: 4.2 }),

  t('two-classic', 'Clásico', { text: 'Tu producto', size: 6 }, { text: 'Todo lo que necesitas, en un solo sitio.', ...note }),
  t('two-eyebrow', 'Antetítulo', { text: 'Novedad', ...eyebrow }, { text: 'Un panel más claro', fontId: 'manrope', size: 5.8 }),
  t('two-serif', 'Revista', { text: 'El detalle importa', fontId: 'playfair', size: 6 }, { text: 'Una interfaz pensada pieza a pieza.', ...note }),
  t('two-duotone', 'Dos tonos', { text: 'Piensa menos.', fontId: 'outfit', size: 6.4 }, { text: 'Haz más.', fontId: 'outfit', size: 6.4, opacity: 45 }),
  t('two-tech', 'Técnico', { text: 'Más rápido', fontId: 'space-grotesk', size: 6.4 }, { text: 'v2.0 · disponible hoy', ...note, fontId: 'jetbrains-mono', size: 1.9 }),
  t('two-poster', 'Titular', { text: 'Más que una app', fontId: 'anton', weight: 400, uppercase: true, size: 8, tracking: -0.01 }, { text: 'Tu negocio, en el bolsillo', ...note, size: 2.4 }),
  t('two-tag', 'Etiqueta', { text: 'Beta abierta', size: 1.8, weight: 500, accent: mark('all', 'pill') }, { text: 'Entra antes que nadie', fontId: 'geist', size: 5.6 }),
  t('two-vivid', 'Lanzamiento', { text: 'Ya está aquí', fontId: 'sora', fill: 'ink-0', size: 6, depth: 0 }, { text: 'Empieza gratis hoy', size: 2.2, weight: 500 }),
  t('two-elegant', 'Elegante', { text: 'Colección de otoño', fontId: 'libre-caslon', weight: 400, size: 6 }, { text: 'Piezas únicas hechas en casa', ...note, fontId: 'jost', tracking: 0.02 }),
  t('two-note', 'Nota al margen', { text: 'mira esto', fontId: 'caveat', size: 3.6, fill: '#facc15' }, { text: 'Todo en una pantalla', fontId: 'bricolage', size: 5.8, accent: mark('last', 'swoosh') }),
  t('two-mono', 'Terminal', { text: '01 — Estadísticas', ...note, fontId: 'jetbrains-mono', size: 1.7 }, { text: 'Datos que se entienden', fontId: 'inter', weight: 500, size: 5 }),
  t('two-fun', 'Divertido', { text: 'Hola, verano', fontId: 'chango', weight: 400, size: 6.2 }, { text: 'Descubre lo nuevo', ...note, fontId: 'nunito', weight: 700, opacity: 90 }),

  t('three-launch', 'Presentación', { text: 'Presentamos', ...eyebrow }, { text: 'Tu producto', size: 6.4 }, { text: 'La forma sencilla de trabajar en equipo.', ...note }),
  t('three-serif', 'Portada', { text: 'Caso de estudio', ...note, fontId: 'jetbrains-mono', size: 1.5 }, { text: 'Un rediseño completo', fontId: 'instrument-serif', weight: 400, size: 7.4 }, { text: 'Estrategia, interfaz y desarrollo', ...note, size: 2 }),
  t('three-list', 'Lista', { text: '✓ Rápido', fontId: 'manrope', size: 4.6 }, { text: '✓ Seguro', fontId: 'manrope', size: 4.6, opacity: 75 }, { text: '✓ Tuyo', fontId: 'manrope', size: 4.6, opacity: 50 }),
  t('three-poster', 'Evento', { text: 'nuevo', fontId: 'caveat', size: 4, fill: '#facc15' }, { text: 'Edición especial', fontId: 'bebas', weight: 400, uppercase: true, size: 8.6 }, { text: 'Solo esta semana', size: 2, opacity: 80 }),
  t('three-steps', 'Pasos', { text: 'Diseña.', fontId: 'geist', size: 5.4 }, { text: 'Publica.', fontId: 'geist', size: 5.4 }, { text: 'Repite.', fontId: 'geist', size: 5.4, accent: mark('all', 'marker') }),
  t('three-tag', 'Versión', { text: 'v3.0', size: 1.7, weight: 500, accent: mark('all', 'pill') }, { text: 'Más ligera que nunca', fontId: 'dm-sans', size: 5.8 }, { text: 'Rediseñada de arriba abajo.', ...note, fontId: 'dm-sans' }),
  t('three-ink', 'Gran título', { text: 'La nueva era', ...note, size: 2.6, opacity: 90 }, { text: 'del detalle', fontId: 'unbounded', size: 6.4, fill: 'ink-1', depth: 40 }, { text: 'Disponible desde hoy', ...note }),
  t('three-quote', 'Cita', { text: '«No sé cómo', fontId: 'fraunces', weight: 500, italic: true, size: 5 }, { text: 'vivía sin esto»', fontId: 'fraunces', weight: 500, italic: true, size: 5, accent: mark('last', 'swoosh') }, { text: 'Una clienta contenta', ...note, size: 1.9 }),
  t('three-sport', 'Deporte', { text: 'Temporada 26', ...eyebrow, fontId: 'russo-one', weight: 400 }, { text: 'Juega en serio', fontId: 'russo-one', weight: 400, uppercase: true, size: 6.6 }, { text: 'Reserva tu pista en segundos', ...note }),
  t('three-luxury', 'Lujo', { text: 'Desde 1998', ...eyebrow, fontId: 'cinzel', weight: 400 }, { text: 'Alta cocina', fontId: 'cinzel', weight: 500, size: 6.4 }, { text: 'Reservas abiertas', ...note, fontId: 'cinzel', size: 1.9 }),
  t('three-script', 'Firma', { text: 'con cariño', fontId: 'kaushan', weight: 400, size: 3.4 }, { text: 'Hecho a mano', fontId: 'syne', size: 6 }, { text: 'Pide el tuyo antes del viernes', ...note }),
  t('three-data', 'Cifra', { text: '+128 %', fontId: 'space-grotesk', size: 9 }, { text: 'ventas en tres meses', fontId: 'space-grotesk', weight: 500, size: 3 }, { text: 'Media de 40 comercios', ...note, size: 1.8 }),
]

export function textTemplatesFor(count: 1 | 2 | 3): TextTemplate[] {
  return TEXT_TEMPLATES.filter((template) => template.count === count)
}

let sequence = 0
/** Ids only need to be unique inside a document that outlives the session. */
export function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${(++sequence).toString(36)}`
}

export function createText(content = 'Escribe algo', patch: Partial<TextStyle> = {}): TextItem {
  return { id: createId('text'), content, ...DEFAULT_TEXT_STYLE, ...patch, marks: [] }
}

/** Dresses the accented word; the icons of the line stay where they were. */
function accented(item: TextItem, accent: Accent | undefined): TextItem {
  const bare = clearStyles(item, ['fontId', 'weight', 'italic', 'fill', 'highlight'])
  if (!accent) return bare
  const words = [...item.content.matchAll(/[^\s\uFFFC]+/g)]
  if (words.length === 0) return bare
  const first = accent.word === 'last' ? words[words.length - 1] : words[0]
  const last = accent.word === 'first' ? words[0] : words[words.length - 1]
  return styleRange(bare, first.index, last.index + last[0].length, accent.style)
}

/** Restyles the existing lines and fills any missing one with sample copy. */
export function applyTextTemplate(texts: TextItem[], template: TextTemplate): TextItem[] {
  return template.styles.map((style, i) => accented({ ...(texts[i] ?? createText(template.samples[i])), ...style }, template.accents[i]))
}

/** A line saved by any earlier version, with the fields it may lack. */
export function reviveText(item: TextItem & { bold?: boolean }): TextItem {
  const { bold, ...rest } = item
  return { ...DEFAULT_TEXT_STYLE, ...(bold === undefined ? null : { weight: bold ? 700 : 400 }), ...rest, marks: item.marks ?? [] }
}
