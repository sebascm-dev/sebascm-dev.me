import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  DEFAULT_MOCKUP_STATE,
  PLAIN,
  STILL,
  arrangementsFor,
  clipAt,
  createMockupMotion,
  createMove,
  createSlide,
  createText,
  createTextClip,
  createTextMotion,
  filmLength,
  isStill,
  poseAt,
  sceneAt,
  scenesOf,
  slideFamilies,
  textPose,
  wholeAt,
  type MockupMotionId,
  type MockupState,
  type Move,
  type Slide,
  type SlideAnimation,
} from '../mockup'

const span = (start: number, end: number) => ({ start, end })
const slideWith = (animation: Partial<SlideAnimation>, state: Partial<MockupState> = {}): Slide => ({
  ...createSlide({ ...DEFAULT_MOCKUP_STATE, ...state }),
  animation: { ...DEFAULT_ANIMATION, ...animation },
})
const poseOf = (slide: Slide, at: number) => poseAt([slide], 0, at)
/** A mockup that takes a second to come, or to go. */
const inASecond = (id: MockupMotionId) => ({ ...createMockupMotion(id), duration: 1000 })
const away = { ...DEFAULT_MOCKUP_STATE, zoom: 200, offsetX: 20, rotateY: 30 }
const moveTo = (start: number, end: number, patch: Partial<Move> = {}): Move => ({ ...createMove(away, span(start, end)), ...patch })
/** Longest step of a value along the slide, looking often enough to see any jump. */
function longestStep(slide: Slide, read: (at: number) => number): number {
  const values = Array.from({ length: slide.animation.duration / 10 }, (_, i) => read(i * 10))
  return Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i])))
}

describe('scenes', () => {
  const doc = { slides: [slideWith({ duration: 4000 }), slideWith({ duration: 6000 })] }

  it('puts the slides one after the other', () => {
    expect(filmLength(doc)).toBe(10_000)
    expect(scenesOf(doc)).toMatchObject([span(0, 4000), span(4000, 10_000)])
  })

  it('finds the one on at a time, up to the very end', () => {
    const scenes = scenesOf(doc)
    expect(sceneAt(scenes, 0).index).toBe(0)
    expect(sceneAt(scenes, 3999).index).toBe(0)
    expect(sceneAt(scenes, 4000).index).toBe(1)
    expect(sceneAt(scenes, 10_000).index).toBe(1)
  })
})

describe('a slide with nothing to move', () => {
  it('stays as it was designed', () => {
    const slide = slideWith({}, { zoom: 120, offsetX: 5, rotateX: 10 })
    expect(isStill(slide.animation)).toBe(true)
    for (const at of [0, 3000, 10_000]) {
      const { look, seats, text, glide, spots, veil, content } = poseOf(slide, at)
      expect(look).toBe(STILL)
      expect(seats).toHaveLength(1)
      expect(seats[0].camera).toMatchObject({ zoom: 120, offsetX: 5, rotateX: 10 })
      expect([text, spots, veil]).toEqual([null, null, null])
      expect(glide).toEqual([])
      expect(content).toEqual({ scale: 1, x: 0 })
    }
  })

  it('only enlarges the background when it has parallax', () => {
    expect(poseOf(slideWith({}), 0).backdrop.scale).toBeCloseTo(1.12)
    expect(poseOf(slideWith({ parallax: false }), 0).backdrop.scale).toBe(1)
    expect(poseOf(slideWith({}, { zoom: 200 }), 0).backdrop.scale).toBeCloseTo(1.12 * 1.268)
    // However far the camera goes, the edges of the background stay out of sight.
    expect(poseOf(slideWith({}, { zoom: 25 }), 0).backdrop.scale).toBeGreaterThan(1)
  })
})

describe('the camera', () => {
  const zoomAt = (slide: Slide, at: number) => poseOf(slide, at).seats[0].camera.zoom

  it('goes to the place of a block, stays there and comes back', () => {
    const slide = slideWith({ moves: [moveTo(2000, 5000)] })
    expect(zoomAt(slide, 1999)).toBe(100)
    expect(zoomAt(slide, 2500)).toBeGreaterThan(100)
    expect(zoomAt(slide, 3000)).toBe(200)
    expect(zoomAt(slide, 4999)).toBe(200)
    expect(zoomAt(slide, 5500)).toBeLessThan(200)
    expect(zoomAt(slide, 6000)).toBe(100)
    expect(isStill(slide.animation)).toBe(false)
  })

  it('goes straight to a block that starts where another ends', () => {
    const next = { ...away, zoom: 150 }
    const slide = slideWith({ moves: [moveTo(1000, 3000), { ...createMove(next, span(3000, 5000)) }] })
    const zooms = Array.from({ length: 100 }, (_, i) => zoomAt(slide, 3000 + i * 10))
    expect(Math.min(...zooms)).toBeGreaterThan(149.9)
    expect(zoomAt(slide, 4000)).toBe(150)
  })

  it('turns back from wherever it was when a block is shorter than the way', () => {
    const slide = slideWith({ moves: [moveTo(1000, 1300)] })
    expect(Math.max(...Array.from({ length: 300 }, (_, i) => zoomAt(slide, i * 10)))).toBeLessThan(195)
    expect(longestStep(slide, (at) => zoomAt(slide, at))).toBeLessThan(5)
    expect(zoomAt(slide, 2300)).toBeCloseTo(100)
  })

  it('takes as long as the block to get there when it is told to', () => {
    const slide = slideWith({ moves: [moveTo(1000, 5000, { fitted: true, curve: 'linear' })] })
    expect(zoomAt(slide, 3000)).toBeCloseTo((DEFAULT_MOCKUP_STATE.zoom + 200) / 2)
    // It comes back in its own time.
    expect(zoomAt(slide, 6000)).toBeCloseTo(DEFAULT_MOCKUP_STATE.zoom)
  })

  it('stays until the end when the block does', () => {
    const slide = slideWith({ moves: [moveTo(8000, 10_000)] })
    expect(zoomAt(slide, 10_000)).toBe(200)
  })

  it('leaves out the blocks that are hidden', () => {
    expect(zoomAt(slideWith({ moves: [moveTo(1000, 5000, { hidden: true })] }), 3000)).toBe(100)
  })

  it('sets off from where the block that opens the slide says', () => {
    const from = { ...createMove({ ...DEFAULT_MOCKUP_STATE, zoom: 40 }, span(0, 1)), portrait: true }
    const slide = slideWith({ moves: [moveTo(0, 3000, { from })] })
    expect(zoomAt(slide, 0)).toBe(40)
    expect(poseOf(slide, 0).portrait).toBe(1)
    expect(zoomAt(slide, 500)).toBeGreaterThan(40)
    expect(zoomAt(slide, 1000)).toBe(200)
    expect(poseOf(slide, 1000).portrait).toBe(0)
    // It comes back to where the slide has it, and not to where it set off from.
    expect(zoomAt(slide, 4000)).toBeCloseTo(DEFAULT_MOCKUP_STATE.zoom)
    // Anywhere else, where it set off from does not count.
    expect(zoomAt(slideWith({ moves: [moveTo(1000, 3000, { from })] }), 0)).toBe(DEFAULT_MOCKUP_STATE.zoom)
  })

  it('takes the background and the portrait along', () => {
    const slide = slideWith({ moves: [moveTo(1000, 5000, { portrait: true })] })
    expect(poseOf(slide, 0).portrait).toBe(0)
    expect(poseOf(slide, 3000).portrait).toBe(1)
    expect(poseOf(slide, 3000).backdrop.scale).toBeGreaterThan(poseOf(slide, 0).backdrop.scale)
  })
})

describe('groups', () => {
  const group: Partial<MockupState> = { deviceId: 'iphone-18-pro', variantId: 'black', count: 3 }

  it('goes as one unless told otherwise', () => {
    expect(poseOf(slideWith({ enter: inASecond('fade'), moves: [moveTo(3000, 5000)] }, group), 100).seats).toHaveLength(1)
  })

  it('sends its devices one after the other', () => {
    const slide = slideWith({ enter: { ...inASecond('fade'), by: 'device' } }, group)
    const { look, seats } = poseOf(slide, 400)
    expect(look).toBe(STILL)
    const [a, b, c] = seats.map((seat) => seat.look.opacity)
    expect(a).toBeGreaterThan(b)
    expect(b).toBeGreaterThan(c)
    expect(poseOf(slide, 1000).seats.every((seat) => seat.look === STILL)).toBe(true)
  })

  it('opens with another composition', () => {
    const [, other] = arrangementsFor(slideFamilies({ ...DEFAULT_MOCKUP_STATE, ...group }))
    const at = createMove({ ...DEFAULT_MOCKUP_STATE, ...group }, span(0, 1000))
    const slide = slideWith({ moves: [{ ...at, from: { ...at, arrangementId: other.id } }] }, group)
    const during = poseOf(slideWith({ moves: [moveTo(0, 5000, { arrangementId: other.id })] }, group), 4000).spots
    expect(poseOf(slide, 0).spots).toEqual(during)
    expect(poseOf(slide, 5000).spots).not.toEqual(during)
  })

  it('takes another composition for a while', () => {
    const [, other] = arrangementsFor(slideFamilies({ ...DEFAULT_MOCKUP_STATE, ...group }))
    const slide = slideWith({ moves: [moveTo(2000, 5000, { arrangementId: other.id })] }, group)
    const before = poseOf(slide, 0).spots!
    const during = poseOf(slide, 4000).spots!
    expect(before).toHaveLength(3)
    expect(during).not.toEqual(before)
    expect(poseOf(slide, 9000).spots).toEqual(before)
    expect(longestStep(slide, (at) => poseOf(slide, at).spots![0].x)).toBeLessThan(2)
  })
})

describe('coming and going', () => {
  it('enters at the start and leaves at the end', () => {
    const slide = slideWith({ enter: inASecond('fade'), exit: inASecond('zoom-in') })
    expect(poseOf(slide, 0).look.opacity).toBe(0)
    expect(poseOf(slide, 500).look.opacity).toBeCloseTo(0.5)
    expect(poseOf(slide, 1000).look).toBe(STILL)
    expect(poseOf(slide, 9000).look).toBe(STILL)
    expect(poseOf(slide, 9999).look.scale).toBeCloseTo(0.65, 1)
  })

  it('is there whatever it does while its camera is being set', () => {
    const slide = slideWith({ enter: inASecond('fade'), exit: { ...inASecond('fade'), by: 'device' } }, { count: 2 })
    expect(poseAt([slide], 0, 0, { whole: true }).look).toBe(STILL)
    expect(poseAt([slide], 0, 9900, { whole: true }).seats.every((seat) => seat.look === STILL)).toBe(true)
  })

  it('goes on while the camera moves', () => {
    const slide = slideWith({ enter: inASecond('fade'), moves: [moveTo(0, 3000)] })
    const { look, seats } = poseOf(slide, 500)
    expect(look.opacity).toBeCloseTo(0.5)
    expect(seats[0].camera.zoom).toBeGreaterThan(DEFAULT_MOCKUP_STATE.zoom)
  })

  it('squeezes both into a slide that is too short', () => {
    const long = { ...inASecond('fade'), duration: 2000 }
    const slide = slideWith({ duration: 2000, enter: long, exit: long })
    expect(poseOf(slide, 500).look.opacity).toBeCloseTo(0.5)
    expect(poseOf(slide, 1000).look.opacity).toBeCloseTo(1)
    expect(poseOf(slide, 1500).look.opacity).toBeCloseTo(0.5)
  })
})

describe('text', () => {
  const clip = createTextClip(span(1000, 5000))

  it('is there while its clip lasts', () => {
    const hidden = { ...createTextClip(span(6000, 7000)), hidden: true }
    expect(clipAt([clip, hidden], 999)).toBeNull()
    expect(clipAt([clip, hidden], 1000)).toBe(clip)
    expect(clipAt([clip, hidden], 5000)).toBeNull()
    expect(clipAt([clip, hidden], 6500)).toBeNull()
  })

  it('is still unless something is done to it', () => {
    expect(textPose(clip, 2000)).toBeNull()
    const fading = { ...clip, enter: createTextMotion('fade'), exit: createTextMotion('fade') }
    expect(textPose(fading, 1500)).not.toBeNull()
    expect(textPose(fading, 3000)).toBeNull()
    expect(textPose(fading, 4500)).not.toBeNull()
  })

  it('is whole once it has come', () => {
    expect(wholeAt(clip)).toBe(1000)
    const coming = { ...clip, enter: createTextMotion('fade') }
    expect(textPose(coming, wholeAt(coming))).toBeNull()
    // Without time for all of it, it goes as soon as it has come.
    const hurried = { ...coming, end: 2000, exit: { ...createTextMotion('fade'), duration: 3000 } }
    expect(wholeAt(hurried)).toBe(1500)
  })

  it('takes the time asked for, whatever the pieces', () => {
    const typed = { ...clip, enter: createTextMotion('fade-up') }
    const byLetter = { ...typed, enter: { ...typed.enter, unit: 'letter' as const } }
    const { look, units } = textPose(byLetter, 1500)!
    expect(units).toEqual(['letter'])
    const seen = Array.from({ length: 20 }, (_, i) => look('letter', i, 20).opacity)
    expect(seen[0]).toBeGreaterThan(seen[10])
    expect(seen[10]).toBeGreaterThan(seen[19])
    expect(textPose(byLetter, 1990)!.look('letter', 19, 20).opacity).toBeGreaterThan(0.99)
    expect(textPose(byLetter, 1990)!.look('letter', 0, 20)).toBe(PLAIN)
    // The rest of the levels are left alone.
    expect(look('word', 0, 4)).toBe(PLAIN)
  })

  it('leaves as it came, played backwards', () => {
    const [enter, exit] = [createTextMotion('fade'), createTextMotion('fade', { leaving: true })].map((motion) => ({ ...motion, unit: 'letter' as const }))
    const both = { ...clip, enter, exit }
    const opacity = (time: number, index: number) => textPose(both, time)!.look('letter', index, 10).opacity
    expect(opacity(4500, 9)).toBeLessThan(opacity(4500, 0))
    expect(opacity(4999.99, 0)).toBeCloseTo(0, 2)
    for (const since of [100, 400, 700]) for (const index of [0, 5, 9]) expect(opacity(5000 - since, index)).toBeCloseTo(opacity(1000 + since, index))
  })

  it('types letter by letter until the end, and deletes them the same way', () => {
    const typed = { ...clip, enter: createTextMotion('typewriter'), exit: createTextMotion('typewriter', { leaving: true }) }
    const seen = (time: number) => Array.from({ length: 11 }, (_, i) => textPose(typed, time)!.look('letter', i, 11).opacity).join('')
    expect(seen(1001)).toBe('10000000000')
    expect(seen(1501)).toBe('11111100000')
    expect(seen(1999)).toBe('11111111110')
    expect(seen(4501)).toBe('11111000000')
    expect(seen(4999)).toBe('10000000000')
  })

  it('goes round without a jump at either end', () => {
    const wavy = { ...clip, enter: createTextMotion('fade'), emphasis: { id: 'wave' as const, unit: 'letter' as const, amount: 25, period: 1200 } }
    const y = (at: number) => textPose(wavy, at)!.look('letter', 5, 20).y
    expect(y(1000)).toBeCloseTo(0)
    expect(y(4999)).toBeCloseTo(0, 1)
    const heights = Array.from({ length: 390 }, (_, i) => y(1000 + i * 10))
    expect(Math.min(...heights)).toBeLessThan(-0.2)
    expect(Math.max(...heights.slice(1).map((h, i) => Math.abs(h - heights[i])))).toBeLessThan(0.03)
  })

  it('makes the mockup give way without a jump, even when the texts come close together', () => {
    const texts = [createTextClip(span(0, 3000)), { ...createTextClip(span(3200, 6000)), block: { ...DEFAULT_MOCKUP_STATE, texts: [createText('Dos')] } }]
    const slide = slideWith({ texts, held: texts[0].id }, { texts: [createText('Uno')] })
    expect(poseOf(slide, 2999).glide).toEqual([])
    const [gone] = poseOf(slide, 3000).glide
    expect(gone.clip).toBe(texts[0])
    expect(gone.weight).toBeCloseTo(1)
    // Seen where it ends up, it has already done so.
    expect(poseAt([slide], 0, 3000, { placed: true }).glide).toEqual([])
    // Whatever is not left of the way belongs to the text in sight.
    const weightOf = (at: number, clip: unknown) => {
      const { glide, clip: now } = poseOf(slide, at)
      const rest = glide.reduce((sum, g) => sum + g.weight, 0)
      return (glide.find((g) => g.clip === clip)?.weight ?? 0) + (now === clip ? 1 - rest : 0)
    }
    for (const clip of [null, ...texts]) expect(longestStep(slide, (at) => weightOf(at, clip))).toBeLessThan(0.05)
    expect(poseOf(slide, 5000).glide).toEqual([])
  })
})

describe('from one slide to the next', () => {
  const film = (id: 'left' | 'right' | 'zoom' | 'flash' | 'blink') => [slideWith({ duration: 4000, transition: { id, duration: 1000 } }), slideWith({ duration: 4000 })]

  it('pulls the one that goes and brings the other one from the opposite side', () => {
    const slides = film('left')
    expect(poseAt(slides, 0, 3500).content.x).toBeCloseTo(0)
    expect(poseAt(slides, 0, 4000).content.x).toBeCloseTo(-17.2)
    expect(poseAt(slides, 1, 0).content.x).toBeCloseTo(15)
    expect(poseAt(slides, 1, 500).content.x).toBeCloseTo(0)
    expect(poseAt(film('right'), 0, 4000).content.x).toBeCloseTo(17.2)
    // The background goes less far, and never shows its edges.
    const { x, scale } = poseAt(slides, 0, 4000).backdrop
    expect(Math.abs(x)).toBeLessThan(5)
    expect((scale - 1) * 50).toBeGreaterThan(Math.abs(x))
  })

  it('goes through white or black', () => {
    expect(poseAt(film('flash'), 0, 4000).veil).toEqual({ color: '#ffffff', opacity: 1 })
    expect(poseAt(film('blink'), 1, 250).veil).toEqual({ color: '#000000', opacity: 0.5 })
    expect(poseAt(film('blink'), 1, 500).veil).toBeNull()
  })

  it('does not take the last slide anywhere', () => {
    const [first] = film('zoom')
    expect(poseAt([first], 0, 4000).content).toEqual({ scale: 1, x: 0 })
  })
})
