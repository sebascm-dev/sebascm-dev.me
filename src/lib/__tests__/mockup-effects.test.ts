import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  SHADOW_SCENES,
  SHAPE_COMPOSITIONS,
  SHAPE_KINDS,
  VFX_OPTIONS,
  WATERMARK_KINDS,
  buildShapes,
  buildVfxLayers,
  shadowLayer,
  shadowPicture,
  watermarkParts,
  watermarkPlacement,
} from '../mockup/effects'

describe('buildVfxLayers', () => {
  it('draws nothing for none or at zero intensity', () => {
    expect(buildVfxLayers('none', 80)).toEqual([])
    expect(buildVfxLayers('vhs', 0)).toEqual([])
  })

  it('builds at least one layer for every effect on offer', () => {
    for (const option of VFX_OPTIONS.filter((o) => o.id !== 'none')) {
      expect(buildVfxLayers(option.id, 60).length).toBeGreaterThan(0)
    }
  })

  // Intensity is the one knob: it must visibly scale the effect.
  it('scales the layer opacity with the intensity', () => {
    const soft = buildVfxLayers('light-leak', 20)[0].opacity
    const strong = buildVfxLayers('light-leak', 100)[0].opacity
    expect(strong).toBeGreaterThan(soft)
    expect(strong).toBeLessThanOrEqual(1)
  })

  // The same effect is drawn small on screen and at full size in the file.
  it('keeps lines and grain to scale with the canvas', () => {
    const [screen] = buildVfxLayers('tv', 60, 0.5)
    const [file] = buildVfxLayers('tv', 60, 1)
    expect(screen.background).toContain('2.6px')
    expect(file.background).toContain('5.2px')
    expect(buildVfxLayers('noise', 60, 0.5)[0].backgroundSize).toBe('130px')
  })

  // The exporter looks for addresses with this same expression. A loose quote
  // makes it take a reference inside the picture for a file, and drop the picture.
  it('embeds its pictures so that the exporter reads each one whole', () => {
    for (const { id } of VFX_OPTIONS) {
      for (const { background } of buildVfxLayers(id, 60)) {
        for (const [, , address] of background.matchAll(/url\((['"]?)([^'"]+?)\1\)/g)) expect(address, id).toMatch(/^data:/)
      }
    }
  })

  it('offers the shots.so effect list', () => {
    expect(VFX_OPTIONS.map((o) => o.id)).toEqual([
      'none', 'tv', 'vhs', 'vhs-glitch', 'noise', 'light-leak', 'tech-glitch', 'particles', 'glitter',
    ])
  })
})

describe('watermarkPlacement', () => {
  it('pins a corner position by its two edges, inset by a share of the canvas', () => {
    expect(watermarkPlacement('br', 5)).toEqual({ right: '5%', bottom: '5%' })
    expect(watermarkPlacement('tl', 3)).toEqual({ left: '3%', top: '3%' })
  })

  // Centred positions cannot use a single edge; they centre with a transform.
  it('centres the middle positions with a transform', () => {
    expect(watermarkPlacement('bc', 5)).toEqual({ left: '50%', bottom: '5%', transform: 'translateX(-50%)' })
    expect(watermarkPlacement('mc', 5)).toEqual({ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' })
    expect(watermarkPlacement('ml', 4)).toEqual({ left: '4%', top: '50%', transform: 'translateY(-50%)' })
  })
})

describe('watermarkParts', () => {
  const full = { watermarkEnabled: true, watermarkKind: 'both', watermarkImage: 'data:logo', watermarkText: ' sebascm.dev ' } as const

  it('shows what each kind asks for', () => {
    expect(watermarkParts(full)).toEqual({ logo: 'data:logo', text: 'sebascm.dev' })
    expect(watermarkParts({ ...full, watermarkKind: 'logo' })).toEqual({ logo: 'data:logo', text: '' })
    expect(watermarkParts({ ...full, watermarkKind: 'text' })).toEqual({ logo: null, text: 'sebascm.dev' })
    expect(WATERMARK_KINDS.map((k) => k.id)).toEqual(['both', 'logo', 'text'])
  })

  // An empty badge would leave a stray pill on the canvas.
  it('shows nothing when it is off or there is nothing to show', () => {
    expect(watermarkParts({ ...full, watermarkEnabled: false })).toBeNull()
    expect(watermarkParts({ ...full, watermarkImage: null, watermarkText: '  ' })).toBeNull()
    expect(watermarkParts({ ...full, watermarkKind: 'logo', watermarkImage: null })).toBeNull()
  })

  it('makes do with the half it has', () => {
    expect(watermarkParts({ ...full, watermarkImage: null })).toEqual({ logo: null, text: 'sebascm.dev' })
  })
})

describe('shadow scenes', () => {
  it('offers a wide set of overlays with unique ids', () => {
    expect(SHADOW_SCENES.length).toBeGreaterThanOrEqual(12)
    expect(new Set(SHADOW_SCENES.map((s) => s.id)).size).toBe(SHADOW_SCENES.length)
  })

  it('has a picture and a thumbnail for each one', () => {
    for (const { id } of SHADOW_SCENES) {
      for (const mini of [false, true]) expect(existsSync(join(process.cwd(), 'public', shadowPicture(id, mini))), `${id} ${mini}`).toBe(true)
    }
  })

  it('falls back to the first overlay for an unknown id', () => {
    expect(shadowPicture('nope')).toBe(shadowPicture(SHADOW_SCENES[0].id))
  })

  // A stencil over plain black or white: any hue would tint the mockup, and a
  // blend mode would do nothing on a canvas without a background.
  it('darkens with black where there is no light and brightens with white where there is', () => {
    const shade = shadowLayer('palm', 'shade', 50)
    const glow = shadowLayer('palm', 'glow', 50)
    expect(shade).toMatchObject({ background: '#000000', opacity: 0.5 })
    expect(shade.mask).toContain('exclude')
    expect(glow).toMatchObject({ background: '#ffffff', opacity: 0.5 })
    expect(glow.mask).not.toContain('exclude')
  })
})

describe('buildShapes', () => {
  it('lays out the chosen composition', () => {
    const shapes = buildShapes({ composition: 0, kind: null, seed: null })
    expect(shapes.length).toBe(SHAPE_COMPOSITIONS[0].length)
  })

  it('replaces every shape with the picked kind', () => {
    const shapes = buildShapes({ composition: 1, kind: 'sphere', seed: null })
    expect(shapes.every((s) => s.kind === 'sphere')).toBe(true)
  })

  // Randomize must be reproducible: the same seed has to redraw the same scene
  // after an undo, a re-render or an export.
  it('generates the same random scene for the same seed', () => {
    const a = buildShapes({ composition: 0, kind: null, seed: 42 })
    const b = buildShapes({ composition: 0, kind: null, seed: 42 })
    expect(a).toEqual(b)
    expect(buildShapes({ composition: 0, kind: null, seed: 7 })).not.toEqual(a)
  })

  it('keeps random shapes inside the canvas and of a sensible size', () => {
    for (const shape of buildShapes({ composition: 0, kind: null, seed: 123 })) {
      expect(shape.x).toBeGreaterThanOrEqual(-10)
      expect(shape.x).toBeLessThanOrEqual(110)
      expect(shape.size).toBeGreaterThan(0)
      expect(SHAPE_KINDS.map((k) => k.id)).toContain(shape.kind)
    }
  })

  it('wraps the composition index so the carousel can cycle freely', () => {
    expect(buildShapes({ composition: SHAPE_COMPOSITIONS.length, kind: null, seed: null })).toEqual(
      buildShapes({ composition: 0, kind: null, seed: null }),
    )
  })
})
