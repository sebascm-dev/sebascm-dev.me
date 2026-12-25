import { describe, it, expect } from 'vitest'
import { VFX_PROGRAMS, buildMagicBackgrounds, buildMagicInks, type VfxProgram } from '../mockup'
import { fragmentSource, type Program } from '../../app/(admin)/admin/mockups/_components/shaders'

// There is no GPU here to compile them: this looks for what has broken one.

const PALETTE = ['#f97316', '#0f766e', '#fdba74', '#1e293b']
const EFFECTS = Object.keys(VFX_PROGRAMS) as VfxProgram[]
const TEXTURES = [...new Set(buildMagicBackgrounds(PALETTE).flatMap(({ group, painting }) => (group === 'texture' && painting ? [painting.program] : [])))]
const INKS = [...new Set(buildMagicInks(PALETTE).flatMap(({ painting }) => (painting ? [painting.program] : [])))]
const ALL: Program[] = [...new Set<Program>([...EFFECTS, ...TEXTURES, ...INKS, 'shade'])]

const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

/** Words GLSL ES 3.00 keeps for itself, and that read like good names. */
const RESERVED = /\b(?:float|int|uint|bool|vec[234]|ivec[234]|mat[234])\s+(attribute|varying|coherent|volatile|restrict|readonly|writeonly|resource|atomic_uint|noperspective|patch|sample|subroutine|common|partition|active|asm|class|union|enum|typedef|template|this|goto|inline|noinline|public|static|extern|external|interface|long|short|double|half|fixed|unsigned|superp|input|output|filter|sizeof|cast|namespace|using)\b/

describe('programs of the painter', () => {
  it('has one for each effect, texture and ink', () => {
    expect(TEXTURES.length).toBeGreaterThan(12)
    for (const program of ALL) {
      const source = fragmentSource(program)
      // Nothing may come before the version.
      expect(source.startsWith('#version 300 es'), program).toBe(true)
      expect(source, program).toContain('void main()')
      expect(source, program).not.toContain('undefined')
    }
  })

  it('names nothing with a word of the language, and closes what it opens', () => {
    for (const program of ALL) {
      const source = withoutComments(fragmentSource(program))
      expect(source.match(RESERVED)?.[1], program).toBeUndefined()
      for (const [open, close] of ['{}', '()', '[]']) expect(source.split(open).length, `${program} ${open}`).toBe(source.split(close).length)
    }
  })

  it('moves the effects, the textures and the shadows with the time of the slide', () => {
    for (const program of [...EFFECTS, ...TEXTURES, 'shade'] as Program[]) {
      // What the preamble has of it does not count: declaring it, and a helper.
      const own = withoutComments(fragmentSource(program)).replace('uniform float uTime;', '').replace(/vec2 stray\([\s\S]*?\n}/, '')
      expect(own, program).toMatch(/\buTime\b|\bstray\(/)
    }
  })
})
