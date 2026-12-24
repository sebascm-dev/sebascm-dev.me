import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  TIMES,
  addTextClip,
  arrivalOf,
  blockOf,
  changeClip,
  changesOf,
  createDoc,
  createMove,
  createMockupMotion,
  createSlide,
  createText,
  createTextClip,
  createTextEmphasis,
  createTextMotion,
  duplicateClip,
  duplicateSlide,
  gapsBetween,
  heldClip,
  holdTextClip,
  isOpening,
  isSettled,
  lasting,
  movesCamera,
  nearestMove,
  passingTime,
  patchHeldClip,
  patchSlide,
  patchTextClip,
  removeTextClip,
  resizeSpan,
  restNear,
  reviveDoc,
  roomAt,
  roomForMove,
  roomNear,
  roomToOpen,
  roomToPass,
  seenFrom,
  slideSpan,
  snapTime,
  standAt,
  stopOf,
  stopsOf,
  textClips,
  withStand,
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

  it('finds the first one when there is none where it would be best', () => {
    expect(roomNear([span(0, 2000)], 4000, 10_000)).toEqual(span(4000, 5000))
    expect(roomNear([span(0, 2000), span(4000, 6000)], 4500, 10_000)).toEqual(span(2000, 3000))
    expect(roomNear([span(0, 10_000)], 4000, 10_000)).toBeNull()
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
    expect(duplicateClip(list[0], list, 10_000)).toMatchObject(span(4000, 5000))
    expect(duplicateClip(list[2], list, 5000)).toBeNull()
    expect(duplicateClip(list[0], list, 10_000)!.id).not.toBe(list[0].id)
  })

  it('keeps the same list when nothing changes, and in order when it does', () => {
    const [a, b] = [createTextClip(span(0, 1000)), createTextClip(span(2000, 3000))]
    const list = [a, b]
    expect(changeClip(list, a.id, (clip) => clip)).toBe(list)
    expect(changeClip(list, a.id, (clip) => ({ ...clip, start: 5000, end: 6000 })).map((c) => c.id)).toEqual([b.id, a.id])
  })
})

describe('camera in hand', () => {
  const move = createMove({ ...DEFAULT_MOCKUP_STATE, zoom: 180 }, span(1000, 3000))
  const slide: Slide = { ...createSlide(), animation: { ...DEFAULT_ANIMATION, moves: [move] } }

  it('shows the settings of the slide from where the move has the camera', () => {
    const state = seenFrom(slide.state, move)
    expect(state).toMatchObject({ zoom: 180, home: move.home, backgroundId: slide.state.backgroundId, arrangementId: slide.state.arrangementId })
    expect(seenFrom(slide.state, { ...move, arrangementId: 'duo-fan' }).arrangementId).toBe('duo-fan')
  })

  it('gives the camera to the move, and the rest to the slide', () => {
    const next = patchSlide(slide, { zoom: 250, radius: 7, arrangementId: 'duo-fan' }, move.id)
    expect(next.animation.moves[0]).toMatchObject({ zoom: 250, arrangementId: 'duo-fan', ...span(1000, 3000) })
    expect(next.state).toMatchObject({ zoom: slide.state.zoom, radius: 7, arrangementId: slide.state.arrangementId })
    // The composition of the slide is what a move has when it says nothing.
    const composed = { ...slide, state: { ...slide.state, arrangementId: 'duo-fan' } }
    expect(patchSlide(composed, { arrangementId: 'duo-fan' }, move.id).animation.moves[0].arrangementId).toBeNull()
  })

  it('changes the slide when there is no move in hand', () => {
    const next = patchSlide(slide, { zoom: 250 })
    expect(next.state.zoom).toBe(250)
    expect(next.animation).toBe(slide.animation)
    expect(patchSlide(slide, { zoom: 250 }, 'gone').state.zoom).toBe(250)
    expect([movesCamera({ zoom: 1 }), movesCamera({ arrangementId: '' }), movesCamera({ radius: 1 })]).toEqual([true, true, false])
  })

  it('is the same slide when nothing changes', () => {
    expect(patchSlide(slide, { zoom: slide.state.zoom })).toBe(slide)
    expect(patchSlide(slide, { zoom: 180, radius: slide.state.radius }, move.id)).toBe(slide)
  })
})

describe('a move that opens a slide', () => {
  const { state } = createSlide()
  const opening = createMove({ ...state, zoom: 180 }, span(0, 1000))
  const later = createMove(state, span(4000, 9000))
  const slide: Slide = { ...createSlide(state), animation: { ...DEFAULT_ANIMATION, moves: [opening, later] } }

  it('is the one that starts with it', () => {
    expect([opening, later].map(isOpening)).toEqual([true, false])
    expect(roomToOpen(DEFAULT_ANIMATION)).toEqual(span(0, 1000))
    expect(roomToOpen({ ...DEFAULT_ANIMATION, moves: [createMove(state, span(400, 1000))] })).toEqual(span(0, 400))
    expect(roomToOpen(slide.animation)).toBeNull()
  })

  it('sets off from where the slide has the camera, until told otherwise', () => {
    expect(standAt(state, opening, 'start')).toMatchObject({ zoom: state.zoom, arrangementId: null, portrait: false })
    expect(standAt(state, opening, 'end')).toBe(opening)
    const moved = withStand(state, opening, 'start', { rotateY: 20 })
    expect(standAt({ ...state, zoom: 50 }, moved, 'start')).toMatchObject({ zoom: state.zoom, rotateY: 20 })
    expect(moved).toMatchObject({ zoom: 180, rotateY: opening.rotateY })
    expect(withStand(state, opening, 'end', { portrait: true })).toMatchObject({ portrait: true, from: null })
  })

  it('has the camera changed at the end that is in hand', () => {
    const next = patchSlide(slide, { zoom: 40, radius: 9 }, opening.id, 'start')
    expect(next.animation.moves[0]).toMatchObject({ zoom: 180, from: { zoom: 40, home: state.home } })
    expect(next.state).toMatchObject({ zoom: state.zoom, radius: 9 })
    expect(patchSlide(slide, { zoom: state.zoom }, opening.id, 'start')).toBe(slide)
    expect(patchSlide(slide, { zoom: 40 }, opening.id).animation.moves[0]).toMatchObject({ zoom: 40, from: null })
  })

  it('has two places to stop at, and the others one', () => {
    expect(stopsOf(slide.animation).map(({ move, end }) => [move, end])).toEqual([
      [opening, 'start'],
      [opening, 'end'],
      [later, 'end'],
    ])
    expect([stopOf(opening, 'start'), stopOf(opening, 'end'), stopOf(later, 'end')]).toEqual([0, 999, 5000])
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

  it('leaves the way it came once they go together', () => {
    const clip = createTextClip(span(0, 1000))
    const [fade, pop] = [createTextMotion('fade'), createTextMotion('pop')]
    const back = { order: 'backward' }
    expect(patchTextClip(clip, { enter: fade })).toMatchObject({ enter: fade, exit: null })
    expect(patchTextClip({ ...clip, enter: fade, exit: pop }, { mirror: true })).toMatchObject({ enter: fade, exit: { ...fade, ...back } })
    const mirrored = { ...clip, mirror: true }
    expect(patchTextClip(mirrored, { enter: { ...pop, order: 'random' } })).toMatchObject({ exit: { id: 'pop', order: 'random' } })
    expect(patchTextClip({ ...mirrored, enter: fade }, { enter: null })).toMatchObject({ enter: null, exit: null })
    // On their own again, each stays as it was.
    expect(patchTextClip({ ...mirrored, enter: fade, exit: fade }, { mirror: false })).toMatchObject({ enter: fade, exit: fade })
  })
})

describe('coming and going', () => {
  const fade = { ...createMockupMotion('fade'), duration: 1000 }

  it('takes no more than half of the stay', () => {
    expect(passingTime(fade, 10_000)).toBe(1000)
    expect(passingTime(fade, 1500)).toBe(750)
    expect(passingTime(null, 1500)).toBe(0)
    expect([roomToPass(3000), roomToPass(60_000)]).toEqual([1500, TIMES.motion.max])
  })

  it('leaves the moves where they are', () => {
    const moves = [createMove(DEFAULT_MOCKUP_STATE, span(0, 4000)), createMove(DEFAULT_MOCKUP_STATE, span(8000, 10_000))]
    expect(lasting({ ...DEFAULT_ANIMATION, enter: fade, exit: fade, moves }, 12_000).moves).toMatchObject([span(0, 4000), span(8000, 12_000)])
  })
})

describe('what a move is for', () => {
  const { state } = createSlide()
  const move = createMove(state, span(0, 1000))

  it('tells nothing of one that changes nothing', () => {
    expect(changesOf(state, move)).toEqual([])
  })

  it('tells what the camera does', () => {
    expect(changesOf(state, { ...move, zoom: 150 })).toEqual(['zoom'])
    expect(changesOf(state, { ...move, rotateY: 20, portrait: true })).toEqual(['tilt', 'portrait'])
    expect(changesOf(state, { ...move, offsetX: 12 })).toEqual(['place'])
  })

  it('takes a layout as a whole, with the zoom and the angle that it brings', () => {
    const home = { ...move.home, zoom: 80, rotateX: 45 }
    expect(changesOf(state, { ...move, ...home, home })).toEqual(['layout'])
    expect(changesOf(state, { ...move, ...home, home, zoom: 120 })).toEqual(['layout', 'zoom'])
    expect(changesOf({ ...state, count: 3 }, { ...move, arrangementId: 'fan' })).toEqual(['layout'])
  })
})

describe('motions', () => {
  it('keeps the times when another one is chosen, and takes its curve', () => {
    const fade = { ...createMockupMotion('fade'), duration: 2000, by: 'device' as const }
    expect(createMockupMotion('pop', fade)).toMatchObject({ id: 'pop', duration: 2000, by: 'device', curve: 'bounce' })
    expect(createTextMotion('pop', { from: { ...createTextMotion('fade'), duration: 400 } })).toMatchObject({ id: 'pop', duration: 400, unit: 'letter' })
  })

  it('makes what came last the first to go', () => {
    expect(createTextMotion('fade').order).toBe('forward')
    expect(createTextMotion('fade', { leaving: true }).order).toBe('backward')
    expect(createTextMotion('pop', { from: createTextMotion('fade', { leaving: true }), leaving: true }).order).toBe('backward')
  })

  it('types for as long as it lasts, and spreads the others less', () => {
    expect(createTextMotion('typewriter').stagger).toBe(100)
    expect(createTextMotion('pop', { from: createTextMotion('typewriter') }).stagger).toBe(35)
  })
})

describe('where the camera is', () => {
  const move = (start: number, end: number) => createMove(DEFAULT_MOCKUP_STATE, span(start, end))
  const fade = { ...createMockupMotion('fade'), duration: 1000 }
  const settledAt = (animation: Partial<typeof DEFAULT_ANIMATION>, of: Parameters<typeof isSettled>[1], ...times: number[]) => times.map((time) => isSettled({ ...DEFAULT_ANIMATION, ...animation }, of, time))

  it('knows when a move has got there, with the mockup in its place', () => {
    const at = { ...move(2000, 5000), ramp: 1000 }
    expect(arrivalOf(at)).toBe(3000)
    expect(arrivalOf({ ...at, ramp: 9000 })).toBe(4999)
    expect(settledAt({}, at, 2500, 3000, 5000, 5001)).toEqual([false, true, true, false])
    // It is on its way while the mockup still comes, or already goes.
    expect(settledAt({ enter: { ...fade, duration: 4000 } }, at, 3500, 4000)).toEqual([false, true])
    expect(settledAt({ exit: { ...fade, duration: 5000 } }, { ...at, end: 9000 }, 5000, 5500)).toEqual([true, false])
  })

  it('knows the nearest time without any move', () => {
    const at = { ...move(2000, 5000), ramp: 1000 }
    const animation = { ...DEFAULT_ANIMATION, enter: fade, exit: fade, moves: [at] }
    expect(restNear(animation, 1500)).toBe(1500)
    expect(restNear(animation, 0)).toBe(1000)
    expect(restNear(animation, 2600)).toBe(1999)
    expect(restNear(animation, 4900)).toBe(6000)
    expect(restNear(animation, 9900)).toBe(8999)
    // Fitted, it is on its way for as long as it lasts.
    expect(arrivalOf({ ...at, fitted: true })).toBe(4999)
    // Hidden, it does nothing.
    expect(restNear({ ...animation, moves: [{ ...at, hidden: true }] }, 2600)).toBe(2600)
    expect(restNear({ ...DEFAULT_ANIMATION, moves: [move(0, 10_000)] }, 300)).toBe(300)
  })
})

describe('a new move', () => {
  const move = (start: number, end: number) => createMove(DEFAULT_MOCKUP_STATE, span(start, end))

  it('goes where the film is, and not at the very start', () => {
    expect(roomForMove(DEFAULT_ANIMATION, 0)).toEqual(span(1500, 2500))
    expect(roomForMove(DEFAULT_ANIMATION, 4000)).toEqual(span(4000, 5000))
    expect(roomForMove({ ...DEFAULT_ANIMATION, duration: 2000 }, 0)).toEqual(span(500, 1500))
  })

  it('goes in the first room there is when that one is taken', () => {
    expect(roomForMove({ ...DEFAULT_ANIMATION, moves: [move(1000, 6000)] }, 2000)).toEqual(span(0, 1000))
    expect(roomForMove({ ...DEFAULT_ANIMATION, moves: [move(0, 10_000)] }, 2000)).toBeNull()
  })

  it('finds the one that is closest to a time', () => {
    const moves = [move(1000, 2000), move(5000, 6000)]
    expect([0, 1500, 3400, 3600, 9000].map((time) => moves.indexOf(nearestMove({ moves }, time)!))).toEqual([0, 0, 0, 1, 1])
    expect(nearestMove(DEFAULT_ANIMATION, 0)).toBeNull()
  })
})

describe('words in hand', () => {
  it('writes down how they move, even when they had no clip', () => {
    const slide = patchHeldClip(written('Uno'), { enter: createTextMotion('pop'), mirror: true })
    expect(slide.animation.texts).toHaveLength(1)
    expect(heldClip(slide)).toMatchObject({ enter: { id: 'pop' }, exit: { id: 'pop', order: 'backward' } })
    expect(wordsIn(slide)).toEqual(['Uno'])
  })

  it('leaves the other clips alone', () => {
    const slide = addTextClip(written('Uno'), { ...createTextClip(span(0, 1000)), block: blockOf(written('Dos').state) })
    const next = patchHeldClip(slide, { emphasis: createTextEmphasis('wave') })
    expect(next.animation.texts.map((clip) => clip.emphasis?.id)).toEqual(next.animation.texts.map((clip) => (clip.id === next.animation.held ? 'wave' : undefined)))
    expect(patchHeldClip(createSlide(), { hidden: true }).animation.texts).toEqual([])
    expect(heldClip(createSlide())).toBeNull()
  })

  it('keeps the strength of an emphasis when it is changed for another', () => {
    expect(createTextEmphasis('grow', { ...createTextEmphasis('wave'), amount: 60 })).toMatchObject({ id: 'grow', amount: 60, unit: 'block' })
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
