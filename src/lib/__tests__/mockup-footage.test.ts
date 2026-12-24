import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  EMPTY_MEDIA,
  changeFootage,
  createDoc,
  createFootage,
  createMove,
  createSlide,
  fillDoc,
  fillSlots,
  frameAt,
  hasVideo,
  isPlaying,
  marksOf,
  moveFootage,
  overrun,
  playedSpan,
  setAnimated,
  speedName,
  trimFootage,
  type Footage,
  type Slide,
  type SlotMedia,
} from '../mockup'

const clip = createFootage('uno', { duration: 4_000, width: 1920, height: 1080, sound: true })
const videoOf = (footage: Footage): SlotMedia => ({ ...EMPTY_MEDIA, id: footage.file, image: 'data:,', aspect: footage.width / footage.height, video: footage })
const lasting = (duration: number, patch: Partial<Footage> = {}) => videoOf({ ...createFootage(`de-${duration}`, { duration, width: 1600, height: 900, sound: null }), ...patch })

describe('what is seen of a video', () => {
  it('stands on its first frame until it starts, and on the last one once it is over', () => {
    const late = { ...clip, start: 1_000 }
    expect(playedSpan(late)).toEqual({ start: 1_000, end: 5_000 })
    expect([0, 1_000, 2_500, 4_999, 9_000].map((at) => frameAt(late, at))).toEqual([0, 0, 1_500, 3_999, 3_999])
    expect([999, 1_000, 4_999, 5_000].map((at) => isPlaying(late, at))).toEqual([false, true, true, false])
  })

  it('goes as fast as it is told, from where it is told', () => {
    const quick = { ...clip, from: 1_000, to: 3_000, speed: 2 }
    expect(playedSpan(quick)).toEqual({ start: 0, end: 1_000 })
    expect([0, 500, 2_000].map((at) => frameAt(quick, at))).toEqual([1_000, 2_000, 2_999])
    expect([0.5, 1, 1.5].map(speedName)).toEqual(['0,5×', '1×', '1,5×'])
  })
})

describe('a video on the timeline', () => {
  it('keeps the rest where it was when one of its ends is taken', () => {
    const shorter = trimFootage(clip, 'start', 1_500)
    expect(shorter).toMatchObject({ start: 1_500, from: 1_500, to: 4_000 })
    expect(frameAt(shorter, 2_000)).toBe(frameAt(clip, 2_000))
    expect(trimFootage(clip, 'end', 3_000)).toMatchObject({ start: 0, from: 0, to: 3_000 })
    expect(trimFootage({ ...clip, speed: 2 }, 'end', 1_000)).toMatchObject({ to: 2_000 })
  })

  it('cannot give more than there is in the file, nor be left without anything', () => {
    expect(trimFootage(clip, 'end', 9_000)).toBe(clip)
    expect(trimFootage(clip, 'start', -500)).toBe(clip)
    const moved = { ...clip, start: 2_000, from: 500 }
    expect(trimFootage(moved, 'start', 0)).toMatchObject({ start: 1_500, from: 0 })
    expect(playedSpan(trimFootage(clip, 'start', 8_000))).toEqual({ start: 3_800, end: 4_000 })
    expect(playedSpan(trimFootage(clip, 'end', 0))).toEqual({ start: 0, end: 200 })
  })

  it('moves inside of its slide, unless it does not fit in it', () => {
    expect(moveFootage(clip, 2_504, 10_000).start).toBe(2_500)
    expect(moveFootage(clip, 9_000, 10_000).start).toBe(6_000)
    expect(moveFootage(clip, -400, 10_000)).toBe(clip)
    expect(moveFootage(clip, 2_900, 3_000).start).toBe(2_800)
  })
})

describe('a slide with videos', () => {
  const fill = (slide: Slide, shots: SlotMedia[], slot = 0) => fillSlots(slide, shots, slot)
  const move = createMove(createSlide().state, { start: 0, end: 1_000 })

  it('lasts as long as the longest of them while nothing else moves', () => {
    const slide = createSlide({ ...createSlide().state, count: 2 })
    const one = fill(slide, [lasting(3_998)])
    expect(one.animation.duration).toBe(4_000)
    expect(fill(one, [lasting(6_000)], 1).animation.duration).toBe(6_000)
    expect(fill(one, [lasting(2_000)], 1).animation.duration).toBe(4_000)
    // The one that was there is gone.
    expect(fill(one, [lasting(2_000)]).animation.duration).toBe(2_000)
    expect(fill(slide, [{ ...EMPTY_MEDIA, image: 'data:,' }]).animation).toBe(slide.animation)
  })

  it('makes room for them, and never less than there was, when something does', () => {
    const slide = { ...createSlide(), animation: { ...DEFAULT_ANIMATION, duration: 5_000, moves: [move] } }
    expect(fill(slide, [lasting(8_000)]).animation.duration).toBe(8_000)
    expect(fill(slide, [lasting(2_000)]).animation.duration).toBe(5_000)
  })

  it('tells what there is no time for', () => {
    const slide = fill(createSlide(), [lasting(4_000)])
    expect(overrun(slide)).toBe(0)
    const slow = changeFootage(slide, 0, (video) => ({ ...video, speed: 0.5 }))
    expect(overrun(slow)).toBe(4_000)
    expect(changeFootage(slide, 0, (video) => video)).toBe(slide)
    expect(changeFootage(slide, 1, () => clip)).toBe(slide)
  })

  it('has them hold what is dragged near their ends, as long as they are in sight', () => {
    const late = lasting(2_000, { start: 1_000 })
    const slide = { ...createSlide({ ...createSlide().state, count: 2 }), animation: { ...DEFAULT_ANIMATION, duration: 5_000 } }
    expect(marksOf({ ...slide, media: [late, late, late] })).toEqual([0, 5_000, 1_000, 3_000, 1_000, 3_000])
    expect(marksOf({ ...slide, state: { ...slide.state, count: 1 }, media: [EMPTY_MEDIA, late] })).toEqual([0, 5_000])
  })

  it('makes a film out of the document, which cannot go back to pictures', () => {
    const doc = fillDoc(createDoc(), [videoOf(clip)], 0)
    expect([doc.animated, hasVideo(doc)]).toEqual([true, true])
    expect(setAnimated(doc, false)).toBe(doc)
    const bare = { ...doc, slides: doc.slides.map((slide) => ({ ...slide, media: slide.media.map(() => EMPTY_MEDIA) })) }
    expect(setAnimated(bare, false).animated).toBe(false)
    expect(fillDoc(createDoc(), [{ ...EMPTY_MEDIA, image: 'data:,' }], 0).animated).toBe(false)
  })
})
