// Magic Presets: complete looks derived from the screenshot itself. Each one
// pairs a palette-generated background with a style, shadow and angle chosen
// to make that particular screenshot stand out.

import { BACKGROUND_CATEGORIES, type BackgroundPreset, type BackgroundTone, type ShadowMode, type StyleId } from './catalog'
import { SHADOW_SCENES, createRandom, type VfxId } from './effects'
import type { PortraitMode } from './portrait'
import { buildMagicBackgrounds, type MagicFamilyId } from './magic-backgrounds'
import { analysePalette, type PaletteAnalysis } from './palette'
import { LAYOUTS } from './layouts'
import { shapesFor } from './shapes'
import type { Look } from './state'

/**
 * Background tones in order of preference for a screenshot of a given tone.
 * Contrast first: a dark interface pops on a vivid or light backdrop and sinks
 * into a dark one; a light interface is the mirror image.
 */
const CONTRAST_ORDER: Record<PaletteAnalysis['tone'], BackgroundTone[]> = {
  dark: ['vivid', 'light', 'dark'],
  light: ['dark', 'vivid', 'light'],
  mid: ['vivid', 'dark', 'light'],
}

/**
 * A coloured glow reads beautifully on a dark backdrop and turns muddy on a
 * light one, and it needs a colourful screenshot to have a colour to glow with.
 */
function shadowFor(tone: BackgroundTone | undefined, analysis: PaletteAnalysis, preferGlow: boolean): ShadowMode {
  return preferGlow && tone === 'dark' && analysis.vivid ? 'adaptive' : 'spread'
}

export function buildMagicLooks(palette: string[]): Look[] {
  const backgrounds = buildMagicBackgrounds(palette)
  if (backgrounds.length === 0) return []

  const analysis = analysePalette(palette)
  const order = CONTRAST_ORDER[analysis.tone]

  /** Backgrounds ranked by contrast with this screenshot. */
  const ranked = [...backgrounds].sort((a, b) => order.indexOf(a.tone!) - order.indexOf(b.tone!))
  /** The first of a tone, from the families that suit the look best. */
  const firstOf = (tone: BackgroundTone, ...families: MagicFamilyId[]): BackgroundPreset =>
    families.map((id) => backgrounds.find((b) => b.tone === tone && b.group === id)).find((b) => b !== undefined) ?? backgrounds.find((b) => b.tone === tone) ?? ranked[0]

  const contrast = firstOf(ranked[0].tone!, 'aurora', 'color')
  const runnerUp = firstOf(ranked.find((b) => b.tone !== contrast.tone)?.tone ?? contrast.tone!, 'mesh', 'aurora')
  const dark = firstOf('dark', 'mesh', 'aurora')
  const vivid = firstOf('vivid', 'color')
  const light = firstOf('light', 'mesh', 'aurora')
  const surface = firstOf('light', 'texture', 'color')

  return [
    {
      id: 'magic-contrast',
      label: 'Contraste',
      patch: {
        backgroundId: contrast.id,
        magicSeed: 0,
        styleId: 'default',
        shadowMode: shadowFor(contrast.tone, analysis, false),
        shadowOpacity: contrast.tone === 'dark' ? 55 : 40,
        sceneId: 'none',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        zoom: 100,
        lightIntensity: 0,
        noise: 0,
        vignette: 0,
      },
    },
    {
      id: 'magic-glow',
      label: 'Glow',
      patch: {
        backgroundId: dark.id,
        magicSeed: 0,
        // Glass takes the colour opposite to the interface so its rim shows.
        styleId: analysis.tone === 'dark' ? 'glass-light' : 'glass-dark',
        shadowMode: shadowFor(dark.tone, analysis, true),
        shadowOpacity: 60,
        sceneId: analysis.vivid ? 'shapes' : 'none',
        ...shapesFor(analysis.brand[0]),
        rotateX: 8,
        rotateY: -14,
        rotateZ: 2,
        zoom: 90,
        lightIntensity: 25,
        noise: 10,
        vignette: 0,
      },
    },
    {
      id: 'magic-vivid',
      label: 'Vivid',
      patch: {
        backgroundId: vivid.id,
        magicSeed: 0,
        styleId: analysis.tone === 'dark' ? 'border' : 'outline',
        shadowMode: 'hug',
        shadowOpacity: 35,
        sceneId: 'none',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        zoom: 96,
        lightIntensity: 0,
        noise: 0,
        vignette: 0,
      },
    },
    {
      id: 'magic-soft',
      label: 'Soft',
      patch: {
        backgroundId: light.id,
        magicSeed: 0,
        styleId: 'inset-light',
        shadowMode: shadowFor(light.tone, analysis, false),
        shadowOpacity: 30,
        sceneId: 'none',
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        zoom: 94,
        lightIntensity: 20,
        noise: 0,
        vignette: 0,
      },
    },
    {
      id: 'magic-hero',
      label: 'Hero',
      patch: {
        backgroundId: runnerUp.id,
        magicSeed: 0,
        styleId: 'default',
        shadowMode: shadowFor(runnerUp.tone, analysis, true),
        shadowOpacity: 55,
        sceneId: 'none',
        rotateX: 18,
        rotateY: 0,
        rotateZ: -4,
        zoom: 102,
        lightIntensity: 15,
        noise: 8,
        // A vignette frames a dark scene and just greys out a light one.
        vignette: runnerUp.tone === 'dark' ? 30 : 0,
      },
    },
    {
      id: 'magic-editorial',
      label: 'Editorial',
      patch: {
        backgroundId: surface.tone === 'light' ? surface.id : contrast.id,
        magicSeed: 0,
        styleId: 'default',
        shadowMode: 'spread',
        shadowOpacity: 38,
        // Window-blind light only makes sense falling on a light surface.
        ...(surface.tone === 'light' ? { sceneId: 'shadow' as const, sceneShadowId: 'window-leaves', sceneOpacity: 45, sceneBlend: 'shade' as const } : { sceneId: 'none' as const }),
        rotateX: 0,
        rotateY: 0,
        rotateZ: 0,
        zoom: 92,
        lightIntensity: 0,
        noise: 0,
        vignette: 0,
      },
    },
  ]
}

/** Families that hold up behind any screenshot, for the shuffled looks. */
const SHUFFLE_FAMILIES = ['gradient', 'glass', 'desktop', 'abstract', 'earth', 'cosmic', 'mystic', 'radiant']
const SHUFFLE_STYLES: StyleId[] = ['default', 'default', 'glass-light', 'glass-dark', 'liquid', 'clear', 'outline', 'border', 'bezel', 'inset-light', 'stack']
const SHUFFLE_PORTRAITS: PortraitMode[] = ['none', 'none', 'none', 'lens', 'prism', 'spotlight', 'stage']
const SHUFFLE_VFX: VfxId[] = ['none', 'none', 'none', 'none', 'light-leak', 'noise', 'particles']
const SHUFFLE_LAYOUTS = LAYOUTS.slice(0, 7)

/**
 * A fresh batch of looks for each seed: half the backdrops come from the
 * screenshot's palette and half from the catalogue. Same seed, same batch.
 */
export function shuffleLooks(palette: string[], seed: number, count = 6): Look[] {
  const next = createRandom(seed)
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]
  const magic = buildMagicBackgrounds(palette)
  const catalogue = BACKGROUND_CATEGORIES.filter((c) => SHUFFLE_FAMILIES.includes(c.id))

  return Array.from({ length: count }, (_, i) => {
    const background = magic.length > 0 && i % 2 === 0 ? pick(magic) : pick(pick(catalogue).presets)
    const { rotateX, rotateY, rotateZ, zoom } = i % 3 === 0 ? LAYOUTS[0] : pick(SHUFFLE_LAYOUTS)
    const shadowScene = next() < 0.18
    return {
      id: `shuffle-${seed}-${i}`,
      label: background.label,
      patch: {
        backgroundId: background.id,
        magicSeed: 0,
        styleId: pick(SHUFFLE_STYLES),
        shadowMode: pick(['spread', 'spread', 'hug', 'adaptive'] as const),
        shadowOpacity: 35 + Math.round(next() * 30),
        sceneId: shadowScene ? 'shadow' : 'none',
        ...(shadowScene ? { sceneShadowId: pick(SHADOW_SCENES).id, sceneOpacity: 45, sceneBlend: 'shade' as const } : null),
        portraitMode: pick(SHUFFLE_PORTRAITS),
        portraitAmount: 100,
        portraitTuning: {},
        vfx: pick(SHUFFLE_VFX),
        vfxIntensity: 40,
        noiseKind: 'fine' as const,
        noise: next() < 0.35 ? 25 : 0,
        vignette: 0,
        lightIntensity: 0,
        rotateX,
        rotateY,
        rotateZ,
        zoom,
      },
    }
  })
}
