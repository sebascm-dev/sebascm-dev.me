import { describe, it, expect } from 'vitest'
import {
  CURVES,
  DEFAULT_ANIMATION,
  DEFAULT_MOCKUP_STATE,
  DEFAULT_TRANSITION,
  createMockupMotion,
  createMove,
  createSlide,
  createText,
  createTextClip,
  createTextEmphasis,
  createTextMotion,
  demoAt,
  ease,
  emphasisDemo,
  glimpseOf,
  halfway,
  passingDemo,
  poseAt,
  textDemo,
  textPose,
  transitionDemo,
  type Slide,
  type SlideAnimation,
  type SlidePicked,
} from '../mockup'

const slideWith = (animation: Partial<SlideAnimation>, ...words: string[]): Slide => ({ ...createSlide({ ...DEFAULT_MOCKUP_STATE, texts: words.map((w) => createText(w)) }), animation: { ...DEFAULT_ANIMATION, ...animation } })
const inASecond = { ...createMockupMotion('fade'), duration: 1000 }
const about = ({ id }: Slide, kind: 'enter' | 'exit' | 'transition'): SlidePicked => ({ slideId: id, kind })

describe('halfway of a curve', () => {
  it('is where half of the way is done', () => {
    for (const { id } of CURVES) expect(ease(id, halfway(id))).toBeCloseTo(0.5, 3)
    expect(halfway('linear')).toBeCloseTo(0.5, 3)
  })
})

describe('what the canvas plays once', () => {
  it('goes from the start of an entrance to its end', () => {
    const slide = slideWith({ enter: inASecond })
    expect(glimpseOf(slide, about(slide, 'enter'))).toEqual({ slideId: slide.id, from: 0, to: 1000, rest: 1000 })
  })

  it('leaves the film before an exit, for the mockup to be there', () => {
    const slide = slideWith({ exit: inASecond })
    expect(glimpseOf(slide, about(slide, 'exit'))).toEqual({ slideId: slide.id, from: 8700, to: 10_000, rest: 8999 })
  })

  it('goes into the next slide with a transition, and comes back', () => {
    const slide = slideWith({ transition: DEFAULT_TRANSITION })
    expect(glimpseOf(slide, about(slide, 'transition'))).toEqual({ slideId: slide.id, from: 9200, to: 10_800, rest: 9500 })
  })

  it('shows the way of the camera until it gets there', () => {
    const move = createMove(DEFAULT_MOCKUP_STATE, { start: 2000, end: 5000 })
    const slide = slideWith({ moves: [move] })
    expect(glimpseOf(slide, { slideId: slide.id, kind: 'move', id: move.id })).toMatchObject({ from: 1700, to: 3000, rest: 3000 })
    expect(glimpseOf(slide, { slideId: slide.id, kind: 'move', id: 'gone' })).toBeNull()
  })

  it('goes back to where the camera sets off from, when that is what is being set', () => {
    const move = createMove(DEFAULT_MOCKUP_STATE, { start: 0, end: 3000 })
    const slide = slideWith({ moves: [move] })
    expect(glimpseOf(slide, { slideId: slide.id, kind: 'move', id: move.id }, 'start')).toMatchObject({ from: 0, to: 1000, rest: 0 })
    expect(glimpseOf(slide, { slideId: slide.id, kind: 'move', id: move.id }, 'end')).toMatchObject({ from: 0, to: 1000, rest: 1000 })
  })

  it('has no length when there is nothing to see', () => {
    const slide = slideWith({})
    for (const kind of ['enter', 'exit', 'transition'] as const) {
      const { from, to, rest } = glimpseOf(slide, about(slide, kind))!
      expect(to).toBeLessThanOrEqual(from)
      expect(rest).toBe(kind === 'enter' ? 0 : 9999)
    }
  })

  it('looks at each part of a text', () => {
    const clip = { ...createTextClip({ start: 1000, end: 6000 }), enter: createTextMotion('fade'), exit: createTextMotion('fade') }
    const slide = slideWith({ texts: [clip], held: clip.id }, 'Hola')
    const picked: SlidePicked = { slideId: slide.id, kind: 'text', id: clip.id }
    expect(glimpseOf(slide, picked)).toMatchObject({ from: 1000, to: 2000, rest: 2000 })
    expect(glimpseOf(slide, picked, 'exit')).toMatchObject({ from: 4699, to: 6000, rest: 4999 })
    // Without any emphasis, where it is all in sight.
    expect(glimpseOf(slide, picked, 'middle')).toMatchObject({ from: 2000, to: 2000, rest: 2000 })
    const wavy = slideWith({ texts: [{ ...clip, emphasis: createTextEmphasis('wave') }], held: clip.id }, 'Hola')
    const { from, to } = glimpseOf(wavy, { ...picked, slideId: wavy.id }, 'middle')!
    expect(to - from).toBeGreaterThan(1200)
    expect(to).toBeLessThan(5000)
  })
})

describe('what a card shows', () => {
  it('is the mockup halfway in, and halfway out', () => {
    const slide = slideWith({ moves: [createMove(DEFAULT_MOCKUP_STATE, { start: 0, end: 9000 })] })
    for (const passing of ['enter', 'exit'] as const) {
      const demo = passingDemo(slide, passing, inASecond)
      expect(demo.slides[0].animation.moves).toEqual([])
      expect(poseAt(demo.slides, 0, demo.still).look.opacity).toBeCloseTo(0.5)
      expect(poseAt(demo.slides, 0, passing === 'enter' ? demo.length - 1 : 0).look.opacity).toBe(1)
    }
  })

  it('goes from one slide to the next', () => {
    const [a, b] = [slideWith({}), slideWith({})]
    const demo = transitionDemo(a, b, DEFAULT_TRANSITION)
    expect(demoAt(demo, 0)).toEqual({ index: 0, at: 0 })
    expect(demoAt(demo, 1300)).toEqual({ index: 1, at: 100 })
    expect(demoAt(demo, demo.still).index).toBe(1)
  })

  it('is the text while something is going on', () => {
    const enter = textDemo('enter', createTextMotion('fade'))
    expect(enter.clip.exit).toBeNull()
    expect(textPose(enter.clip, enter.still)).not.toBeNull()
    expect(textPose(enter.clip, enter.length - 1)).toBeNull()
    const pulse = emphasisDemo(createTextEmphasis('pulse'))
    expect(textPose(pulse.clip, pulse.still)!.look('block', 0, 1).scale).toBeCloseTo(1.06)
    const grow = emphasisDemo(createTextEmphasis('grow'))
    expect(textPose(grow.clip, grow.still)!.look('block', 0, 1).scale).toBeCloseTo(1.2)
  })
})
