import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  SHADOW_SCENES,
  VFX_OPTIONS,
  WATERMARK_KINDS,
  shadowLayer,
  shadowPicture,
  shadowStroke,
  vfxLayer,
  watermarkParts,
  watermarkPlacement,
} from '../mockup/effects'

describe('vfxLayer', () => {
  const EFFECTS = VFX_OPTIONS.map((o) => o.id).filter((id) => id !== 'none')

  it('draws nothing for none or at zero intensity', () => {
    expect(vfxLayer('none', 80)).toBeNull()
    expect(vfxLayer('vhs', 0)).toBeNull()
  })

  it('draws every effect on offer, with a program or with a tile', () => {
    for (const id of EFFECTS) {
      const layer = vfxLayer(id, 60)!
      expect(['screen', 'overlay'], id).toContain(layer.blend)
      if ('tile' in layer) {
        expect(layer.size).toBeGreaterThan(0)
        // The exporter takes for a file any address that is not whole.
        expect(layer.tile).toMatch(/^url\("data:[^"]+"\)$/)
      } else {
        expect(layer.program).toBe(id)
        expect(layer.still).toBeGreaterThanOrEqual(0)
      }
    }
  })

  // Intensity is the one knob: it must visibly scale the effect.
  it('scales the layer opacity with the intensity', () => {
    for (const id of EFFECTS) {
      const soft = vfxLayer(id, 20)!.opacity
      const strong = vfxLayer(id, 100)!.opacity
      expect(strong, id).toBeGreaterThan(soft)
      expect(strong, id).toBeLessThanOrEqual(1)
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

  it('moves every one of them in a film, from the same picture', () => {
    for (const { id } of SHADOW_SCENES) {
      const { params, picture } = shadowStroke(id, 'shade')
      const [glows, sway, x, y] = params
      expect(glows).toBe(0)
      expect(sway > 0 || x !== 0 || y !== 0, id).toBe(true)
      // The way it goes is a direction: how far, the program knows.
      expect(Math.hypot(x, y), id).toBeLessThanOrEqual(1.01)
      expect(picture).toBe(shadowPicture(id))
    }
    expect(shadowStroke('palm', 'glow').params[0]).toBe(1)
  })
})
