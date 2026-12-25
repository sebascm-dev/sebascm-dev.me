// Effects & scenes: VFX overlays, watermark placement and shadow overlays.
// Plain data all of it, CSS values or what the painter is told to draw, so that
// each effect can be tested without a browser.

import type { MockupState } from './state'
import { svgDataUrl } from './svg'

// ─── Shared helpers ─────────────────────────────────────────────────────────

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

// ─── VFX ────────────────────────────────────────────────────────────────────

/** Effects the editor paints, and that go with the time of the slide. */
export type VfxProgram = 'tv' | 'vhs' | 'vhs-glitch' | 'light-leak' | 'tech-glitch' | 'particles' | 'glitter'
export type VfxId = 'none' | 'noise' | VfxProgram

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

/** `screen` only adds light; `overlay` darkens too, on either side of a grey that changes nothing. */
export type VfxBlend = 'screen' | 'overlay'

/** How each one falls on what is under it, and the second of it that a picture which does not move shows. */
export const VFX_PROGRAMS: Record<VfxProgram, { blend: VfxBlend; still: number }> = {
  tv: { blend: 'overlay', still: 0.7 },
  vhs: { blend: 'overlay', still: 0.5 },
  'vhs-glitch': { blend: 'overlay', still: 0.77 },
  'light-leak': { blend: 'screen', still: 4.5 },
  'tech-glitch': { blend: 'screen', still: 1.45 },
  particles: { blend: 'screen', still: 0 },
  glitter: { blend: 'screen', still: 0 },
}

/** What an effect puts over the whole canvas, above the mockup. */
export type VfxLayer = { blend: VfxBlend; opacity: number } & ({ program: VfxProgram; still: number } | { tile: string; /** Of one repetition, in canvas pixels. */ size: number })

/** @param intensity 0-100; how much of the effect there is to see. */
export function vfxLayer(vfx: VfxId, intensity: number): VfxLayer | null {
  if (vfx === 'none' || intensity <= 0) return null
  const opacity = Math.min(1, intensity / 100)
  if (vfx === 'noise') return { blend: 'overlay', opacity: opacity * 0.8, tile: NOISE_TILE, size: 260 }
  return { ...VFX_PROGRAMS[vfx], opacity, program: vfx }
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

/**
 * Sunlight through plants and windows, drawn by scripts/mockup-shadows.mjs. In a
 * film they move: leaves sway in the wind, and what lets the light through goes
 * to one side as the sun does.
 */
export const SHADOW_SCENES: { id: string; label: string; sway?: number; drift?: [x: number, y: number] }[] = [
  { id: 'blinds', label: 'Persianas', drift: [0.33, 0.94] },
  { id: 'diagonal', label: 'Rayos en diagonal', drift: [0.88, 0.47] },
  { id: 'foliage', label: 'Follaje', sway: 1 },
  { id: 'dappled', label: 'Luz moteada', sway: 1.1 },
  { id: 'leaves-large', label: 'Hojas grandes', sway: 1.1 },
  { id: 'monstera', label: 'Monstera', sway: 1.1 },
  { id: 'window-skewed', label: 'Ventana en ángulo', drift: [0.95, 0.3] },
  { id: 'palm', label: 'Palmera', sway: 1 },
  { id: 'window', label: 'Ventana', drift: [0.95, 0.3] },
  { id: 'window-leaves', label: 'Ventana con ramas', sway: 0.25, drift: [0.95, 0.3] },
  { id: 'window-blinds', label: 'Ventana con persiana', drift: [0.3, 0.95] },
  { id: 'window-panes', label: 'Cristalera', drift: [0.95, 0.3] },
  { id: 'arch', label: 'Arco', drift: [1, 0.1] },
  { id: 'leaves', label: 'Hojas', sway: 1 },
  { id: 'leaves-soft', label: 'Hojas lejanas', sway: 1.2 },
  { id: 'branch', label: 'Rama', sway: 1 },
  { id: 'olive', label: 'Olivo', sway: 1 },
  { id: 'fern', label: 'Helecho', sway: 1 },
  { id: 'palm-corner', label: 'Palmera en la esquina', sway: 1 },
  { id: 'palm-fan', label: 'Palmito', sway: 1 },
  { id: 'blinds-steep', label: 'Persianas verticales', drift: [0.96, -0.28] },
  { id: 'curtain', label: 'Cortina', sway: 0.45, drift: [1, 0] },
  { id: 'corner', label: 'Esquina en sombra', drift: [0.7, 0.7] },
]
const sceneOf = (id: string) => SHADOW_SCENES.find((s) => s.id === id) ?? SHADOW_SCENES[0]

/** Address of a shadow: white where the light falls and dark where it does not. */
export function shadowPicture(id: string, mini = false): string {
  return `/images/mockups/sombras/${sceneOf(id).id}${mini ? '-mini' : ''}.webp`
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

/** The same shadow, for the painter to move it. */
export function shadowStroke(id: string, blend: SceneBlend): { program: 'shade'; params: number[]; picture: string } {
  const { sway = 0, drift = [0, 0] } = sceneOf(id)
  return { program: 'shade', params: [blend === 'glow' ? 1 : 0, sway, ...drift], picture: shadowPicture(id) }
}
