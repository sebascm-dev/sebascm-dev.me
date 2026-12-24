// Text layers of a slide: the model, the fonts and fills on offer, and the
// typographic templates of the right column.

export type FontId =
  | 'inter'
  | 'manrope'
  | 'space-grotesk'
  | 'sora'
  | 'outfit'
  | 'poppins'
  | 'archivo-black'
  | 'bebas'
  | 'playfair'
  | 'instrument-serif'
  | 'dm-serif'
  | 'caveat'
  | 'jetbrains-mono'

/** `variable` is the CSS custom property next/font defines in fonts.ts. */
export const TEXT_FONTS: { id: FontId; label: string; variable: string; group: 'Sans' | 'Display' | 'Serif' | 'Otras' }[] = [
  { id: 'inter', label: 'Inter', variable: '--font-studio', group: 'Sans' },
  { id: 'manrope', label: 'Manrope', variable: '--font-manrope', group: 'Sans' },
  { id: 'space-grotesk', label: 'Space Grotesk', variable: '--font-space-grotesk', group: 'Sans' },
  { id: 'sora', label: 'Sora', variable: '--font-sora', group: 'Sans' },
  { id: 'outfit', label: 'Outfit', variable: '--font-outfit', group: 'Sans' },
  { id: 'poppins', label: 'Poppins', variable: '--font-poppins', group: 'Sans' },
  { id: 'archivo-black', label: 'Archivo Black', variable: '--font-archivo-black', group: 'Display' },
  { id: 'bebas', label: 'Bebas Neue', variable: '--font-bebas', group: 'Display' },
  { id: 'playfair', label: 'Playfair Display', variable: '--font-playfair', group: 'Serif' },
  { id: 'instrument-serif', label: 'Instrument Serif', variable: '--font-instrument-serif', group: 'Serif' },
  { id: 'dm-serif', label: 'DM Serif Display', variable: '--font-dm-serif', group: 'Serif' },
  { id: 'caveat', label: 'Caveat', variable: '--font-caveat', group: 'Otras' },
  { id: 'jetbrains-mono', label: 'JetBrains Mono', variable: '--font-jetbrains-mono', group: 'Otras' },
]

export function fontFamily(id: FontId): string {
  const font = TEXT_FONTS.find((f) => f.id === id) ?? TEXT_FONTS[0]
  return `var(${font.variable}), system-ui, sans-serif`
}

export type TextItem = {
  id: string
  content: string
  fontId: FontId
  /** Font size as % of the canvas width when the block size is at 50 %. */
  size: number
  bold: boolean
  italic: boolean
  uppercase: boolean
  /** A hex colour, or any CSS gradient clipped to the letters. */
  fill: string
  /** 0-100. */
  opacity: number
}

export type TextStyle = Omit<TextItem, 'id' | 'content'>

export type TextPosition = 'left' | 'top' | 'right' | 'bottom'
export type TextAlign = 'left' | 'center' | 'right'
export type TextVerticalAlign = 'start' | 'center' | 'end'

export const TEXT_LIMITS = { size: { min: 0.8, max: 16 }, count: 6 } as const

const style = (patch: Partial<TextStyle> = {}): TextStyle => ({
  fontId: 'inter',
  size: 5.2,
  bold: true,
  italic: false,
  uppercase: false,
  fill: '#ffffff',
  opacity: 100,
  ...patch,
})

export const DEFAULT_TEXT_STYLE = style()

export const isGradient = (fill: string) => fill.includes('gradient(')

export const TEXT_COLORS = [
  '#ffffff', '#d4d4d8', '#71717a', '#18181b', '#000000', '#ef4444', '#f97316', '#facc15',
  '#22c55e', '#14b8a6', '#22d3ee', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#fb7185',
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

/** Glyphs offered next to the text: they inherit its colour and size. */
export const TEXT_SYMBOLS = ['→', '↗', '↓', '★', '✦', '✓', '•', '—', '©', '™', '⌘', '♥', '∞', '＋', '①', '②', '③', '④']

/**
 * Width that font sizes are a percentage of. Tall canvases are narrow, so text
 * measured on their width alone would come out tiny next to the mockup.
 */
export function textReferenceWidth(width: number, height: number): number {
  return width * Math.min(1.5, Math.max(1, Math.sqrt((height / width) * (4 / 3))))
}

export type TextTemplate = {
  id: string
  label: string
  /** How many lines the template styles. */
  count: 1 | 2 | 3
  styles: TextStyle[]
  samples: string[]
  align?: TextAlign
}

const t = (id: string, label: string, samples: string[], styles: Partial<TextStyle>[], align?: TextAlign): TextTemplate => ({
  id,
  label,
  count: samples.length as 1 | 2 | 3,
  samples,
  styles: styles.map(style),
  ...(align ? { align } : {}),
})

export const TEXT_TEMPLATES: TextTemplate[] = [
  t('one-clean', 'Limpio', ['Diseñado para ti'], [{}]),
  t('one-fade', 'Degradado', ['Hola de nuevo'], [{ fill: TEXT_GRADIENTS[0], size: 6.4 }]),
  t('one-serif', 'Editorial', ['Hecho con calma'], [{ fontId: 'instrument-serif', bold: false, size: 7 }]),
  t('one-poster', 'Cartel', ['Ya disponible'], [{ fontId: 'bebas', bold: false, uppercase: true, size: 9 }]),
  t('one-vivid', 'Vivo', ['Más color'], [{ fontId: 'archivo-black', bold: false, fill: TEXT_GRADIENTS[1], size: 6.6 }]),
  t('one-hand', 'A mano', ['¡Pruébalo!'], [{ fontId: 'caveat', size: 8 }]),

  t('two-classic', 'Clásico', ['Tu producto', 'Todo lo que necesitas, en un solo sitio.'], [{ size: 6 }, { bold: false, size: 2.4, opacity: 75 }]),
  t('two-eyebrow', 'Antetítulo', ['Novedad', 'Un panel más claro'], [{ size: 1.7, uppercase: true, opacity: 70 }, { fontId: 'manrope', size: 5.8 }]),
  t('two-serif', 'Revista', ['El detalle importa', 'Una interfaz pensada pieza a pieza.'], [{ fontId: 'playfair', size: 6 }, { bold: false, size: 2.2, opacity: 75 }]),
  t('two-tech', 'Técnico', ['Más rápido', 'v2.0 · disponible hoy'], [{ fontId: 'space-grotesk', size: 6.4 }, { fontId: 'jetbrains-mono', bold: false, size: 1.9, opacity: 70 }]),
  t('two-duotone', 'Dos tonos', ['Piensa menos.', 'Haz más.'], [{ fontId: 'outfit', size: 6.4 }, { fontId: 'outfit', size: 6.4, opacity: 45 }]),
  t('two-vivid', 'Lanzamiento', ['Ya está aquí', 'Empieza gratis →'], [{ fontId: 'sora', fill: TEXT_GRADIENTS[5], size: 6 }, { bold: true, size: 2.2 }]),

  t('three-launch', 'Presentación', ['Presentamos', 'Tu producto', 'La forma sencilla de trabajar en equipo.'], [{ size: 1.7, uppercase: true, opacity: 70 }, { size: 6.4 }, { bold: false, size: 2.2, opacity: 75 }]),
  t('three-serif', 'Portada', ['Caso de estudio', 'Un rediseño completo', 'Estrategia, interfaz y desarrollo'], [{ fontId: 'jetbrains-mono', bold: false, size: 1.5, opacity: 70 }, { fontId: 'instrument-serif', bold: false, size: 7.4 }, { bold: false, size: 2, opacity: 75 }]),
  t('three-list', 'Lista', ['✓ Rápido', '✓ Seguro', '✓ Tuyo'], [{ fontId: 'manrope', size: 4.6 }, { fontId: 'manrope', size: 4.6, opacity: 75 }, { fontId: 'manrope', size: 4.6, opacity: 50 }]),
  t('three-poster', 'Evento', ['Nuevo', 'Edición especial', 'Solo esta semana'], [{ fontId: 'caveat', size: 4, fill: '#facc15' }, { fontId: 'bebas', bold: false, uppercase: true, size: 8.6 }, { size: 2, opacity: 80 }]),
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
  return { id: createId('text'), content, ...style(patch) }
}

/** Restyles the existing lines and fills any missing one with sample copy. */
export function applyTextTemplate(texts: TextItem[], template: TextTemplate): TextItem[] {
  return template.styles.map((itemStyle, i) => {
    const current = texts[i]
    return current
      ? { ...current, ...itemStyle }
      : { id: createId('text'), content: template.samples[i], ...itemStyle }
  })
}
