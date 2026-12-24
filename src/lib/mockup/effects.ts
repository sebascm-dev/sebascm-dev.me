// Effects & scenes: VFX overlays, watermark placement, shadow overlays and the
// 3D-ish shapes scene. Everything resolves to plain CSS values, so the canvas
// only paints layers and each effect can be tested without a browser.

import type { MockupState } from './state'
import { svgDataUrl } from './svg'

// ─── Shared helpers ─────────────────────────────────────────────────────────

const T = 'rgba(0, 0, 0, 0)'

const svgUrl = (markup: string) => `url("${svgDataUrl(markup)}")`

const noiseTile = (frequency: number, octaves: number, colour = false) =>
  svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' stitchTiles='stitch'/>${colour ? '' : "<feColorMatrix type='saturate' values='0'/>"}</filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
  )

/** Fractal-noise tile used by the grain effects. */
const NOISE_TILE = noiseTile(0.9, 3)

// ─── Background effects ─────────────────────────────────────────────────────

export type NoiseKind = 'noise' | 'grain' | 'fine' | 'color'

/** `tile` is the size of one repetition, in canvas pixels. */
export const NOISE_KINDS: { id: NoiseKind; label: string; background: string; tile: number }[] = [
  { id: 'noise', label: 'Noise', background: noiseTile(0.9, 3), tile: 320 },
  { id: 'grain', label: 'Grain', background: noiseTile(0.55, 2), tile: 440 },
  { id: 'fine', label: 'Fine', background: noiseTile(1.4, 1), tile: 200 },
  { id: 'color', label: 'Color', background: noiseTile(0.8, 3, true), tile: 320 },
]

/** Small deterministic PRNG (mulberry32): the same seed always yields the same sequence. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits

// ─── VFX ────────────────────────────────────────────────────────────────────

export type VfxId =
  | 'none'
  | 'tv'
  | 'vhs'
  | 'vhs-glitch'
  | 'noise'
  | 'light-leak'
  | 'tech-glitch'
  | 'particles'
  | 'glitter'

export const VFX_OPTIONS: { id: VfxId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'tv', label: 'TV' },
  { id: 'vhs', label: 'VHS' },
  { id: 'vhs-glitch', label: 'VHS Glitch' },
  { id: 'noise', label: 'Noise' },
  { id: 'light-leak', label: 'Light Leak' },
  { id: 'tech-glitch', label: 'Tech Glitch' },
  { id: 'particles', label: 'Particles' },
  { id: 'glitter', label: 'Glitter' },
]

/** One overlay painted across the whole canvas, above the mockup. */
export type VfxLayer = {
  background: string
  opacity: number
  mixBlendMode?: string
  backgroundSize?: string
}

/** Soft bokeh dots, placed deterministically so every render matches. */
const PARTICLES = (() => {
  const next = createRandom(7)
  return Array.from({ length: 26 }, () => {
    const size = round(0.3 + next() * 1.4)
    const alpha = round(0.35 + next() * 0.55)
    return `radial-gradient(circle at ${round(next() * 100)}% ${round(next() * 100)}%, rgba(255, 255, 255, ${alpha}) 0 ${size}%, ${T} ${round(size + 0.35)}%)`
  }).join(', ')
})()

/** Four-pointed sparkles and fine dust, scattered so no grid shows through. */
function glitterSvg(next: () => number): string {
  const colours = ['white', 'rgb(255,240,205)', 'rgb(210,235,255)']
  let shapes = ''
  for (let i = 0; i < 260; i++) {
    const [x, y] = [round(next() * 400, 1), round(next() * 400, 1)]
    const colour = colours[Math.floor(next() * colours.length)]
    const alpha = round(0.3 + next() * 0.7, 1)
    if (i % 9) {
      shapes += `<circle cx='${x}' cy='${y}' r='${round(0.2 + next() * 0.45)}' fill='${colour}' opacity='${alpha}'/>`
    } else {
      const r = round(1.6 + next() * 3.4, 1)
      const c = round(r * 0.09)
      const at = (dx: number, dy: number) => `${round(x + dx, 1)} ${round(y + dy, 1)}`
      shapes += `<path d='M${at(0, -r)}Q${at(c, -c)} ${at(r, 0)}Q${at(c, c)} ${at(0, r)}Q${at(-c, c)} ${at(-r, 0)}Q${at(-c, -c)} ${at(0, -r)}Z' fill='${colour}' opacity='${alpha}'/>`
    }
  }
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400' preserveAspectRatio='xMidYMid slice'>${shapes}</svg>`
}

const GLITTER = `${svgUrl(glitterSvg(createRandom(21)))} center / cover no-repeat`

/**
 * @param intensity 0-100; scales every layer's opacity.
 * @param unit On-screen px of one px of the canvas, so lines and grain keep
 * their size relative to it.
 */
export function buildVfxLayers(vfx: VfxId, intensity: number, unit = 1): VfxLayer[] {
  if (vfx === 'none' || intensity <= 0) return []
  const k = Math.min(1, intensity / 100)
  const px = (value: number) => `${round(value * unit, 3)}px`
  const grain = (strength: number): VfxLayer => ({ background: NOISE_TILE, backgroundSize: px(260), opacity: round(k * strength), mixBlendMode: 'overlay' })
  /** Lines that fade into each other: sharp ones beat against the pixels. */
  const scanlines = (period: number, alpha: number) => `repeating-linear-gradient(0deg, rgba(0, 0, 0, ${alpha}) 0, rgba(0, 0, 0, 0) ${px(period / 2)}, rgba(0, 0, 0, ${alpha}) ${px(period)})`

  switch (vfx) {
    case 'noise':
      return [grain(0.8)]
    case 'vhs':
      return [
        { background: scanlines(4, 0.4), opacity: round(k * 0.7), mixBlendMode: 'multiply' },
        // Chromatic fringing: red on the left edge, cyan on the right.
        { background: `linear-gradient(90deg, rgba(255, 0, 80, 0.28), ${T} 18%, ${T} 82%, rgba(0, 200, 255, 0.28))`, opacity: round(k), mixBlendMode: 'screen' },
        grain(0.35),
      ]
    case 'tv':
      return [
        { background: scanlines(5.2, 0.6), opacity: round(k * 0.75), mixBlendMode: 'multiply' },
        { background: `radial-gradient(ellipse at center, ${T} 55%, rgba(0, 0, 0, 0.75) 100%)`, opacity: round(k), mixBlendMode: 'normal' },
        { background: 'rgba(80, 255, 140, 0.12)', opacity: round(k), mixBlendMode: 'overlay' },
      ]
    case 'vhs-glitch':
      return [
        { background: scanlines(4, 0.4), opacity: round(k * 0.6), mixBlendMode: 'multiply' },
        {
          background: `linear-gradient(180deg, ${T} 17%, rgba(255, 0, 120, 0.4) 17% 19.5%, ${T} 19.5% 45%, rgba(0, 255, 255, 0.35) 45% 46.5%, ${T} 46.5% 70%, rgba(255, 255, 255, 0.3) 70% 71.2%, ${T} 71.2% 86%, rgba(255, 0, 120, 0.3) 86% 87%, ${T} 87%)`,
          opacity: round(k),
          mixBlendMode: 'screen',
        },
        grain(0.3),
      ]
    case 'tech-glitch':
      return [
        {
          background: [
            'linear-gradient(rgba(0, 255, 255, 0.5), rgba(0, 255, 255, 0.5)) 12% 22% / 18% 3% no-repeat',
            'linear-gradient(rgba(255, 0, 200, 0.5), rgba(255, 0, 200, 0.5)) 64% 58% / 22% 2% no-repeat',
            'linear-gradient(rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0.45)) 30% 76% / 9% 4% no-repeat',
            'linear-gradient(rgba(0, 255, 120, 0.45), rgba(0, 255, 120, 0.45)) 84% 12% / 12% 2.5% no-repeat',
            'linear-gradient(rgba(255, 0, 200, 0.4), rgba(255, 0, 200, 0.4)) 6% 64% / 7% 6% no-repeat',
          ].join(', '),
          opacity: round(k),
          mixBlendMode: 'screen',
        },
        { background: `repeating-linear-gradient(90deg, rgba(0, 255, 255, 0.1) 0, rgba(0, 0, 0, 0) ${px(2.4)} ${px(6)}, rgba(0, 255, 255, 0.1) ${px(8)})`, opacity: round(k), mixBlendMode: 'screen' },
      ]
    case 'light-leak':
      return [
        {
          background: `radial-gradient(60% 55% at 0% 0%, rgba(255, 120, 40, 0.95) 0%, ${T} 70%), radial-gradient(50% 45% at 100% 100%, rgba(255, 60, 120, 0.75) 0%, ${T} 70%), radial-gradient(40% 30% at 90% 10%, rgba(255, 220, 120, 0.5) 0%, ${T} 70%)`,
          opacity: round(0.25 + k * 0.75),
          mixBlendMode: 'screen',
        },
      ]
    case 'particles':
      return [{ background: PARTICLES, opacity: round(0.2 + k * 0.8), mixBlendMode: 'screen' }]
    case 'glitter':
      return [{ background: GLITTER, opacity: round(0.2 + k * 0.8), mixBlendMode: 'screen' }]
  }
}

// ─── Watermark ──────────────────────────────────────────────────────────────

export type WatermarkPosition = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br'
export type WatermarkStyle = 'default' | 'shadow' | 'glass' | 'badge'

export const WATERMARK_POSITIONS: WatermarkPosition[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']

export const WATERMARK_STYLES: { id: WatermarkStyle; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'glass', label: 'Glass' },
  { id: 'badge', label: 'Badge' },
]

/** CSS position for the watermark; the inset is a percentage of the canvas. */
export function watermarkPlacement(position: WatermarkPosition, inset: number): Record<string, string> {
  const edge = `${inset}%`
  const [row, column] = position.split('') as ['t' | 'm' | 'b', 'l' | 'c' | 'r']
  const placement: Record<string, string> = {}
  const transforms: string[] = []

  if (column === 'l') placement.left = edge
  else if (column === 'r') placement.right = edge
  else placement.left = '50%'

  if (row === 't') placement.top = edge
  else if (row === 'b') placement.bottom = edge
  else placement.top = '50%'

  if (column === 'c' && row === 'm') transforms.push('translate(-50%, -50%)')
  else if (column === 'c') transforms.push('translateX(-50%)')
  else if (row === 'm') transforms.push('translateY(-50%)')

  if (transforms.length) placement.transform = transforms.join(' ')
  return placement
}

export type WatermarkKind = 'both' | 'logo' | 'text'

export const WATERMARK_KINDS: { id: WatermarkKind; label: string }[] = [
  { id: 'both', label: 'Logotipo y texto' },
  { id: 'logo', label: 'Solo el logotipo' },
  { id: 'text', label: 'Solo el texto' },
]

/** What the watermark shows, or null while there is nothing to show. */
export function watermarkParts(state: Pick<MockupState, 'watermarkEnabled' | 'watermarkKind' | 'watermarkImage' | 'watermarkText'>): { logo: string | null; text: string } | null {
  const logo = state.watermarkKind === 'text' ? null : state.watermarkImage
  const text = state.watermarkKind === 'logo' ? '' : state.watermarkText.trim()
  return state.watermarkEnabled && (logo || text) ? { logo, text } : null
}

// ─── Shadow scene ───────────────────────────────────────────────────────────

/** Sunlight through plants and windows, drawn by scripts/mockup-shadows.mjs. */
export const SHADOW_SCENES: { id: string; label: string }[] = [
  { id: 'blinds', label: 'Persianas' },
  { id: 'diagonal', label: 'Rayos en diagonal' },
  { id: 'foliage', label: 'Follaje' },
  { id: 'dappled', label: 'Luz moteada' },
  { id: 'leaves-large', label: 'Hojas grandes' },
  { id: 'monstera', label: 'Monstera' },
  { id: 'window-skewed', label: 'Ventana en ángulo' },
  { id: 'palm', label: 'Palmera' },
  { id: 'window', label: 'Ventana' },
  { id: 'window-leaves', label: 'Ventana con ramas' },
  { id: 'window-blinds', label: 'Ventana con persiana' },
  { id: 'window-panes', label: 'Cristalera' },
  { id: 'arch', label: 'Arco' },
  { id: 'leaves', label: 'Hojas' },
  { id: 'leaves-soft', label: 'Hojas lejanas' },
  { id: 'branch', label: 'Rama' },
  { id: 'olive', label: 'Olivo' },
  { id: 'fern', label: 'Helecho' },
  { id: 'palm-corner', label: 'Palmera en la esquina' },
  { id: 'palm-fan', label: 'Palmito' },
  { id: 'blinds-steep', label: 'Persianas verticales' },
  { id: 'curtain', label: 'Cortina' },
  { id: 'corner', label: 'Esquina en sombra' },
]

/** Address of a shadow: white where the light falls and dark where it does not. */
export function shadowPicture(id: string, mini = false): string {
  const scene = SHADOW_SCENES.find((s) => s.id === id) ?? SHADOW_SCENES[0]
  return `/images/mockups/sombras/${scene.id}${mini ? '-mini' : ''}.webp`
}

/** `shade` darkens where the light does not reach; `glow` brightens where it does. */
export type SceneBlend = 'shade' | 'glow'

/**
 * CSS of the layer that casts a shadow. The picture is a stencil over plain
 * black or white: the same result as multiplying or screening it, and it also
 * holds on a canvas without a background.
 */
export function shadowLayer(id: string, blend: SceneBlend, opacity: number, mini = false): { background: string; mask: string; opacity: number } {
  const stencil = `url("${shadowPicture(id, mini)}") center / cover no-repeat`
  return {
    background: blend === 'glow' ? '#ffffff' : '#000000',
    mask: blend === 'glow' ? `${stencil} luminance` : `${stencil} exclude luminance, linear-gradient(#000 0 0)`,
    opacity: Math.min(1, opacity / 100),
  }
}

// ─── Shapes scene ───────────────────────────────────────────────────────────

export type ShapeKind = 'cube' | 'torus' | 'sphere' | 'pill' | 'cone' | 'star' | 'diamond'

export const SHAPE_KINDS: { id: ShapeKind; label: string }[] = [
  { id: 'cube', label: 'Cubo' },
  { id: 'torus', label: 'Aro' },
  { id: 'sphere', label: 'Esfera' },
  { id: 'pill', label: 'Cápsula' },
  { id: 'cone', label: 'Cono' },
  { id: 'star', label: 'Estrella' },
  { id: 'diamond', label: 'Rombo' },
]

/** One shape of the scene; x, y and size are percentages of the canvas width/height. */
export type ShapeItem = { kind: ShapeKind; x: number; y: number; size: number; rotate: number }

const s = (kind: ShapeKind, x: number, y: number, size: number, rotate = 0): ShapeItem => ({ kind, x, y, size, rotate })

// Hand-placed layouts that frame the mockup without covering its centre.
export const SHAPE_COMPOSITIONS: ShapeItem[][] = [
  [s('cube', 12, 78, 18, 20), s('torus', 86, 18, 16, -20), s('sphere', 88, 80, 12), s('pill', 18, 18, 14, 40), s('cone', 60, 90, 10, 15)],
  [s('torus', 14, 20, 20, 30), s('sphere', 86, 70, 18), s('star', 82, 14, 12, 12), s('diamond', 16, 82, 12, 45)],
  [s('sphere', 10, 14, 16), s('sphere', 90, 86, 22), s('pill', 88, 24, 12, -35), s('cube', 12, 84, 12, 10)],
  [s('star', 14, 76, 18, -10), s('star', 88, 22, 14, 20), s('torus', 84, 82, 12, 60), s('sphere', 18, 16, 10)],
  [s('cone', 12, 22, 16, -20), s('cube', 86, 78, 18, 35), s('diamond', 88, 16, 12, 45), s('pill', 16, 84, 14, -40), s('sphere', 50, 8, 8)],
  [s('pill', 10, 50, 18, 90), s('pill', 90, 50, 18, 90), s('sphere', 50, 92, 10), s('torus', 50, 8, 10)],
  [s('diamond', 16, 20, 18, 45), s('torus', 86, 84, 18, -30), s('cube', 86, 16, 12, 15), s('star', 14, 82, 12, 8), s('sphere', 52, 90, 8)],
]

/** Scatters shapes around the edges, keeping the centre free for the mockup. */
function randomComposition(seed: number): ShapeItem[] {
  const next = createRandom(seed)
  const count = 4 + Math.floor(next() * 3)
  return Array.from({ length: count }, () => {
    // Pick an edge band so the shape frames the mockup rather than covering it.
    const horizontalEdge = next() < 0.5
    const band = () => (next() < 0.5 ? 6 + next() * 22 : 72 + next() * 22)
    return {
      kind: SHAPE_KINDS[Math.floor(next() * SHAPE_KINDS.length)].id,
      x: round(horizontalEdge ? 6 + next() * 88 : band(), 1),
      y: round(horizontalEdge ? band() : 6 + next() * 88, 1),
      size: round(8 + next() * 14, 1),
      rotate: Math.round(next() * 360),
    }
  })
}

export function buildShapes({
  composition,
  kind,
  seed,
}: {
  composition: number
  /** When set, every shape of the layout is drawn as this kind. */
  kind: ShapeKind | null
  /** When set, a randomised layout replaces the hand-placed composition. */
  seed: number | null
}): ShapeItem[] {
  const count = SHAPE_COMPOSITIONS.length
  const base = seed !== null ? randomComposition(seed) : SHAPE_COMPOSITIONS[((composition % count) + count) % count]
  return kind ? base.map((item) => ({ ...item, kind })) : base
}
