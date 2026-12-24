import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  TIMES,
  addTextClip,
  blockOf,
  changeClip,
  createDoc,
  createMove,
  createMockupMotion,
  createSlide,
  createText,
  createTextClip,
  createTextMotion,
  duplicateClip,
  duplicateSlide,
  gapsBetween,
  holdTextClip,
  lasting,
  patchTextClip,
  removeTextClip,
  resizeSpan,
  reviveDoc,
  roomAt,
  slideSpan,
  snapTime,
  textClips,
  withTextClips,
  DEFAULT_MOCKUP_STATE,
  type Slide,
  type StudioDoc,
} from '../mockup'

const span = (start: number, end: number) => ({ start, end })
const written = (...contents: string[]): Slide => createSlide({ ...DEFAULT_MOCKUP_STATE, texts: contents.map((c) => createText(c)) })
const wordsIn = (slide: Slide) => textClips(slide).map((clip) => (clip.block ?? slide.state).texts.map((t) => t.content).join())

describe('room on a track', () => {
  it('finds what is left between the blocks, whatever their order', () => {
    expect(gapsBetween([span(6000, 7000), span(1000, 2000)], 10_000)).toEqual([span(0, 1000), span(2000, 6000), span(7000, 10_000)])
    expect(gapsBetween([], 500)).toEqual([span(0, 500)])
    expect(gapsBetween([span(0, 500)], 500)).toEqual([])
  })

  it('makes a block where it is asked for', () => {
    expect(roomAt([], 3004, 1000, 10_000)).toEqual(span(3000, 4000))
    // Against the end of its room rather than out of it.
    expect(roomAt([span(4000, 5000)], 3500, 1000, 10_000)).toEqual(span(3000, 4000))
    // Shorter when there is no more.
    expect(roomAt([span(0, 2000), span(2600, 5000)], 2300, 1000, 10_000)).toEqual(span(2000, 2600))
    expect(roomAt([span(0, 2000), span(2100, 5000)], 2050, 1000, 10_000)).toBeNull()
    expect(roomAt([span(0, 2000)], 1000, 1000, 10_000)).toBeNull()
  })

  it('drags a block past the others, to the nearest place it fits in', () => {
    const others = [span(2000, 4000)]
    expect(slideSpan(span(0, 1000), others, 500, 10_000)).toEqual(span(500, 1500))
    expect(slideSpan(span(0, 1000), others, 2200, 10_000)).toEqual(span(1000, 2000))
    expect(slideSpan(span(0, 1000), others, 3600, 10_000)).toEqual(span(4000, 5000))
    expect(slideSpan(span(0, 1000), others, 99_000, 10_000)).toEqual(span(9000, 10_000))
    expect(slideSpan(span(0, 1000), others, -99_000, 10_000)).toEqual(span(0, 1000))
  })

  it('stretches a block as far as its neighbours, and leaves something of it', () => {
    const others = [span(0, 1000), span(6000, 7000)]
    expect(resizeSpan(span(2000, 4000), others, 'start', 200, 10_000)).toEqual(span(1000, 4000))
    expect(resizeSpan(span(2000, 4000), others, 'end', 9000, 10_000)).toEqual(span(2000, 6000))
    expect(resizeSpan(span(2000, 4000), others, 'end', 0, 10_000)).toEqual(span(2000, 2000 + TIMES.clip.min))
    expect(resizeSpan(span(2000, 4000), others, 'start', 9000, 10_000)).toEqual(span(4000 - TIMES.clip.min, 4000))
  })

  it('sticks to a mark that is close', () => {
    expect(snapTime(1040, [0, 1000, 2000], 50)).toBe(1000)
    expect(snapTime(1060, [0, 1000, 2000], 50)).toBe(1060)
    expect(snapTime(1060, [], 50)).toBe(1060)
  })

  it('copies a block to the first room after it', () => {
    const move = (start: number, end: number) => createMove(DEFAULT_MOCKUP_STATE, span(start, end))
    const list = [move(0, 1000), move(1000, 2000), move(2500, 4000)]
    expect(duplicateClip(list, list[0].id, 10_000)).toMatchObject(span(4000, 5000))
    expect(duplicateClip(list, list[2].id, 5000)).toBeNull()
    expect(duplicateClip(list, 'none', 5000)).toBeNull()
    expect(duplicateClip(list, list[0].id, 10_000)!.id).not.toBe(list[0].id)
  })

  it('keeps the same list when nothing changes, and in order when it does', () => {
    const [a, b] = [createTextClip(span(0, 1000)), createTextClip(span(2000, 3000))]
    const list = [a, b]
    expect(changeClip(list, a.id, (clip) => clip)).toBe(list)
    expect(changeClip(list, a.id, (clip) => ({ ...clip, start: 5000, end: 6000 })).map((c) => c.id)).toEqual([b.id, a.id])
  })
})

describe('length of a slide', () => {
  const move = (start: number, end: number) => createMove(DEFAULT_MOCKUP_STATE, span(start, end))

  it('stretches what reached its end', () => {
    const animation = { ...DEFAULT_ANIMATION, moves: [move(0, 2000), move(8000, 10_000)] }
    expect(lasting(animation, 12_000).moves).toMatchObject([span(0, 2000), span(8000, 12_000)])
  })

  it('cuts what no longer fits, and takes away what is left out', () => {
    const animation = { ...DEFAULT_ANIMATION, moves: [move(0, 2000), move(3000, 5000), move(8000, 9000)] }
    const { moves, duration } = lasting(animation, 4000)
    expect(duration).toBe(4000)
    expect(moves).toMatchObject([span(0, 2000), span(3000, 4000)])
  })

  it('never loses the words in hand', () => {
    const held = createTextClip(span(8000, 9000))
    const { texts } = lasting({ ...DEFAULT_ANIMATION, texts: [held], held: held.id }, 4000)
    expect(texts).toMatchObject([{ id: held.id, end: 4000 }])
  })

  it('has a shortest and a longest', () => {
    expect(lasting(DEFAULT_ANIMATION, 1).duration).toBe(TIMES.slide.min)
    expect(lasting(DEFAULT_ANIMATION, 1e9).duration).toBe(TIMES.slide.max)
    expect(lasting(DEFAULT_ANIMATION, DEFAULT_ANIMATION.duration)).toBe(DEFAULT_ANIMATION)
  })
})

describe('clips of text', () => {
  it('gives the words of a slide a clip as long as it', () => {
    expect(textClips(createSlide())).toEqual([])
    const slide = written('Hola')
    expect(textClips(slide)).toMatchObject([{ ...span(0, 10_000), block: null }])
    // The same one each time, or nothing could be memoised.
    expect(textClips(slide)[0]).toBe(textClips(slide)[0])
    const ready = withTextClips(slide)
    expect(ready.animation.held).toBe(ready.animation.texts[0].id)
    expect(withTextClips(ready)).toBe(ready)
  })

  it('swaps the words when another clip is taken in hand, and loses none', () => {
    const first = written('Uno')
    const block = { ...blockOf(first.state), texts: [createText('Dos')], textPosition: 'left' as const }
    const both = addTextClip({ ...first, animation: lasting(first.animation, 20_000) }, { ...createTextClip(span(12_000, 14_000)), block })
    expect(both.state.texts[0].content).toBe('Dos')
    expect(both.state.textPosition).toBe('left')
    expect(wordsIn(both)).toEqual(['Uno', 'Dos'])
    const back = holdTextClip(both, both.animation.texts[0].id)
    expect(back.state.texts[0].content).toBe('Uno')
    expect(back.state.textPosition).toBe('top')
    expect(wordsIn(back)).toEqual(['Uno', 'Dos'])
    // Everything that is not text stays with the slide.
    expect(back.state.backgroundId).toBe(first.state.backgroundId)
    expect(holdTextClip(back, back.animation.held!)).toBe(back)
  })

  it('takes the next one in hand when the one in hand goes', () => {
    const first = written('Uno')
    const both = addTextClip(first, { ...createTextClip(span(5000, 6000)), block: { ...blockOf(first.state), texts: [createText('Dos')] } })
    const left = removeTextClip(both, both.animation.held!)
    expect(wordsIn(left)).toEqual(['Uno'])
    expect(left.state.texts[0].content).toBe('Uno')
    const none = removeTextClip(left, left.animation.held!)
    expect(none.state.texts).toEqual([])
    expect(textClips(none)).toEqual([])
    expect(none.animation.held).toBeNull()
    expect(removeTextClip(none, 'none')).toBe(none)
  })

  it('has no clip in hand once its words are gone', () => {
    const slide = withTextClips(written('Uno'))
    expect(textClips({ ...slide, state: { ...slide.state, texts: [] } })).toEqual([])
  })

  it('leaves the way it came while they go together', () => {
    const clip = createTextClip(span(0, 1000))
    const [fade, pop] = [createTextMotion('fade'), createTextMotion('pop')]
    expect(patchTextClip(clip, { enter: fade })).toMatchObject({ enter: fade, exit: fade })
    expect(patchTextClip({ ...clip, mirror: false }, { enter: fade })).toMatchObject({ enter: fade, exit: null })
    expect(patchTextClip({ ...clip, mirror: false, enter: fade, exit: pop }, { mirror: true })).toMatchObject({ exit: fade })
    expect(patchTextClip(clip, { exit: pop })).toMatchObject({ enter: pop, exit: pop })
  })
})

describe('motions', () => {
  it('keeps the times when another one is chosen, and takes its curve', () => {
    const fade = { ...createMockupMotion('fade'), duration: 2000, by: 'device' as const }
    expect(createMockupMotion('pop', fade)).toMatchObject({ id: 'pop', duration: 2000, by: 'device', curve: 'bounce' })
    expect(createTextMotion('pop', { ...createTextMotion('fade'), duration: 400 })).toMatchObject({ id: 'pop', duration: 400, unit: 'letter' })
  })
})

describe('animated documents', () => {
  it('gives the copy of a slide blocks of its own', () => {
    const slide = withTextClips(written('Hola'))
    const moves = [createMove(slide.state, span(0, 1000))]
    const doc = duplicateSlide(createDoc({ ...slide, animation: { ...slide.animation, moves } }), slide.id)
    const [a, b] = doc.slides.map((s) => s.animation)
    expect(b.moves[0].id).not.toBe(a.moves[0].id)
    expect(b.texts[0].id).not.toBe(a.texts[0].id)
    expect(b.held).toBe(b.texts[0].id)
  })

  it('opens the ones saved before there was any animation', () => {
    const { animated, slides, ...doc } = createDoc()
    const old = { ...doc, slides: slides.map(({ animation, ...slide }) => (expect(animation).toBeDefined(), slide)) } as unknown as StudioDoc
    expect(animated).toBe(false)
    const revived = reviveDoc(old)
    expect(revived.animated).toBe(false)
    expect(revived.slides[0].animation).toEqual(DEFAULT_ANIMATION)
  })
})
