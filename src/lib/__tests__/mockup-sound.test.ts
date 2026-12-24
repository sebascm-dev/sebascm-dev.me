import { describe, it, expect } from 'vitest'
import {
  EFFECTS,
  MUSIC,
  SOUND_TIMES,
  createDoc,
  createSlide,
  createSoundClip,
  effectSound,
  envelopeOf,
  heardSounds,
  insertSlide,
  levelAt,
  moveSound,
  musicSound,
  patchSound,
  pieceLength,
  placeSound,
  silence,
  soundAt,
  soundSpan,
  soundsOn,
  trimSound,
  type Sound,
  type StudioDoc,
} from '../mockup'

const song: Sound = { id: 'song', own: true, label: 'Canción', duration: 30_000 }
const other: Sound = { ...song, id: 'other', label: 'Otra' }
const pop: Sound = { id: 'pop', own: false, label: 'Pop', duration: 300 }
const click: Sound = { ...pop, id: 'click', label: 'Clic' }

/** Two slides of 10 s without anything to hear. */
const film = (): StudioDoc => ({ ...insertSlide(createDoc(createSlide()), createSlide()), animated: true })
const TOTAL = 20_000

const placesOf = (doc: StudioDoc) => doc.sounds.map(({ kind, sound, start, length }) => [kind, sound.id, start, length])

describe('putting a sound', () => {
  it('has the first music under all of the film, wherever the film is', () => {
    const { doc, id } = placeSound(film(), 'music', song, { time: 7_000 })
    expect(placesOf(doc)).toEqual([['music', 'song', 0, null]])
    expect(doc.sounds[0].id).toBe(id)
    expect(soundSpan(doc.sounds[0], TOTAL)).toEqual({ start: 0, end: TOTAL })
  })

  it('changes the music that is on, and leaves how it is heard', () => {
    const first = placeSound(film(), 'music', song, { time: 0 })
    const quiet = patchSound(first.doc, first.id, { volume: 30, from: 4_000 })
    const { doc, id } = placeSound(quiet, 'music', other, { time: 12_000 })
    expect(id).toBe(first.id)
    expect(doc.sounds).toHaveLength(1)
    expect(doc.sounds[0]).toMatchObject({ sound: other, volume: 30, from: 0, length: null })
  })

  it('puts music where there is none, up to the next one', () => {
    const doc: StudioDoc = { ...film(), sounds: [createSoundClip('music', song, { start: 0, length: 4_000 }), createSoundClip('music', song, { start: 15_000 })] }
    expect(placesOf(placeSound(doc, 'music', other, { time: 6_000 }).doc)[2]).toEqual(['music', 'other', 6_000, 9_000])
  })

  it('adds effects, and only changes the one in hand while the film is on it', () => {
    const first = placeSound(film(), 'effect', pop, { time: 1_000 })
    const again = placeSound(first.doc, 'effect', click, { time: 1_100, inHand: first.id })
    expect(placesOf(again.doc)).toEqual([['effect', 'click', 1_000, 300]])
    const away = placeSound(first.doc, 'effect', click, { time: 5_000, inHand: first.id })
    expect(placesOf(away.doc)).toEqual([
      ['effect', 'pop', 1_000, 300],
      ['effect', 'click', 5_000, 300],
    ])
    expect(placesOf(placeSound(first.doc, 'effect', click, { time: 1_100 }).doc)).toHaveLength(2)
  })

  it('is always within the film', () => {
    expect(placeSound(film(), 'effect', pop, { time: TOTAL }).doc.sounds[0].start).toBe(TOTAL - SOUND_TIMES.min)
  })
})

describe('a sound on the timeline', () => {
  const effect = createSoundClip('effect', { ...pop, duration: 2_000 }, { start: 3_000 })
  const music = createSoundClip('music', song)

  it('goes anywhere it fits', () => {
    expect(moveSound(effect, 8_000, TOTAL).start).toBe(8_000)
    expect(moveSound(effect, 19_500, TOTAL).start).toBe(18_000)
    expect(moveSound(effect, -500, TOTAL).start).toBe(0)
    expect(moveSound(effect, 3_000, TOTAL)).toBe(effect)
  })

  it('is heard when it was once it is cut', () => {
    const cut = trimSound(effect, 'start', 3_500, TOTAL)
    expect(cut).toMatchObject({ start: 3_500, from: 500, length: 1_500 })
    expect(soundAt(cut, 4_000)).toBe(soundAt(effect, 4_000))
    expect(trimSound(effect, 'end', 4_200, TOTAL)).toMatchObject({ start: 3_000, from: 0, length: 1_200 })
  })

  it('has an effect give no more than there is in it', () => {
    expect(trimSound(effect, 'end', 9_000, TOTAL)).toBe(effect)
    expect(trimSound(effect, 'start', 0, TOTAL)).toBe(effect)
    expect(trimSound(effect, 'end', 0, TOTAL).length).toBe(SOUND_TIMES.min)
  })

  it('has music go round for as long as it is needed', () => {
    expect(trimSound(music, 'end', 12_000, TOTAL).length).toBe(12_000)
    expect(trimSound(trimSound(music, 'end', 12_000, TOTAL), 'end', TOTAL, TOTAL).length).toBeNull()
    expect(trimSound({ ...music, from: 29_000 }, 'start', 2_000, TOTAL)).toMatchObject({ start: 2_000, from: 1_000, length: null })
    expect(trimSound({ ...music, start: 5_000, from: 1_000 }, 'start', 2_000, TOTAL)).toMatchObject({ start: 2_000, from: 28_000 })
    expect(soundAt(music, 31_000)).toBe(1_000)
  })

  it('tells the tracks apart, in order and within the film', () => {
    const doc: StudioDoc = { ...film(), sounds: [createSoundClip('effect', pop, { start: 9_000 }), music, effect, createSoundClip('effect', pop, { start: 25_000 })] }
    expect(soundsOn(doc, 'effect').map(({ start }) => start)).toEqual([3_000, 9_000])
    expect(soundsOn(doc, 'music')).toEqual([music])
  })
})

describe('how loud it is', () => {
  it('comes and goes little by little', () => {
    const clip = { ...createSoundClip('music', song, { start: 1_000, length: 10_000 }), fadeIn: 2_000, fadeOut: 1_000 }
    expect(envelopeOf(clip, TOTAL)).toEqual([
      { at: 1_000, level: 0 },
      { at: 3_000, level: 1 },
      { at: 10_000, level: 1 },
      { at: 11_000, level: 0 },
    ])
    expect([0, 1_000, 2_000, 3_000, 9_000, 10_500, 11_000, 15_000].map((at) => levelAt(clip, TOTAL, at))).toEqual([0, 0, 0.5, 1, 1, 0.5, 0, 0])
  })

  it('fits both fades in what is heard of it', () => {
    const clip = { ...createSoundClip('music', song, { start: 19_000 }), fadeIn: 1_500, fadeOut: 500 }
    expect(envelopeOf(clip, TOTAL).map(({ at }) => at)).toEqual([19_000, 19_750, 19_750, 20_000])
  })

  it('is a quarter at half way of the slider', () => {
    expect(levelAt({ ...createSoundClip('effect', pop), volume: 50 }, TOTAL, 100)).toBe(0.25)
  })

  it('leaves out what is not to be heard', () => {
    const [music, effect] = [createSoundClip('music', song), createSoundClip('effect', pop)]
    const doc: StudioDoc = { ...film(), sounds: [music, effect] }
    expect(heardSounds(doc)).toEqual([music, effect])
    expect(heardSounds(silence(doc, 'music', true))).toEqual([effect])
    expect(heardSounds(patchSound(doc, effect.id, { hidden: true }))).toEqual([music])
    expect(heardSounds(patchSound(doc, music.id, { volume: 0 }))).toEqual([effect])
    expect(silence(silence(doc, 'music', true), 'music', false).silent).toEqual([])
    expect(silence(doc, 'music', false)).toBe(doc)
  })

  it('stays the same document when nothing changes', () => {
    const doc: StudioDoc = { ...film(), sounds: [createSoundClip('music', song)] }
    expect(patchSound(doc, doc.sounds[0].id, { volume: 100 })).toBe(doc)
    expect(patchSound(doc, 'nobody', { volume: 10 })).toBe(doc)
  })
})

describe('the sounds of the studio', () => {
  it('has each of them once, with a length', () => {
    const sounds = [...EFFECTS.flatMap(({ sounds }) => sounds.map(effectSound)), ...MUSIC.map(musicSound)]
    expect(new Set(sounds.map(({ id }) => id)).size).toBe(sounds.length)
    expect(sounds.every(({ duration, own }) => duration > 0 && !own)).toBe(true)
  })

  it('has music last a whole number of bars', () => {
    for (const piece of MUSIC) {
      expect(pieceLength(piece)).toBeCloseTo((piece.bars * 4 * 60_000) / piece.bpm, 3)
      expect(musicSound(piece).duration).toBe(pieceLength(piece))
    }
  })
})
