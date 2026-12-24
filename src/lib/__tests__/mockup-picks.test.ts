import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  DEFAULT_MOCKUP_STATE,
  arePickedHidden,
  copyPicked,
  createDoc,
  createMockupMotion,
  createMove,
  createSlide,
  createSoundClip,
  createText,
  createTextClip,
  dragPicked,
  duplicatePicked,
  filmMarks,
  filmSpan,
  hidePicked,
  insertSlide,
  isThere,
  marksOf,
  onTrack,
  packClips,
  pastePicked,
  patchSlide,
  pickedKey,
  removePicked,
  resizeDoc,
  resizePicked,
  resizeSlide,
  setAnimated,
  spanOf as placeOf,
  togglePicked,
  unpackClips,
  type Picked,
  type Slide,
  type Sound,
  type StudioDoc,
} from '../mockup'

const span = (start: number, end: number) => ({ start, end })
const spanOf = ({ start, end }: { start: number; end: number }) => [start, end]
const worded = (content: string) => ({ ...DEFAULT_MOCKUP_STATE, texts: [createText(content)] })

/** Two slides of 10 s: moves at 1-2 and 4-6 s with an exit of 1 s, and one with words and nothing else. */
function film() {
  const first: Slide = {
    ...createSlide(),
    animation: { ...DEFAULT_ANIMATION, exit: { ...createMockupMotion('fade'), duration: 1000 }, moves: [createMove(DEFAULT_MOCKUP_STATE, span(1000, 2000)), createMove(DEFAULT_MOCKUP_STATE, span(4000, 6000))] },
  }
  const second = createSlide(worded('Hola'))
  const doc = { ...insertSlide(createDoc(first), second), animated: true }
  const [one, two]: Picked[] = first.animation.moves.map(({ id }) => ({ slideId: first.id, kind: 'move', id }))
  const words: Picked = { slideId: second.id, kind: 'text', id: 'clip-first' }
  return { doc, first, second, one, two, words }
}
const movesOf = (doc: StudioDoc, slide = 0) => doc.slides[slide].animation.moves.map(spanOf)
const textsOf = (doc: StudioDoc, slide = 1) => doc.slides[slide].animation.texts.map(spanOf)

describe('what is picked', () => {
  it('goes in and out of the choice', () => {
    const { one, two } = film()
    expect(togglePicked([one], two)).toEqual([one, two])
    expect(togglePicked([one, two], { ...one })).toEqual([two])
    expect(pickedKey(one)).not.toBe(pickedKey(two))
  })

  it('is there until it is removed', () => {
    const { doc, first, one, two, words } = film()
    const exit: Picked = { slideId: first.id, kind: 'exit' }
    for (const picked of [one, two, words, exit]) expect(isThere(doc, picked)).toBe(true)
    expect(isThere(doc, { slideId: first.id, kind: 'enter' })).toBe(false)
    expect(isThere(doc, { ...one, slideId: 'none' })).toBe(false)

    const less = removePicked(doc, [one, words, exit])
    expect([one, two, words, exit].map((picked) => isThere(less, picked))).toEqual([false, true, false, false])
    expect(less.slides[1].state.texts).toEqual([])
    expect(removePicked(less, [one, exit])).toBe(less)
  })

  it('has a place on its track', () => {
    const { first, second, one, two, words } = film()
    const exit: Picked = { slideId: first.id, kind: 'exit' }
    expect(onTrack(first, 'move')).toEqual([one, two, exit])
    expect(onTrack(first, 'text')).toEqual([])
    expect(onTrack(second, 'text')).toEqual([words])
    expect(placeOf(first, two)).toMatchObject(span(4000, 6000))
    expect(placeOf(first, exit)).toEqual(span(9000, 10000))
    expect(placeOf(first, { slideId: first.id, kind: 'transition' })).toBeNull()
    // Half of a transition belongs to the slide that comes.
    const cut = { ...first, animation: { ...first.animation, transition: { id: 'blink' as const, duration: 1000 } } }
    expect(placeOf(cut, { slideId: first.id, kind: 'transition' })).toEqual(span(9500, 10000))
  })

  it('hides and comes back', () => {
    const { doc, one, words } = film()
    const hidden = hidePicked(doc, [one, words], true)
    expect(arePickedHidden(doc, [one, words])).toBe(false)
    expect(arePickedHidden(hidden, [one, words])).toBe(true)
    expect(arePickedHidden(hidePicked(hidden, [one], false), [one, words])).toBe(false)
  })
})

describe('dragging', () => {
  it('takes one block to wherever it fits', () => {
    const { doc, one, two } = film()
    expect(movesOf(dragPicked(doc, [one], 500))).toEqual([[1500, 2500], [4000, 6000]])
    // Over the next one, and even while the mockup goes.
    expect(movesOf(dragPicked(doc, [one], 5100))).toEqual([[4000, 6000], [6100, 7100]])
    expect(movesOf(dragPicked(doc, [two], 9000))).toEqual([[1000, 2000], [8000, 10_000]])
    expect(movesOf(dragPicked(doc, [one], -9000))).toEqual([[0, 1000], [4000, 6000]])
  })

  it('takes several together until one of them cannot go on', () => {
    const { doc, one, two, words } = film()
    expect(movesOf(dragPicked(doc, [one, two], 9000))).toEqual([[5000, 6000], [8000, 10_000]])
    expect(movesOf(dragPicked(doc, [one, two], -9000))).toEqual([[0, 1000], [3000, 5000]])
    // A text as long as its slide has nowhere to go, and neither have the rest.
    expect(movesOf(dragPicked(doc, [one, words], 700))).toEqual(movesOf(doc))
  })
})

describe('resizing', () => {
  it('takes an end as far as its neighbours', () => {
    const { doc, one, two, words } = film()
    expect(movesOf(resizePicked(doc, one, 'end', 3000))).toEqual([[1000, 3000], [4000, 6000]])
    expect(movesOf(resizePicked(doc, one, 'end', 9000))).toEqual([[1000, 4000], [4000, 6000]])
    expect(movesOf(resizePicked(doc, two, 'start', 0))).toEqual([[1000, 2000], [2000, 6000]])
    expect(textsOf(resizePicked(doc, words, 'end', 5000))).toEqual([[0, 5000]])
  })

  it('makes an entrance and an exit longer, up to half of the slide', () => {
    const { doc, first } = film()
    const exit: Picked = { slideId: first.id, kind: 'exit' }
    const lengthOf = (d: StudioDoc) => d.slides[0].animation.exit?.duration
    expect(lengthOf(resizePicked(doc, exit, 'start', 8500))).toBe(1500)
    expect(lengthOf(resizePicked(doc, exit, 'start', 3000))).toBe(5000)
    expect(lengthOf(resizePicked(resizeSlide(doc, first.id, 6000), exit, 'start', 1000))).toBe(3000)
    expect(lengthOf(resizePicked(doc, exit, 'start', 9990))).toBe(100)
    // There is none to change.
    expect(resizePicked(doc, { slideId: first.id, kind: 'enter' }, 'end', 500)).toBe(doc)
  })

  it('makes a slide longer or shorter', () => {
    const { doc, first } = film()
    expect(resizeSlide(doc, first.id, 12_345).slides[0].animation.duration).toBe(12_350)
    expect(resizeSlide(doc, first.id, 10_001)).toBe(doc)
  })

  it('knows where things begin and end', () => {
    const { first, one } = film()
    expect(new Set(marksOf(first, [one]))).toEqual(new Set([0, 4000, 6000, 9000, 10_000]))
  })
})

describe('copying', () => {
  it('puts a copy after each block', () => {
    const { doc, first, one, two } = film()
    const added = duplicatePicked(doc, [one, two])!
    expect(movesOf(added.doc)).toEqual([[1000, 2000], [2000, 3000], [4000, 6000], [6000, 8000]])
    expect(added.picks.map((picked) => isThere(added.doc, picked))).toEqual([true, true])
    expect(duplicatePicked(doc, [{ slideId: first.id, kind: 'exit' }])).toBeNull()
  })

  it('says so when there is no room', () => {
    const { doc, words } = film()
    expect(duplicatePicked(doc, [words])).toBeNull()
  })

  it('carries the words of a text to another slide', () => {
    const { doc, first, second, one } = film()
    const texts = [createTextClip(span(0, 3000)), createTextClip(span(5000, 6000), worded('Adiós'))]
    const animation = { ...DEFAULT_ANIMATION, texts, held: texts[0].id }
    const written = { ...doc, slides: [first, { ...second, animation }] }
    const both: Picked[] = texts.map(({ id }) => ({ slideId: second.id, kind: 'text', id }))
    const copied = copyPicked(written, both)
    expect(copied.map(({ after }) => after)).toEqual([0, 5000])

    const { doc: pasted, picks } = pastePicked(written, copied, { slideId: first.id, at: 1000 })!
    expect(textsOf(pasted, 0)).toEqual([[1000, 4000], [6000, 7000]])
    expect(picks.every(({ slideId }) => slideId === first.id)).toBe(true)
    // The last one is in hand, and the other keeps its own words.
    expect(pasted.slides[0].state.texts[0].content).toBe('Adiós')
    expect(pasted.slides[0].animation.texts[0].block?.texts[0].content).toBe('Hola')

    // Where there is no room, the nearest place will do.
    expect(movesOf(pastePicked(written, copyPicked(written, [one]), { slideId: first.id, at: 1200 })!.doc)).toEqual([[1000, 2000], [2000, 3000], [4000, 6000]])
  })
})

describe('the clipboard', () => {
  it('takes blocks from one window to another', () => {
    const { doc, one, words } = film()
    const copied = copyPicked(doc, [one, words])
    expect(unpackClips(packClips(copied))).toEqual(copied)
  })

  it('leaves any other text alone', () => {
    for (const text of ['Hola', '', 'mockup-clips:', 'mockup-clips:[]', 'mockup-clips:{}', 'mockup-clips:[null]', 'mockup-clips:[{"kind":"move","after":0,"block":{"start":2,"end":1}}]', 'mockup-clips:[{"kind":"text","after":0,"block":{"start":0,"end":1}}]']) expect(unpackClips(text)).toBeNull()
  })
})

describe('what is heard', () => {
  const sound: Sound = { id: 'pop', own: false, label: 'Pop', duration: 2_000 }
  /** The same film with music from 3 s on, and an effect at 5 s. */
  function heard() {
    const base = film()
    const [music, pop] = [createSoundClip('music', { ...sound, id: 'song', duration: 30_000 }, { start: 3_000 }), createSoundClip('effect', sound, { start: 5_000 })]
    const picks: Picked[] = [music, pop].map(({ kind, id }) => ({ kind, id }))
    return { ...base, doc: { ...base.doc, sounds: [music, pop] }, music: picks[0], pop: picks[1] }
  }
  const startsOf = ({ sounds }: StudioDoc) => sounds.map(({ start }) => start)

  it('has its place in the film', () => {
    const { doc, music, pop, one } = heard()
    expect([music, pop].map((picked) => filmSpan(doc, picked))).toEqual([span(3_000, 20_000), span(5_000, 7_000)])
    expect(filmMarks(doc, [music])).toEqual(expect.arrayContaining([5_000, 7_000, 10_000, 20_000]))
    expect(filmMarks(doc, [music])).not.toContain(3_000)
    expect(isThere(removePicked(doc, [pop]), pop)).toBe(false)
    expect(arePickedHidden(hidePicked(doc, [pop, one], true), [pop, one])).toBe(true)
  })

  it('moves with blocks of the slides, as far as all of them can go', () => {
    const { doc, pop, one } = heard()
    const both = dragPicked(doc, [one, pop], 5_000)
    // The move runs into the one that starts at 4 s.
    expect(movesOf(both)[0]).toEqual([3_000, 4_000])
    expect(startsOf(both)).toEqual([3_000, 7_000])
    expect(startsOf(dragPicked(doc, [pop], 50_000))).toEqual([3_000, 18_000])
  })

  it('gives and takes from its ends', () => {
    const { doc, music, pop } = heard()
    expect(filmSpan(resizePicked(doc, pop, 'end', 6_000), pop)).toEqual(span(5_000, 6_000))
    expect(filmSpan(resizePicked(doc, music, 'start', 1_000), music)).toEqual(span(1_000, 20_000))
  })

  it('is copied after itself, and from one film to another', () => {
    const { doc, music, pop } = heard()
    const twice = duplicatePicked(doc, [pop])!
    expect(startsOf(twice.doc)).toEqual([3_000, 5_000, 7_000])
    expect(duplicatePicked(doc, [music])).toBeNull()

    const copied = unpackClips(packClips(copyPicked(doc, [music, pop])))!
    const other = setAnimated(createDoc(createSlide()), true)
    const pasted = pastePicked(other, copied, { slideId: other.slides[0].id, at: 1_000 })!
    expect(startsOf(pasted.doc)).toEqual([1_000, 3_000])
    expect(pasted.picks.map((picked) => isThere(pasted.doc, picked))).toEqual([true, true])
  })
})

describe('film and pictures', () => {
  it('gives every slide of a film the same size', () => {
    const { doc, first } = film()
    const tall = { sizeId: 'custom', width: 1080, height: 1920 }
    const pictures = resizeDoc({ ...doc, animated: false, activeId: first.id }, tall)
    expect(pictures.slides.map(({ state }) => state.height)).toEqual([1920, DEFAULT_MOCKUP_STATE.height])

    const animated = setAnimated(pictures, true)
    expect(animated.slides.map(({ state }) => state.height)).toEqual([1920, 1920])
    expect(setAnimated(animated, true)).toBe(animated)
    expect(resizeDoc(animated, tall)).toBe(animated)
    // Nothing that moved is lost on the way back.
    expect(setAnimated(animated, false).slides).toEqual(animated.slides)
  })

  it('leaves a slide alone when it already has the size', () => {
    const slide = createSlide()
    expect(patchSlide(slide, { width: slide.state.width })).toBe(slide)
  })
})
