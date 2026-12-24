// Effects & scenes: VFX overlays, watermark placement, shadow overlays and the
// 3D-ish shapes scene. Everything resolves to plain CSS values, so the canvas
// only paints layers and each effect can be tested without a browser.

import type { MockupState } from './state'
import { branchSvg, foliageSvg, glitterSvg, largeLeavesSvg, leavesSvg, monsteraSvg, palmCornerSvg, palmSvg } from './foliage'

// ─── Shared helpers ─────────────────────────────────────────────────────────

const T = 'rgba(0, 0, 0, 0)'

/** Encodes an SVG for use inside a CSS url(); '#' must be escaped as %23. */
const svgUrl = (markup: string) => `url("data:image/svg+xml;utf8,${markup.replace(/#/g, '%23')}")`

const noiseTile = (frequency: number, octaves: number, colour = false) =>
  svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' stitchTiles='stitch'/>${colour ? '' : "<feColorMatrix type='saturate' values='0'/>"}</filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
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

export type PortraitMode = 'none' | 'lens' | 'prism' | 'cinema' | 'spotlight' | 'stage'

export const PORTRAIT_MODES: { id: PortraitMode; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'lens', label: 'Portrait' },
  { id: 'prism', label: 'Prism' },
  { id: 'cinema', label: 'Cinema' },
  { id: 'spotlight', label: 'Spotlight' },
  { id: 'stage', label: 'Stage' },
]

export type PortraitEffect = {
  /** Blur of the background, in canvas pixels. */
  blur: number
  /** Painted between the background and the mockup. */
  behind: VfxLayer[]
  /** Painted over everything. */
  above: VfxLayer[]
}

/** @param intensity 0-100. */
export function buildPortrait(mode: PortraitMode, intensity: number): PortraitEffect {
  const k = Math.min(1, Math.max(0, intensity / 100))
  const none: PortraitEffect = { blur: 0, behind: [], above: [] }
  if (k === 0) return none

  switch (mode) {
    case 'none':
      return none
    case 'lens':
      return { ...none, blur: round(k * 56) }
    case 'prism':
      return {
        ...none,
        blur: round(k * 28),
        behind: [
          {
            background: `conic-gradient(from 210deg at 50% 50%, rgba(255, 0, 90, 0.5), rgba(255, 190, 0, 0.35), rgba(0, 255, 170, 0.35), rgba(0, 140, 255, 0.5), rgba(170, 0, 255, 0.45), rgba(255, 0, 90, 0.5))`,
            opacity: round(k * 0.9),
            mixBlendMode: 'screen',
          },
        ],
        above: [
          { background: `linear-gradient(90deg, rgba(255, 0, 80, 0.32), ${T} 14%, ${T} 86%, rgba(0, 200, 255, 0.32))`, opacity: round(k), mixBlendMode: 'screen' },
        ],
      }
    case 'cinema': {
      // Letterbox bars plus the teal-and-orange grade of a film still.
      const bar = round(5 + k * 6)
      return {
        ...none,
        blur: round(k * 16),
        behind: [{ background: 'linear-gradient(160deg, rgba(0, 70, 90, 0.75), rgba(255, 140, 60, 0.35))', opacity: round(k), mixBlendMode: 'soft-light' }],
        above: [
          { background: `radial-gradient(ellipse at center, ${T} 55%, rgba(0, 0, 0, 0.55) 100%)`, opacity: round(k) },
          { background: `linear-gradient(180deg, #000000 ${bar}%, ${T} ${bar}%, ${T} ${100 - bar}%, #000000 ${100 - bar}%)`, opacity: 1 },
        ],
      }
    }
    case 'spotlight':
      return {
        ...none,
        behind: [
          { background: `radial-gradient(ellipse 58% 62% at 50% 46%, ${T} 25%, rgba(0, 0, 0, 0.88) 100%)`, opacity: round(0.3 + k * 0.7) },
          { background: `radial-gradient(ellipse 45% 50% at 50% 38%, rgba(255, 255, 255, 0.5), ${T} 100%)`, opacity: round(k * 0.7), mixBlendMode: 'soft-light' },
        ],
      }
    case 'stage':
      // A floor under the mockup: horizon, falling light and a glossy band.
      return {
        ...none,
        behind: [
          { background: `linear-gradient(180deg, ${T} 0 70%, rgba(0, 0, 0, 0.55) 70.2%, rgba(0, 0, 0, 0.12) 100%)`, opacity: round(k) },
          { background: `radial-gradient(ellipse 60% 14% at 50% 84%, rgba(255, 255, 255, 0.55), ${T} 100%)`, opacity: round(k * 0.8), mixBlendMode: 'soft-light' },
          { background: `radial-gradient(ellipse 70% 80% at 50% 20%, rgba(255, 255, 255, 0.35), ${T} 100%)`, opacity: round(k * 0.7), mixBlendMode: 'soft-light' },
        ],
        above: [{ background: `radial-gradient(ellipse at 50% 45%, ${T} 60%, rgba(0, 0, 0, 0.4) 100%)`, opacity: round(k) }],
      }
  }
}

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

const SCANLINES = 'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.35) 0 1px, rgba(0, 0, 0, 0) 1px 3px)'

/** Soft bokeh dots, placed deterministically so every render matches. */
const PARTICLES = (() => {
  const next = createRandom(7)
  return Array.from({ length: 26 }, () => {
    const size = round(0.3 + next() * 1.4)
    const alpha = round(0.35 + next() * 0.55)
    return `radial-gradient(circle at ${round(next() * 100)}% ${round(next() * 100)}%, rgba(255, 255, 255, ${alpha}) 0 ${size}%, ${T} ${round(size + 0.35)}%)`
  }).join(', ')
})()

const GLITTER = `${svgUrl(glitterSvg(createRandom(21)))} center / cover no-repeat`

/**
 * @param intensity 0-100; scales every layer's opacity.
 */
export function buildVfxLayers(vfx: VfxId, intensity: number): VfxLayer[] {
  if (vfx === 'none' || intensity <= 0) return []
  const k = Math.min(1, intensity / 100)
  const grain = (strength: number): VfxLayer => ({ background: NOISE_TILE, backgroundSize: '200px', opacity: round(k * strength), mixBlendMode: 'overlay' })

  switch (vfx) {
    case 'noise':
      return [grain(0.8)]
    case 'vhs':
      return [
        { background: SCANLINES, opacity: round(k * 0.7), mixBlendMode: 'multiply' },
        // Chromatic fringing: red on the left edge, cyan on the right.
        { background: `linear-gradient(90deg, rgba(255, 0, 80, 0.28), ${T} 18%, ${T} 82%, rgba(0, 200, 255, 0.28))`, opacity: round(k), mixBlendMode: 'screen' },
        grain(0.35),
      ]
    case 'tv':
      return [
        { background: 'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.5) 0 2px, rgba(0, 0, 0, 0) 2px 4px)', opacity: round(k * 0.75), mixBlendMode: 'multiply' },
        { background: `radial-gradient(ellipse at center, ${T} 55%, rgba(0, 0, 0, 0.75) 100%)`, opacity: round(k), mixBlendMode: 'normal' },
        { background: 'rgba(80, 255, 140, 0.12)', opacity: round(k), mixBlendMode: 'overlay' },
      ]
    case 'vhs-glitch':
      return [
        { background: SCANLINES, opacity: round(k * 0.6), mixBlendMode: 'multiply' },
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
        { background: 'repeating-linear-gradient(90deg, rgba(0, 255, 255, 0.07) 0 1px, rgba(0, 0, 0, 0) 1px 6px)', opacity: round(k), mixBlendMode: 'screen' },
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

type WatermarkPatch = Partial<
  Pick<MockupState, 'watermarkEnabled' | 'watermarkStyle' | 'watermarkTheme' | 'watermarkPosition' | 'watermarkSize' | 'watermarkInset'>
>

/** The carousel at the top of the watermark panel. */
export const WATERMARK_PRESETS: { id: string; label: string; patch: WatermarkPatch }[] = [
  { id: 'none', label: 'Sin marca de agua', patch: { watermarkEnabled: false } },
  { id: 'signature', label: 'Firma', patch: { watermarkEnabled: true, watermarkStyle: 'default', watermarkTheme: 'light', watermarkPosition: 'br', watermarkSize: 80, watermarkInset: 4 } },
  { id: 'badge', label: 'Badge', patch: { watermarkEnabled: true, watermarkStyle: 'badge', watermarkTheme: 'light', watermarkPosition: 'bc', watermarkSize: 80, watermarkInset: 5 } },
  { id: 'glass', label: 'Glass', patch: { watermarkEnabled: true, watermarkStyle: 'glass', watermarkTheme: 'dark', watermarkPosition: 'tl', watermarkSize: 70, watermarkInset: 4 } },
]

// ─── Shadow scene ───────────────────────────────────────────────────────────

export type ShadowScene = {
  id: string
  label: string
  /** Neutral (black) shapes only: shadows darken, they never tint. */
  css: string
  /** Softness in canvas pixels. */
  blur: number
  /** Extra transform, e.g. to skew a window frame into perspective. */
  transform?: string
}

const plant = (markup: string) => `${svgUrl(markup)} center / cover no-repeat`
const stripes = (angle: number, gap: number, bar: number, alpha: number) =>
  `repeating-linear-gradient(${angle}deg, ${T} 0 ${gap}%, rgba(0, 0, 0, ${alpha}) ${gap}% ${gap + bar}%)`
const cross = (alpha: number) =>
  `linear-gradient(90deg, ${T} 47%, rgba(0, 0, 0, ${alpha}) 47% 53%, ${T} 53%), linear-gradient(0deg, ${T} 47%, rgba(0, 0, 0, ${alpha}) 47% 53%, ${T} 53%)`

export const SHADOW_SCENES: ShadowScene[] = [
  { id: 'blinds', label: 'Persianas', css: stripes(115, 7, 5, 0.34), blur: 16 },
  { id: 'blinds-steep', label: 'Persianas verticales', css: stripes(80, 8, 4, 0.3), blur: 14 },
  { id: 'blinds-wide', label: 'Persianas anchas', css: stripes(135, 12, 9, 0.28), blur: 22 },
  { id: 'window', label: 'Ventana', css: cross(0.45), blur: 12 },
  { id: 'window-skewed', label: 'Ventana en ángulo', css: cross(0.4), blur: 16, transform: 'skewX(-18deg) scale(1.4)' },
  { id: 'window-panes', label: 'Cristalera', css: `${stripes(90, 22, 3, 0.4)}, ${stripes(0, 30, 3, 0.4)}`, blur: 10 },
  { id: 'leaves', label: 'Hojas', css: plant(leavesSvg(createRandom(3))), blur: 4 },
  { id: 'leaves-large', label: 'Hojas grandes', css: plant(largeLeavesSvg(createRandom(5))), blur: 7 },
  { id: 'palm', label: 'Palmera', css: plant(palmSvg(createRandom(9))), blur: 4 },
  { id: 'palm-corner', label: 'Palmera en esquina', css: plant(palmCornerSvg(createRandom(13))), blur: 5 },
  { id: 'monstera', label: 'Monstera', css: plant(monsteraSvg()), blur: 5 },
  { id: 'foliage', label: 'Follaje', css: plant(foliageSvg(createRandom(29))), blur: 9 },
  { id: 'branch', label: 'Rama', css: plant(branchSvg(createRandom(17))), blur: 4 },
  { id: 'dappled', label: 'Luz moteada', css: `radial-gradient(20% 16% at 20% 30%, rgba(0, 0, 0, 0.35) 0%, ${T} 70%), radial-gradient(18% 14% at 70% 20%, rgba(0, 0, 0, 0.3) 0%, ${T} 70%), radial-gradient(24% 18% at 55% 75%, rgba(0, 0, 0, 0.32) 0%, ${T} 70%), radial-gradient(16% 12% at 88% 65%, rgba(0, 0, 0, 0.28) 0%, ${T} 70%)`, blur: 18 },
  { id: 'corner', label: 'Sombra de esquina', css: `radial-gradient(90% 90% at 0% 0%, rgba(0, 0, 0, 0.5) 0%, ${T} 65%)`, blur: 20 },
  { id: 'diagonal', label: 'Diagonal', css: `linear-gradient(125deg, rgba(0, 0, 0, 0.45) 0%, ${T} 55%)`, blur: 10 },
]

export function findShadowScene(id: string): ShadowScene {
  return SHADOW_SCENES.find((s) => s.id === id) ?? SHADOW_SCENES[0]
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
