import { describe, it, expect } from 'vitest'
import {
  BACKGROUNDS,
  DEFAULT_MOCKUP_STATE,
  DEVICES,
  EMPTY_MEDIA,
  FILM_CATEGORIES,
  FILM_TEMPLATES,
  MUSIC,
  SAMPLES,
  SHADOW_SCENES,
  STILL,
  arrivalOf,
  buildMagicBackgrounds,
  createFilm,
  createFootage,
  currentArrangement,
  filmLength,
  filmSlides,
  findSize,
  holderFor,
  mockupEm,
  perspectiveLength,
  placeDevices,
  placementFor,
  poseAt,
  posterOf,
  settledAt,
  type FilmTemplate,
  type MockupState,
  type SlotMedia,
  type View,
} from '../mockup'

const PALETTE = ['#ffffff', '#6d28d9', '#22c1a4', '#111827']
const shotOf = (id: string, aspect = 1.6, patch: Partial<SlotMedia> = {}): SlotMedia => ({ ...EMPTY_MEDIA, id, image: `data:${id}`, aspect, palette: PALETTE, ...patch })
const film = (id: string): FilmTemplate => FILM_TEMPLATES.find((template) => template.id === id)!
const idsOf = (slides: ReturnType<typeof filmSlides>) => slides.map(({ media }) => media.map((m) => m.id ?? '').join(''))
/** What each template is made with: nothing, a page, an app, a whole page and something square. */
const SOURCES = [[], [shotOf('a')], [shotOf('a', 0.46)], [shotOf('a', 0.2)], [shotOf('a', 0.75)]]

describe('film templates', () => {
  it('fills every category with unique templates', () => {
    expect(new Set(FILM_TEMPLATES.map((t) => t.id)).size).toBe(FILM_TEMPLATES.length)
    for (const { id } of FILM_CATEGORIES) expect(FILM_TEMPLATES.filter((t) => t.category === id).length).toBeGreaterThanOrEqual(2)
  })

  // Ids are plain strings, so a typo would only be seen as something missing.
  it('only references sizes, devices, backgrounds, scenes and arrangements that exist', () => {
    const backgrounds = new Set(['color', ...[...BACKGROUNDS, ...buildMagicBackgrounds(PALETTE)].map((b) => b.id)])
    for (const template of FILM_TEMPLATES) {
      expect(findSize(template.sizeId), template.id).toBeDefined()
      for (const shots of SOURCES) {
        for (const { state } of filmSlides(template, { shots })) {
          expect(backgrounds, template.id).toContain(state.backgroundId)
          expect(DEVICES.find((d) => d.id === state.deviceId)?.variants.map((v) => v.id)).toContain(state.variantId)
          if (state.sceneId === 'shadow') expect(SHADOW_SCENES.map((s) => s.id)).toContain(state.sceneShadowId)
          expect(currentArrangement(state)?.id ?? '').toBe(state.arrangementId)
        }
      }
    }
  })

  it('cuts to the beat of its music, without drifting away from it', () => {
    for (const template of FILM_TEMPLATES) {
      const beat = 60_000 / MUSIC.find((m) => m.id === template.music)!.bpm
      let [time, beats] = [0, 0]
      filmSlides(template, { shots: [] }).forEach(({ animation }, i) => {
        time += animation.duration
        beats += template.shots[i].beats
        expect(Math.abs(time - beats * beat)).toBeLessThanOrEqual(5)
      })
    }
  })

  it('lets the mockup come before the camera moves', () => {
    for (const template of FILM_TEMPLATES) {
      for (const { animation } of filmSlides(template, { shots: [shotOf('a')] })) {
        const [move] = animation.moves
        if (!move) continue
        expect(move.start).toBe(animation.enter?.duration ?? 0)
        expect(move.end).toBe(animation.duration)
        expect(arrivalOf(move)).toBe(animation.duration - 1)
      }
    }
  })
})

describe('the device of a film', () => {
  it('is the one that suits the shape of the screenshot', () => {
    expect(holderFor(16 / 9)).toBe('window')
    expect(holderFor(1)).toBe('window')
    expect(holderFor(0.75)).toBe('tablet')
    expect(holderFor(0.46)).toBe('phone')
    // Whole pages scroll in a window; a phone would crop most of them.
    expect(holderFor(0.2)).toBe('window')
    expect(holderFor(null, 'phone')).toBe('phone')
  })

  it('has the shape of the page, unless no window would have it', () => {
    const [first] = filmSlides(film('dusk'), { shots: [shotOf('a')] })
    expect(first.state).toMatchObject({ deviceId: 'browser', variantId: 'safari-light', windowRatio: 'auto' })
    expect(filmSlides(film('dusk'), { shots: [shotOf('a', 0.2)] })[0].state.windowRatio).toBe('16:9')
    expect(filmSlides(film('dusk'), { shots: [shotOf('a', 1.6, { palette: ['#0b0b0f', '#6d28d9'] })] })[0].state.variantId).toBe('safari-dark')
  })
})

describe('the camera of a film', () => {
  /** Where the browser paints a point of the mockup, from the middle of the canvas and in % of its width. */
  function painted(state: MockupState, aspects: (number | null)[], [x, y]: View['at']): [number, number] {
    const { width, height } = placeDevices(state, aspects)
    const size = state.zoom / 100
    const [a, b, c] = [state.rotateX, state.rotateY, state.rotateZ].map((degrees) => (degrees * Math.PI) / 180)
    const turns = [
      [[Math.cos(c), -Math.sin(c), 0], [Math.sin(c), Math.cos(c), 0], [0, 0, 1]],
      [[Math.cos(b), 0, Math.sin(b)], [0, 1, 0], [-Math.sin(b), 0, Math.cos(b)]],
      [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]],
    ]
    const [px, py, pz] = turns.reduce<number[]>((point, turn) => turn.map((row) => row.reduce((sum, value, i) => sum + value * point[i], 0)), [(x - 0.5) * width * size, (y - 0.5) * height * size, 0])
    const distance = perspectiveLength(state.perspective, mockupEm(width * size, width / height))
    const closer = distance === null ? 1 : distance / (distance - pz)
    return [state.offsetX + px * closer, (state.offsetY * state.height) / state.width + py * closer]
  }

  const VIEWS: View[] = [
    { at: [0.5, 0.5], zoom: 100 },
    { at: [0.2, 0.8], zoom: 150 },
    { at: [0.3, 0.36], zoom: 225, turn: [30, 12, -24] },
    { at: [0.9, 0.1], zoom: 180, turn: [-20, 40, 60] },
  ]

  it('has what it is told to look at in the middle of the canvas', () => {
    for (const patch of [{ deviceId: 'browser', width: 1920, height: 1080 }, { deviceId: 'iphone-18-pro', width: 1080, height: 1920 }, { deviceId: 'browser', width: 1080, height: 1080, perspective: 0 }]) {
      const state = { ...DEFAULT_MOCKUP_STATE, ...patch }
      for (const view of VIEWS) {
        const [x, y] = painted({ ...state, ...placementFor(state, [1.6], view) }, [1.6], view.at)
        expect(x).toBeCloseTo(0, 6)
        expect(y).toBeCloseTo(0, 6)
      }
    }
  })

  it('goes from one view to the other in each shot', () => {
    const [first] = filmSlides(film('dusk'), { shots: [shotOf('a')] })
    const [from, to] = film('dusk').shots[0].camera!
    const { zoom, offsetX, offsetY, rotateX, rotateY, rotateZ } = first.animation.moves[0]
    const aspects = first.media.map((m) => m.aspect)
    expect(painted(first.state, aspects, from.at).every((v) => Math.abs(v) < 1e-6)).toBe(true)
    expect(painted({ ...first.state, zoom, offsetX, offsetY, rotateX, rotateY, rotateZ }, aspects, to.at).every((v) => Math.abs(v) < 1e-6)).toBe(true)
  })
})

describe('the screenshots of a film', () => {
  it('take turns, only where there is a mockup', () => {
    const shots = [shotOf('a'), shotOf('b'), shotOf('c')]
    expect(idsOf(filmSlides(film('tour'), { shots }))).toEqual(['a', 'b', 'c', ''])
    expect(idsOf(filmSlides(film('launch'), { shots }))).toEqual(['', 'a', 'b', ''])
    expect(idsOf(filmSlides(film('tour'), { shots: shots.slice(0, 2) }))).toEqual(['a', 'b', 'a', ''])
  })

  it('go together only with those of their kind', () => {
    const shots = [shotOf('a'), shotOf('p', 0.46), shotOf('b')]
    expect(idsOf(filmSlides(film('trio'), { shots }))).toEqual(['aba', 'p'])
    expect(filmSlides(film('trio'), { shots }).map(({ state }) => [state.count, state.deviceId])).toEqual([[3, 'browser'], [1, 'iphone-18-pro']])
  })

  it('lend their colours to all of it, or leave those of the template', () => {
    const slides = filmSlides(film('headlines'), { shots: [shotOf('a')] })
    expect(slides.every(({ customPalette }) => customPalette === PALETTE)).toBe(true)
    expect(slides[0].state).toMatchObject({ backgroundId: 'color', customColor: '#6d28d9' })
    const own = filmSlides(film('headlines'), { shots: [] })
    expect(own.every(({ customPalette }) => customPalette === null)).toBe(true)
    expect(own[0].state.customColor).toBe('#7b2eff')
    // Black and white ones have none to lend.
    expect(filmSlides(film('headlines'), { shots: [shotOf('a', 1.6, { palette: ['#ffffff', '#222222'] })] })[0].state.customColor).toBe('#7b2eff')
  })

  it('go on where they were left when they are videos', () => {
    const video = (duration: number, speed = 1) => shotOf('v', 1.6, { video: { ...createFootage('file', { duration, width: 1600, height: 1000, sound: null }), speed } })
    const seen = (media: SlotMedia) => filmSlides(film('tour'), { shots: [media] }).slice(0, 3)
    const [a, b] = seen(video(60_000)).map(({ animation }) => animation.duration)
    expect(seen(video(60_000)).map(({ media }) => media[0].video!.from)).toEqual([0, a, a + b])
    expect(seen(video(60_000, 2)).map(({ media }) => media[0].video!.from)).toEqual([0, 2 * a, 2 * (a + b)])
    // With too little of it, it starts again.
    expect(seen(video(1_000)).map(({ media }) => media[0].video!.from)).toEqual([0, 0, 0])
  })

  it('are something made up until there is any', () => {
    for (const { image, aspect, palette } of Object.values(SAMPLES)) {
      expect(image).toMatch(/^data:image\/svg/)
      expect(palette.length).toBeGreaterThan(2)
      expect(aspect).toBeGreaterThan(0)
    }
    expect(holderFor(SAMPLES.window.aspect)).toBe('window')
    expect(holderFor(SAMPLES.phone.aspect)).toBe('phone')
  })
})

describe('a film', () => {
  const wordsOf = (slides: ReturnType<typeof filmSlides>) => slides.flatMap(({ state }) => state.texts.map((t) => t.content))

  it('tells the address of the window', () => {
    const last = (url?: string) => wordsOf(filmSlides(film('tour'), { shots: [], url })).at(-1)
    expect(last('https://www.ejemplo.es/precios')).toContain('ejemplo.es')
    expect(last()).toBe('tudominio.com')
  })

  it('is as large as it is told to be', () => {
    const size = { sizeId: '9:16', width: 1080, height: 1920 }
    expect(filmSlides(film('launch'), { shots: [], size }).every(({ state }) => state.sizeId === '9:16' && state.width === 1080 && state.height === 1920)).toBe(true)
    expect(filmSlides(film('launch'), { shots: [] })[0].state).toMatchObject({ sizeId: '16:9' })
  })

  it('comes as an animated document with its music', () => {
    const doc = createFilm(film('story'), { shots: [shotOf('a', 0.46)] })
    expect(doc.animated).toBe(true)
    expect(doc.activeId).toBe(doc.slides[0].id)
    expect(new Set(doc.slides.map((s) => s.id)).size).toBe(film('story').shots.length)
    expect(doc.sounds).toHaveLength(1)
    expect(doc.sounds[0]).toMatchObject({ kind: 'music', start: 0, length: null, sound: { id: 'summer' } })
  })

  it('knows when everything of a slide is in sight', () => {
    for (const template of FILM_TEMPLATES) {
      const slides = filmSlides(template, { shots: [shotOf('a')] })
      slides.forEach((slide, i) => {
        const at = settledAt(slide)
        expect(at).toBeLessThan(slide.animation.duration)
        const { look, seats } = poseAt(slides, i, at)
        for (const { opacity, blur } of [look, ...seats.map((seat) => seat.look)]) expect([opacity, blur]).toEqual([STILL.opacity, STILL.blur])
      })
      const poster = posterOf(template, slides)
      expect(poster).toBeGreaterThan(0)
      expect(poster).toBeLessThan(filmLength({ slides }))
    }
  })
})
