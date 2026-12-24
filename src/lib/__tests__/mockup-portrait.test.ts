import { describe, it, expect } from 'vitest'
import { reviveDoc, createDoc } from '../mockup/document'
import { PORTRAIT_CONTROLS, PORTRAIT_MODES, PORTRAIT_PRESETS, buildPortrait, focusVeil, portraitFocus, portraitPatch, portraitTuning, rampTable } from '../mockup/portrait'
import { DEFAULT_MOCKUP_STATE, type MockupState } from '../mockup/state'

const SIZE = { width: 1600, height: 1000 }
const state = (patch: Partial<MockupState> = {}): MockupState => ({ ...DEFAULT_MOCKUP_STATE, portraitMode: 'lens', ...patch })
const build = (patch: Partial<MockupState> = {}) => buildPortrait(state(patch), SIZE)

describe('buildPortrait', () => {
  it('changes nothing when it is off', () => {
    expect(build({ portraitMode: 'none' })).toBeNull()
    expect(build({ portraitAmount: 0 })).toBeNull()
  })

  it('does something visible in every mode on offer', () => {
    for (const { id } of PORTRAIT_PRESETS) {
      const portrait = build({ portraitMode: id })!
      expect(portrait.lens.blurs.length, id).toBeGreaterThan(0)
      expect(portrait.vignette, id).not.toBeNull()
    }
  })

  it('blurs more the stronger the lens and the farther from the focus', () => {
    const blurs = build()!.lens.blurs.map((b) => b.sigma)
    expect(blurs).toEqual([...blurs].sort((a, b) => a - b))
    expect(build({ portraitAmount: 200 })!.lens.blurs[0].sigma).toBeGreaterThan(blurs[0])
    expect(build({ portraitAmount: 200 })!.backdropBlur).toBeGreaterThan(build()!.backdropBlur)
  })

  // Doses are shares of the width, or a 6K file would come out sharper than the screen.
  it('scales with the canvas', () => {
    const large = buildPortrait(state(), { width: 3200, height: 2000 })!
    expect(large.backdropBlur).toBeCloseTo(build()!.backdropBlur * 2, 1)
    expect(large.lens.blurs[3].sigma).toBeCloseTo(build()!.lens.blurs[3].sigma * 2, 1)
  })

  it('leaves out the steps that would not be seen', () => {
    const plain = build({ portraitTuning: { depth: 0, chromatic: 0, bloom: 0, black: 0, vignette: 0, backdrop: 0 } })!
    expect(plain.lens).toMatchObject({ blurs: [], split: null, glow: null })
    expect(plain).toMatchObject({ black: null, vignette: null, backdropBlur: 0 })
  })

  it('splits the colours along the chosen direction', () => {
    const along = build({ portraitTuning: { chromatic: 100, angle: 0 } })!.lens.split!
    const across = build({ portraitTuning: { chromatic: 100, angle: 90 } })!.lens.split!
    expect(along.x).toBeGreaterThan(1)
    expect(along.y).toBe(0)
    expect(across.x).toBe(0)
    expect(across.y).toBeCloseTo(along.x)
  })
})

describe('portraitFocus', () => {
  it('goes where it is told and turns from a circle into a band', () => {
    expect(portraitFocus(state({ portraitX: 25, portraitY: 80 }), SIZE)).toMatchObject({ x: 400, y: 800, stretch: 1 })
    expect(portraitFocus(state({ portraitShape: 50 }), SIZE).stretch).toBe(2)
    expect(portraitFocus(state({ portraitShape: 100 }), SIZE).stretch).toBeGreaterThan(100)
  })

  it('veils the pad with one embedded picture', () => {
    expect(focusVeil(state(), SIZE)).toMatch(/^url\("data:image\/svg\+xml/)
  })
})

describe('rampTable', () => {
  const table = (...args: Parameters<typeof rampTable>) => rampTable(...args).split(' ').map(Number)

  it('fills up between its two distances', () => {
    const values = table(0.4, 0.8)
    expect(values[0]).toBe(0)
    expect(values.at(-1)).toBe(1)
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })

  it('empties as the exact opposite', () => {
    const [full, empty] = [table(0.4, 0.8), table(0.4, 0.8, true)]
    full.forEach((value, i) => expect(value + empty[i]).toBeCloseTo(1))
  })
})

describe('portraitPatch', () => {
  it('starts each mode from its own settings', () => {
    expect(portraitPatch(state({ portraitTuning: { depth: 300 }, portraitAmount: 160 }), 'stage')).toEqual({ portraitMode: 'stage', portraitAmount: 100, portraitTuning: {} })
  })

  // The grain belongs to the mode: it leaves with it, but no other effect does.
  it('brings the grain of the modes that carry it and takes it away', () => {
    expect(portraitPatch({ vfx: 'none' }, 'cinema')).toMatchObject({ vfx: 'noise', vfxIntensity: 60 })
    expect(portraitPatch({ vfx: 'noise' }, 'none')).toMatchObject({ vfx: 'none' })
    expect(portraitPatch({ vfx: 'vhs' }, 'lens')).not.toHaveProperty('vfx')
  })

  it('keeps every setting within the range of its control', () => {
    expect(PORTRAIT_MODES).toHaveLength(6)
    for (const { tuning } of PORTRAIT_PRESETS) {
      for (const { key, min, max } of PORTRAIT_CONTROLS) {
        expect(tuning[key]).toBeGreaterThanOrEqual(min)
        expect(tuning[key]).toBeLessThanOrEqual(max)
      }
    }
  })

  it('lets the settings changed by hand win over those of the mode', () => {
    expect(portraitTuning({ portraitMode: 'prism', portraitTuning: { bloom: 5 } })).toEqual({ ...PORTRAIT_PRESETS[1].tuning, bloom: 5 })
  })
})

describe('documents saved before', () => {
  /** A document as it was stored, without some of today's fields. */
  function stored(patch: Partial<MockupState>, missing: (keyof MockupState)[]) {
    const doc = createDoc()
    const old: Partial<MockupState> = { ...doc.slides[0].state, ...patch }
    for (const key of missing) delete old[key]
    return { ...doc, slides: [{ ...doc.slides[0], state: old as MockupState }] }
  }

  // A logo used to take the place of the text: opening the document must not add it.
  it('keep showing only the logo they had', () => {
    const revived = reviveDoc(stored({ watermarkImage: 'data:logo' }, ['watermarkKind']))
    expect(revived.slides[0].state.watermarkKind).toBe('logo')
    expect(reviveDoc(stored({}, ['watermarkKind'])).slides[0].state.watermarkKind).toBe('both')
  })

  it('open with the settings that did not exist yet', () => {
    const fields: (keyof MockupState)[] = ['portraitAmount', 'portraitTuning', 'portraitX', 'portraitY', 'portraitSize', 'portraitShape', 'portraitAngle', 'sceneBlend']
    const revived = reviveDoc(stored({ portraitMode: 'cinema' }, fields)).slides[0].state
    for (const key of fields) expect(revived[key], key).toEqual(DEFAULT_MOCKUP_STATE[key])
    expect(buildPortrait(revived, SIZE)).not.toBeNull()
  })
})
