import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ANIMATION,
  DEFAULT_MOCKUP_STATE,
  SCALE,
  addTextClip,
  blockOf,
  clockTime,
  createDoc,
  createSlide,
  createText,
  createTextClip,
  cutAfter,
  cutBefore,
  getActiveSlide,
  insertSlide,
  isOver,
  lengthName,
  lookAt,
  markName,
  momentAt,
  playFrom,
  rulerRest,
  rulerSteps,
  scaleFrom,
  scenesOf,
  secondsName,
  snapSpan,
  timeOf,
  zoomFrom,
} from '../mockup'

const lasting = (duration: number) => ({ ...createSlide(), animation: { ...DEFAULT_ANIMATION, duration } })
/** Three slides, of 4, 10 and 2 s. */
const scenes = scenesOf([lasting(10_000), lasting(2000)].reduce(insertSlide, createDoc(lasting(4000))))
const [first, second, third] = scenes.map(({ slide }) => slide.id)

describe('ruler', () => {
  it('goes from the furthest to the closest by even steps', () => {
    expect([scaleFrom(0), scaleFrom(100)]).toEqual([SCALE.min, SCALE.max])
    expect(scaleFrom(60) / scaleFrom(50)).toBeCloseTo(scaleFrom(30) / scaleFrom(20))
    expect(scaleFrom(zoomFrom(SCALE.rest))).toBeCloseTo(SCALE.rest)
    // As close as it starts is the middle of the way.
    expect(zoomFrom(SCALE.rest)).toBeCloseTo(50, 0)
  })

  it('names the marks that have room for it', () => {
    expect([60, SCALE.rest, 200].map((scale) => rulerSteps(scale).named)).toEqual([1000, 1000, 1000])
    expect(rulerSteps(300)).toEqual({ named: 500, marked: 500 })
    expect(rulerSteps(SCALE.max)).toEqual({ named: 100, marked: 100 })
    for (const zoom of [0, 20, 40, 60, 80, 100]) expect((rulerSteps(scaleFrom(zoom)).named / 1000) * scaleFrom(zoom)).toBeGreaterThanOrEqual(60)
  })

  it('marks every second, also those without room for their name', () => {
    expect(rulerSteps(59)).toEqual({ named: 2000, marked: 1000 })
    expect(rulerSteps(SCALE.min)).toEqual({ named: 5000, marked: 1000 })
    // Every name falls on a mark.
    for (let zoom = 0; zoom <= 100; zoom++) {
      const { named, marked } = rulerSteps(scaleFrom(zoom))
      expect(named % marked).toBe(0)
    }
  })

  it('goes on for a while after the film, by whole seconds', () => {
    expect([SCALE.min, 50, SCALE.rest, 200].map(rulerRest)).toEqual([10_000, 10_000, 10_000, 10_000])
    expect([1000, SCALE.max].map(rulerRest)).toEqual([2000, 2000])
  })

  it('says the time as it is written', () => {
    expect([0, 7999, 60_000, 125_400].map(clockTime)).toEqual(['0:00', '0:07', '1:00', '2:05'])
    expect([0, 1000, 7500, 60_250, 1100].map(markName)).toEqual(['0', '0:01', '0:07,5', '1:00,25', '0:01,1'])
    expect([1000, 1500, 58, 250].map(secondsName)).toEqual(['1 s', '1,5 s', '0,06 s', '0,25 s'])
    expect([580, 4_990, 9_960, 80_000].map(lengthName)).toEqual(['0,6 s', '5 s', '0:09', '1:20'])
  })
})

describe('moments of a film', () => {
  it('goes from the time of the film to that of a slide, and back', () => {
    expect(momentAt(scenes, 0)).toEqual({ slideId: first, at: 0 })
    expect(momentAt(scenes, 4000)).toEqual({ slideId: second, at: 0 })
    expect(momentAt(scenes, 15_500)).toEqual({ slideId: third, at: 1500 })
    for (const time of [0, 3999, 4000, 13_000, 15_000]) expect(timeOf(scenes, momentAt(scenes, time))).toBe(time)
    expect(timeOf(scenes, { slideId: 'gone', at: 10 })).toBe(0)
  })

  it('stays inside of it', () => {
    expect(momentAt(scenes, -50)).toEqual({ slideId: first, at: 0 })
    expect(momentAt(scenes, 99_000)).toEqual({ slideId: third, at: 1999 })
    expect(timeOf(scenes, { slideId: first, at: 9000 })).toBe(4000)
  })

  it('plays on to the next slide, and starts again at the end', () => {
    expect(playFrom(scenes, { slideId: first, at: 3990 }, 20)).toEqual({ slideId: second, at: 10 })
    expect(playFrom(scenes, { slideId: third, at: 1990 }, 20)).toEqual({ slideId: first, at: 10 })
    expect(isOver(scenes, { slideId: third, at: 1999 })).toBe(true)
    expect(isOver(scenes, { slideId: third, at: 1000 })).toBe(false)
  })

  it('jumps from cut to cut', () => {
    expect(cutBefore(scenes, 9000)).toBe(4000)
    // Pressed again, one more.
    expect(cutBefore(scenes, 4100)).toBe(0)
    expect(cutBefore(scenes, 0)).toBe(0)
    expect(cutAfter(scenes, 0)).toBe(4000)
    expect(cutAfter(scenes, 4000)).toBe(14_000)
    expect(cutAfter(scenes, 14_500)).toBe(15_999)
  })
})

describe('what the playhead is on', () => {
  const written = (content: string) => ({ ...DEFAULT_MOCKUP_STATE, texts: [createText(content)] })
  const first = createTextClip({ start: 0, end: 4000 })
  const one = { ...createSlide(written('Uno')), id: 'one', animation: { ...DEFAULT_ANIMATION, texts: [first], held: first.id } }
  const both = addTextClip(one, { ...createTextClip({ start: 5000, end: 6000 }), block: blockOf(written('Dos')) })
  const doc = { ...insertSlide(createDoc(both), { ...createSlide(), id: 'two' }), animated: true }

  it('is what is being edited', () => {
    const early = lookAt(doc, { slideId: 'one', at: 100 })
    expect(early.activeId).toBe('one')
    expect(getActiveSlide(early).state.texts[0].content).toBe('Uno')
    expect(getActiveSlide(lookAt(early, { slideId: 'one', at: 5500 })).state.texts[0].content).toBe('Dos')
    // With no text in sight, the last one stays at hand.
    expect(getActiveSlide(lookAt(early, { slideId: 'one', at: 4500 })).state.texts[0].content).toBe('Uno')
  })

  it('is the same document while nothing of that changes', () => {
    const early = lookAt(doc, { slideId: 'one', at: 100 })
    expect(lookAt(early, { slideId: 'one', at: 200 })).toBe(early)
    expect(lookAt({ ...early, animated: false }, { slideId: 'one', at: 5500 })).toMatchObject({ slides: early.slides })
  })
})

describe('dragging', () => {
  it('sticks by whichever end is closer to a mark', () => {
    const block = { start: 0, end: 1000 }
    expect(snapSpan(block, 2030, [2000, 9000], 50)).toBe(2000)
    expect(snapSpan(block, 7980, [2000, 9000], 50)).toBe(8000)
    expect(snapSpan(block, 5000, [2000, 9000], 50)).toBe(5000)
    expect(snapSpan(block, 2030, [2000, 3040], 50)).toBe(2040)
  })
})
