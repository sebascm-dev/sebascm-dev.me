import { describe, it, expect } from 'vitest'
import {
  DEFAULT_MOCKUP_STATE,
  EMPTY_MEDIA,
  MAX_SLIDES,
  MAX_SLOTS,
  createDoc,
  createSlide,
  duplicateSlide,
  fillSlots,
  getActiveSlide,
  insertSlide,
  insertSlides,
  isSameShot,
  nextEmptySlot,
  othersWith,
  removeSlide,
  reorderSlides,
  replaceShot,
  reviveDoc,
  selectSlide,
  shotsOf,
  slideHasContent,
  slideOfKind,
  slidePalette,
  updateActiveSlide,
  type DeviceCount,
  type Slide,
  type SlotMedia,
  type StudioDoc,
} from '../mockup'

function docOf(count: number): StudioDoc {
  let doc = createDoc()
  for (let i = 1; i < count; i++) doc = insertSlide(doc, createSlide())
  return doc
}

describe('slides', () => {
  it('starts with one empty slide, selected', () => {
    const doc = createDoc()
    expect(doc.slides).toHaveLength(1)
    expect(getActiveSlide(doc)).toBe(doc.slides[0])
    expect(slideHasContent(doc.slides[0])).toBe(false)
  })

  it('inserts after the active slide and selects the new one', () => {
    const doc = docOf(3)
    const slide = createSlide()
    const next = insertSlide(selectSlide(doc, doc.slides[0].id), slide)
    expect(next.slides[1]).toBe(slide)
    expect(next.activeId).toBe(slide.id)
  })

  it('inserts several in their order, and selects the first', () => {
    const doc = docOf(2)
    const slides = [createSlide(), createSlide()]
    const next = insertSlides(selectSlide(doc, doc.slides[0].id), slides)
    expect(next.slides).toEqual([doc.slides[0], ...slides, doc.slides[1]])
    expect(next.activeId).toBe(slides[0].id)
  })

  it('stops adding at the limit', () => {
    const doc = docOf(MAX_SLIDES)
    expect(insertSlide(doc, createSlide())).toBe(doc)
    const slides = [createSlide(), createSlide(), createSlide()]
    expect(insertSlides(docOf(MAX_SLIDES - 2), slides).slides).toHaveLength(MAX_SLIDES)
    expect(insertSlides(doc, [])).toBe(doc)
  })

  it('duplicates next to the original, with its own id and the same look', () => {
    const doc = docOf(2)
    const [first] = doc.slides
    const next = duplicateSlide(doc, first.id)
    expect(next.slides).toHaveLength(3)
    expect(next.slides[1].id).not.toBe(first.id)
    expect(next.slides[1].state).toBe(first.state)
  })

  it('selects a neighbour when the active slide is removed', () => {
    const doc = docOf(3)
    const next = removeSlide(doc, doc.activeId)
    expect(next.slides).toHaveLength(2)
    expect(next.activeId).toBe(next.slides[1].id)
  })

  it('never leaves the document without slides', () => {
    const doc = createDoc()
    const next = removeSlide(doc, doc.activeId)
    expect(next.slides).toHaveLength(1)
    expect(next.activeId).toBe(next.slides[0].id)
    expect(next.activeId).not.toBe(doc.activeId)
  })

  it('reorders the slides, and ignores an order that does not match them', () => {
    const doc = docOf(3)
    const [a, b, c] = doc.slides.map((s) => s.id)
    expect(reorderSlides(doc, [c, a, b]).slides.map((s) => s.id)).toEqual([c, a, b])
    expect(reorderSlides(doc, [a, b, c])).toBe(doc)
    expect(reorderSlides(doc, [a, b])).toBe(doc)
    expect(reorderSlides(doc, [a, b, 'nope'])).toBe(doc)
  })

  it('updates only the active slide, and nothing when nothing changes', () => {
    const doc = docOf(2)
    const next = updateActiveSlide(doc, (s) => ({ ...s, backgroundImage: 'data:x' }))
    expect(next.slides[0]).toBe(doc.slides[0])
    expect(getActiveSlide(next).backgroundImage).toBe('data:x')
    expect(updateActiveSlide(doc, (s) => s)).toBe(doc)
  })
})

describe('screenshots', () => {
  const shot = (image: string): SlotMedia => ({ ...EMPTY_MEDIA, image, palette: [image] })
  const slideOf = (count: DeviceCount, ...images: string[]): Slide => {
    const slide = createSlide()
    return { ...slide, state: { ...slide.state, count }, media: slide.media.map((m, i) => (images[i] ? shot(images[i]) : m)) }
  }
  const imagesOf = (slide: Slide) => slide.media.map((m) => m.image ?? '-').join('')

  it('puts one on the chosen device, over the one it had', () => {
    const slide = slideOf(3, 'a', 'b')
    expect(imagesOf(fillSlots(slide, [shot('z')], 1))).toBe('az--')
  })

  it('spreads several over the chosen device and the empty ones, and leaves the rest alone', () => {
    const slide = slideOf(4, 'a', '', 'c')
    expect(imagesOf(fillSlots(slide, [shot('x'), shot('y')], 2))).toBe('ayx-')
    expect(imagesOf(fillSlots(slide, [shot('x'), shot('y'), shot('z')], 2))).toBe('ayxz')
  })

  it('never fills a device the arrangement does not show', () => {
    expect(imagesOf(fillSlots(slideOf(2), [shot('x'), shot('y'), shot('z')], 0))).toBe('xy--')
  })

  it('drops the colours fixed by hand only when their screenshot changes', () => {
    const slide = { ...slideOf(2, 'a', 'b'), customPalette: ['#fff'], paletteSlot: 0 }
    expect(fillSlots(slide, [shot('z')], 1).customPalette).toEqual(['#fff'])
    expect(fillSlots(slide, [shot('z')], 0).customPalette).toBeNull()
  })

  it('brings the device back when the slide had none', () => {
    const slide = createSlide()
    const bare = { ...slide, state: { ...slide.state, hasMockup: false } }
    expect(fillSlots(bare, [shot('x')], 0).state.hasMockup).toBe(true)
  })

  it('moves on to the next empty device, and stays when there is none', () => {
    expect(nextEmptySlot(slideOf(3, 'a'), 0)).toBe(1)
    expect(nextEmptySlot(slideOf(3, 'a', 'b', 'c'), 1)).toBe(1)
    expect(nextEmptySlot(slideOf(1, 'a'), 0)).toBe(0)
  })

  it('tells them apart by their id or, if they have none, by what is seen', () => {
    const kept = { ...shot('a'), id: '1' }
    expect(isSameShot(kept, { ...shot('b'), id: '1' })).toBe(true)
    expect(isSameShot(kept, { ...shot('a'), id: '2' })).toBe(false)
    expect(isSameShot(kept, shot('a'))).toBe(true)
    expect(isSameShot(EMPTY_MEDIA, EMPTY_MEDIA)).toBe(false)
  })

  const filmOf = (...slides: Slide[]): StudioDoc => ({ ...createDoc(slides[0]), slides })

  it('gathers those in sight, first the ones in hand', () => {
    const bare = slideOf(1, 'z')
    const doc = filmOf(slideOf(2, 'a', 'b', 'hidden'), slideOf(1, 'c'), slideOf(2, 'a', 'd'), { ...bare, state: { ...bare.state, hasMockup: false } })
    expect(shotsOf(doc).map((m) => m.image)).toEqual(['a', 'b', 'c', 'd'])
    expect(shotsOf(selectSlide(doc, doc.slides[2].id)).map((m) => m.image)).toEqual(['a', 'd', 'b', 'c'])
    const framed = filmOf({ ...bare, media: bare.media.map((m, i) => (i === 0 ? { ...m, framing: { fit: 'contain' } as unknown as SlotMedia['framing'] } : m)) })
    expect(shotsOf(framed)[0].framing).toBeUndefined()
  })

  it('changes one everywhere, with the colours it had lent', () => {
    const painted = (slide: Slide, ...customPalette: string[]) => ({ ...slide, customPalette })
    const doc = filmOf(painted(slideOf(1, 'a'), 'a'), painted(slideOf(2, 'b', 'a'), 'mine'), painted(slideOf(1), 'a'), slideOf(1, 'c'))
    expect(othersWith(doc, shot('a'))).toBe(1)
    expect(othersWith(doc, shot('c'))).toBe(1)
    const next = replaceShot(doc, shot('a'), shot('z'))
    expect(next.slides.map(imagesOf)).toEqual(['z---', 'bz--', '----', 'c---'])
    expect(next.slides.map((s) => s.customPalette)).toEqual([['z'], ['mine'], ['z'], null])
    expect(next.slides[3]).toBe(doc.slides[3])
    expect(replaceShot(doc, shot('nope'), shot('z'))).toBe(doc)
  })
})

describe('slide contents', () => {
  it('keeps the canvas and backdrop when a slide continues another', () => {
    const from = { ...DEFAULT_MOCKUP_STATE, width: 1080, height: 1080, backgroundId: 'cosmic-3', rotateX: 30 }
    const next = slideOfKind('both', from)
    expect(next).toMatchObject({ width: 1080, height: 1080, backgroundId: 'cosmic-3', rotateX: 0, hasMockup: true })
    expect(next.texts).toHaveLength(1)
    expect(slideOfKind('text', from).hasMockup).toBe(false)
  })

  // Uploaded and Magic backgrounds belong to the media of the other slide.
  it('does not carry over a background the new slide cannot resolve', () => {
    const from = { ...DEFAULT_MOCKUP_STATE, backgroundId: 'magic-2' }
    expect(slideOfKind('mockup', from).backgroundId).toBe(DEFAULT_MOCKUP_STATE.backgroundId)
  })

  it('reads the palette of the first visible screenshot unless it was edited', () => {
    const slide = createSlide()
    const media = [EMPTY_MEDIA, { ...EMPTY_MEDIA, image: 'data:x', palette: ['#111111'] }, EMPTY_MEDIA]
    expect(slidePalette({ ...slide, media })).toEqual([])
    const two = { ...slide, media, state: { ...slide.state, count: 2 as const } }
    expect(slidePalette(two)).toEqual(['#111111'])
    expect(slidePalette({ ...two, customPalette: ['#ff0000'] })).toEqual(['#ff0000'])
    // A device without a screenshot has no colours to lend.
    expect(slidePalette({ ...two, paletteSlot: 2 })).toEqual(slidePalette(two))
  })

  it('counts a text as content, unless it is hidden or blank', () => {
    const slide = createSlide(slideOfKind('text', DEFAULT_MOCKUP_STATE))
    expect(slideHasContent(slide)).toBe(true)
    expect(slideHasContent({ ...slide, state: { ...slide.state, hideText: true } })).toBe(false)
  })

  it('fills in what an older saved document lacks', () => {
    const doc = createDoc()
    const old: Partial<typeof DEFAULT_MOCKUP_STATE> = { ...doc.slides[0].state }
    delete old.textSize
    const saved = { ...doc, slides: [{ ...doc.slides[0], state: old, media: [] }] } as unknown as StudioDoc
    const revived = reviveDoc(saved)
    expect(revived.slides[0].state.textSize).toBe(50)
    expect(revived.slides[0].media).toHaveLength(MAX_SLOTS)
  })

  it('turns the old gap to the mockup into a share of the margins', () => {
    const { gapToMockup, ...older } = DEFAULT_MOCKUP_STATE
    const revive = (state: object) => reviveDoc({ ...createDoc(), slides: [{ ...createSlide(), state: state as typeof DEFAULT_MOCKUP_STATE }] }).slides[0].state
    expect(revive({ ...older, textMockupGap: 100, textSpread: false }).gapToMockup).toBe(gapToMockup)
    expect(revive({ ...older, textMockupGap: 220, textSpread: false }).gapToMockup).toBe(110)
    expect(revive({ ...older, textMockupGap: 0, textSpread: false }).gapToMockup).toBe(25)
    expect(revive({ ...older, textMockupGap: 100, textSpread: true }).gapToMockup).toBe(100)
    expect(revive({ ...DEFAULT_MOCKUP_STATE, gapToMockup: 80 }).gapToMockup).toBe(80)
    expect(revive({ ...older, textMockupGap: 100 })).not.toHaveProperty('textMockupGap')
  })
})
