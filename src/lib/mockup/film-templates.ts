// Film templates: whole films ready made. Each one is a few shots cut to the
// beats of its music, built around the screenshots it is given: every one is
// seen in the device that suits it, by a camera that is told what to look at
// rather than where to go.

import { DEFAULT_ANIMATION, createMockupMotion, createMove, createTextClip, createTextMotion, toCentiseconds, type TransitionId } from './animation'
import { addressParts } from './browser'
import { findSize } from './catalog'
import { wholeAt } from './film'
import { EMPTY_MEDIA, MAX_SLOTS, createDoc, createSlide, type Slide, type SlotMedia, type StudioDoc } from './document'
import { readableOver } from './highlights'
import type { Placement } from './layouts'
import type { MockupMotionId, TextMotionId } from './motion'
import { analysePalette } from './palette'
import { mockupEm, perspectiveLength, placeDevices } from './render'
import { createSoundClip } from './sound'
import { MUSIC, musicSound, type MusicId } from './sounds'
import { DEFAULT_MOCKUP_STATE, settled, type MockupState } from './state'
import { createText, type TextStyle } from './text'

export type FilmCategoryId = 'promotion' | 'launch'

export const FILM_CATEGORIES: { id: FilmCategoryId; label: string }[] = [
  { id: 'promotion', label: 'Promoción de producto' },
  { id: 'launch', label: 'Lanzamientos con texto' },
]

/** What the camera has in the middle of the canvas, from how close and at what angle. */
export type View = {
  /** A point of the mockup, from its top left corner: 0 to 1 on each axis. */
  at: [x: number, y: number]
  zoom: number
  /** Degrees around each axis. */
  turn?: [x: number, y: number, z: number]
}

type Holder = 'window' | 'phone' | 'tablet'

/** A background made with the colours of the screenshot, or one of the catalogue for when it has none. */
type Backdrop = { magic: string; plain: string } | { brand: number; plain: string }

type Words = {
  lines: [content: string, style?: Partial<TextStyle>][]
  enter: TextMotionId
  /** Beats they take to come. */
  beats?: number
}

type Shot = {
  /** How long it is, in beats of the music. */
  beats: number
  look?: Partial<MockupState>
  backdrop?: Backdrop
  /** From where to where the camera goes meanwhile. Without it there is no mockup to look at. */
  camera?: [from: View, to: View]
  /** How the mockup comes, and the beats it takes. */
  enter?: [motion: MockupMotionId, beats: number]
  /** Three devices, one after the other. */
  trio?: boolean
  words?: Words
  /** How it gives way to the next one; by default, with a plain cut. */
  transition?: TransitionId
}

export type FilmTemplate = {
  id: string
  label: string
  category: FilmCategoryId
  sizeId: string
  music: MusicId
  /** What it was designed for: the device it has until there is a screenshot. */
  holder: Holder
  /** The moment that tells most about it, as a shot and a part of it. */
  poster: [shot: number, part: number]
  /** What every shot starts from. */
  base: Pick<Shot, 'look' | 'backdrop'>
  shots: Shot[]
}

const INK = '#18181b'
const WHITE = '#ffffff'
/** Stands for the address of the window in the last words. */
const ADDRESS = 'tudominio.com'
const CENTRED: View = { at: [0.5, 0.5], zoom: 100 }

/** Small print under a title. */
const note: Partial<TextStyle> = { weight: 500, size: 2.4, opacity: 70 }
/** Capitals above a title. */
const eyebrow: Partial<TextStyle> = { size: 1.8, uppercase: true, tracking: 0.08, opacity: 70 }
const inked = (style: Partial<TextStyle> = {}): Partial<TextStyle> => ({ ...style, fill: INK })

export const FILM_TEMPLATES: FilmTemplate[] = [
  // Product promotion: the camera does the talking.
  {
    id: 'tour',
    label: 'Recorrido',
    category: 'promotion',
    sizeId: '4:3',
    music: 'horizon',
    holder: 'window',
    poster: [0, 0.5],
    base: { look: { backgroundId: 'solid-2', sceneId: 'shadow', sceneShadowId: 'foliage', sceneOpacity: 26, shadowMode: 'spread', shadowOpacity: 45 } },
    shots: [
      { beats: 7, camera: [{ at: [0.33, 0.33], zoom: 150, turn: [10, -18, 4] }, { at: [0.4, 0.4], zoom: 166, turn: [5, -10, 2] }] },
      { beats: 6, camera: [{ at: [0.3, 0.36], zoom: 225, turn: [30, 12, -24] }, { at: [0.6, 0.42], zoom: 225, turn: [30, 12, -24] }] },
      { beats: 6, camera: [{ at: [0.72, 0.68], zoom: 185, turn: [42, 0, 34] }, { at: [0.62, 0.52], zoom: 172, turn: [38, 0, 30] }] },
      { beats: 5, words: { lines: [['Pruébalo hoy', inked({ size: 7 })], [ADDRESS, inked({ ...note, size: 2.8 })]], enter: 'focus' } },
    ],
  },
  {
    id: 'dusk',
    label: 'En penumbra',
    category: 'promotion',
    sizeId: '3:2',
    music: 'orbit',
    holder: 'window',
    poster: [0, 0.35],
    base: { backdrop: { magic: 'magic-aurora-10', plain: 'cosmic-5' }, look: { shadowMode: 'spread', shadowOpacity: 70, lightIntensity: 35, lightAngle: 120, vignette: 45 } },
    shots: [
      { beats: 7, camera: [{ at: [0.36, 0.3], zoom: 185, turn: [36, -20, 18] }, { at: [0.46, 0.42], zoom: 200, turn: [28, -12, 10] }], transition: 'blink' },
      { beats: 7, camera: [{ at: [0.7, 0.58], zoom: 215, turn: [34, 20, -16] }, { at: [0.56, 0.52], zoom: 185, turn: [24, 12, -9] }], transition: 'blink' },
      { beats: 7, camera: [{ at: [0.5, 0.5], zoom: 122, turn: [14, 0, 0] }, CENTRED] },
    ],
  },
  {
    id: 'trio',
    label: 'Tres pantallas',
    category: 'promotion',
    sizeId: '4:5',
    music: 'studio',
    holder: 'phone',
    poster: [0, 0.8],
    base: { backdrop: { magic: 'magic-aurora-13', plain: 'gradient-9' }, look: { shadowMode: 'spread', shadowOpacity: 40 } },
    shots: [
      { beats: 7, trio: true, enter: ['rise', 3], camera: [CENTRED, { at: [0.5, 0.5], zoom: 112, turn: [6, -14, 0] }] },
      { beats: 5, camera: [{ at: [0.5, 0.3], zoom: 220, turn: [18, 24, -10] }, { at: [0.5, 0.46], zoom: 205, turn: [12, 14, -6] }] },
    ],
  },

  // Launches: words first, and the product right after them.
  {
    id: 'launch',
    label: 'Lanzamiento',
    category: 'launch',
    sizeId: '16:9',
    music: 'drive',
    holder: 'window',
    poster: [1, 0.75],
    base: { backdrop: { magic: 'magic-aurora-9', plain: 'cosmic-2' }, look: { shadowMode: 'spread', shadowOpacity: 55 } },
    shots: [
      { beats: 4, words: { lines: [['Presentamos', eyebrow], ['Tu producto', { size: 9 }]], enter: 'rise', beats: 2 }, transition: 'zoom' },
      { beats: 8, enter: ['bottom', 3], camera: [CENTRED, { at: [0.5, 0.5], zoom: 110, turn: [4, -10, 1] }] },
      { beats: 8, camera: [{ at: [0.32, 0.32], zoom: 205, turn: [24, -18, 12] }, { at: [0.5, 0.4], zoom: 205, turn: [18, -10, 7] }], transition: 'zoom' },
      { beats: 6, words: { lines: [['Disponible hoy', { size: 8 }], [ADDRESS, note]], enter: 'letters-rise', beats: 2 } },
    ],
  },
  {
    id: 'headlines',
    label: 'Titulares',
    category: 'launch',
    sizeId: '1:1',
    music: 'pulse',
    holder: 'phone',
    poster: [3, 0.6],
    base: { look: { shadowMode: 'spread', shadowOpacity: 45 } },
    shots: [
      { beats: 2, backdrop: { brand: 0, plain: '#7b2eff' }, words: { lines: [['Rápido.', { fontId: 'geist', size: 16 }]], enter: 'zoom-out', beats: 1 } },
      { beats: 2, backdrop: { brand: -1, plain: '#0a0a0a' }, words: { lines: [['Claro.', { fontId: 'geist', size: 16 }]], enter: 'zoom-out', beats: 1 } },
      { beats: 2, backdrop: { brand: 1, plain: '#ff5a36' }, words: { lines: [['Tuyo.', { fontId: 'geist', size: 16 }]], enter: 'zoom-out', beats: 1 }, transition: 'flash' },
      { beats: 8, backdrop: { magic: 'magic-mesh-0', plain: 'gradient-sunset' }, enter: ['pop', 2], camera: [CENTRED, { at: [0.5, 0.5], zoom: 116, turn: [8, -16, 4] }] },
      { beats: 4, backdrop: { brand: 0, plain: '#7b2eff' }, words: { lines: [['Tu producto', { fontId: 'geist', size: 12 }], [ADDRESS, { ...note, size: 3.8 }]], enter: 'rise', beats: 2 } },
    ],
  },
  {
    id: 'story',
    label: 'Historia',
    category: 'launch',
    sizeId: '9:16',
    music: 'summer',
    holder: 'phone',
    poster: [0, 0.7],
    base: { backdrop: { magic: 'magic-aurora-11', plain: 'gradient-sunset' }, look: { shadowMode: 'spread', shadowOpacity: 45, textPosition: 'top' } },
    shots: [
      { beats: 6, enter: ['bottom', 3], camera: [{ at: [0.5, 0.5], zoom: 92 }, CENTRED], words: { lines: [['Así de fácil', { size: 9 }]], enter: 'cascade', beats: 2 } },
      { beats: 5, camera: [{ at: [0.5, 0.24], zoom: 210, turn: [16, 18, -8] }, { at: [0.5, 0.56], zoom: 210, turn: [16, 18, -8] }] },
      { beats: 5, camera: [{ at: [0.5, 0.6], zoom: 175, turn: [30, -10, 16] }, { at: [0.5, 0.45], zoom: 150, turn: [20, -6, 10] }], transition: 'left' },
      { beats: 5, words: { lines: [['Pruébalo gratis', { size: 9 }], [ADDRESS, { ...note, size: 3.6 }]], enter: 'pop', beats: 2 } },
    ],
  },
]

// ─── The device ─────────────────────────────────────────────────────────────

type Device = Pick<MockupState, 'deviceId' | 'variantId'> & {
  /** Composition of three of them, and how much closer it is seen: wide ones would be tiny if they had to fit. */
  trio: { id: string; closer: number }
}

const HOLDERS: Record<Holder, Device> = {
  window: { deviceId: 'browser', variantId: 'safari-dark', trio: { id: 'trio-cascade', closer: 1.7 } },
  phone: { deviceId: 'iphone-18-pro', variantId: 'black', trio: { id: 'phone-fan', closer: 1 } },
  tablet: { deviceId: 'ipad-pro-13', variantId: 'black', trio: { id: 'tablet-fan', closer: 1 } },
}

/** Shapes, as width / height, of what is not seen in a window. What is even taller than a phone is a whole page, and that is. */
const TALL = { page: 0.38, phone: 0.62, tablet: 0.85 }
/** Those that a window can take without looking like something else. */
const WINDOW = { min: 1.2, max: 2.1 }

export function holderFor(aspect: number | null, usual: Holder = 'window'): Holder {
  if (aspect === null) return usual
  if (aspect < TALL.page || aspect > TALL.tablet) return 'window'
  return aspect < TALL.phone ? 'phone' : 'tablet'
}

function deviceOf(holder: Holder, { aspect, palette }: SlotMedia): Pick<MockupState, 'deviceId' | 'variantId' | 'windowRatio'> {
  const { deviceId, variantId } = HOLDERS[holder]
  if (holder !== 'window') return { deviceId, variantId, windowRatio: DEFAULT_MOCKUP_STATE.windowRatio }
  const fits = aspect !== null && aspect >= WINDOW.min && aspect <= WINDOW.max
  // The bar goes with the page.
  return { deviceId, variantId: analysePalette(palette).tone === 'light' ? 'safari-light' : variantId, windowRatio: fits ? 'auto' : '16:9' }
}

// ─── The camera ─────────────────────────────────────────────────────────────

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Where the mockup of a slide has to be for the camera to have a point of it in the middle. */
export function placementFor(state: MockupState, aspects: (number | null)[], { at: [x, y], zoom, turn: [rotateX, rotateY, rotateZ] = [0, 0, 0] }: View): Placement {
  const { width, height } = placeDevices(state, aspects)
  const size = zoom / 100
  // The point, from the middle of the mockup, turned as the browser does it: first around Z, last around X.
  const [px, py] = [(x - 0.5) * width * size, (y - 0.5) * height * size]
  const [a, b, c] = [rotateX, rotateY, rotateZ].map(radians)
  const flat = { x: px * Math.cos(c) - py * Math.sin(c), y: px * Math.sin(c) + py * Math.cos(c) }
  const depth = -flat.x * Math.sin(b)
  const turned = { x: flat.x * Math.cos(b), y: flat.y * Math.cos(a) - depth * Math.sin(a), z: flat.y * Math.sin(a) + depth * Math.cos(a) }
  const distance = perspectiveLength(state.perspective, mockupEm(width * size, width / height))
  const closer = distance === null ? 1 : distance / (distance - turned.z)
  return { zoom, rotateX, rotateY, rotateZ, offsetX: -turned.x * closer, offsetY: -turned.y * closer * (state.width / state.height) }
}

// ─── The film ───────────────────────────────────────────────────────────────

export type FilmSource = {
  /** Screenshots and videos to be shown; the shots take turns with them. */
  shots: SlotMedia[]
  /** Address of the windows, that the last words tell too. */
  url?: string
  /** Size of the film; by default, the one it was designed for. */
  size?: Pick<MockupState, 'sizeId' | 'width' | 'height'>
}

function backdropPatch(backdrop: Backdrop, palette: string[]): Partial<MockupState> {
  const { brand } = analysePalette(palette)
  if ('magic' in backdrop) return { backgroundId: palette.length > 0 ? backdrop.magic : backdrop.plain }
  // A black-and-white screenshot has no colours of its own to lend, and below zero none is wanted.
  const own = backdrop.brand < 0 ? undefined : (brand[backdrop.brand] ?? brand[0])
  return { backgroundId: 'color', customColor: own ?? backdrop.plain }
}

/** A video goes on where the shot before left it, as long as there is enough of it. */
function continued(media: SlotMedia, seen: number, length: number): SlotMedia {
  const { video } = media
  if (!video) return media
  const spare = Math.max(0, video.to - video.from - length * video.speed)
  return { ...media, video: { ...video, start: 0, from: video.from + Math.min(seen * video.speed, spare) } }
}

/** Length of one beat of a piece, in ms. */
const beatOf = (id: MusicId) => 60_000 / MUSIC.find((piece) => piece.id === id)!.bpm

/** The slides of a film. */
export function filmSlides(template: FilmTemplate, { shots: given, url = '', size }: FilmSource): Slide[] {
  const { sizeId, width, height } = size ?? { ...findSize(template.sizeId)!, sizeId: template.sizeId }
  const beat = beatOf(template.music)
  const palette = given[0]?.palette ?? []
  const host = addressParts(url).host
  let beats = 0
  /** Shots with a mockup so far. */
  let turns = 0
  /** For how long each screenshot has been seen. */
  const seen = new Map<SlotMedia, number>()

  return template.shots.map((shot) => {
    // Rounded from the start of the film, so that the cuts never drift away from the beat.
    const start = toCentiseconds(beats * beat)
    const duration = toCentiseconds((beats += shot.beats) * beat) - start

    const lead = shot.camera && given.length > 0 ? given[turns++ % given.length] : EMPTY_MEDIA
    const holder = holderFor(lead.aspect, template.holder)
    // A group is of devices of the same kind.
    const alike = [lead, ...given.filter((other) => other !== lead && holderFor(other.aspect) === holder)]
    const count = shot.trio ? 3 : 1
    const { trio } = HOLDERS[holder]
    const media = Array.from({ length: MAX_SLOTS }, (_, i) => (i < count ? alike[i % alike.length] : EMPTY_MEDIA)).map((m) => continued(m, seen.get(m) ?? 0, duration))
    for (const m of alike.slice(0, count)) seen.set(m, (seen.get(m) ?? 0) + duration)

    const backdrop = shot.backdrop ?? template.base.backdrop
    const behind = backdrop && backdropPatch(backdrop, palette)
    const fill = behind?.customColor ? readableOver(behind.customColor, WHITE) : WHITE
    const designed: MockupState = {
      ...DEFAULT_MOCKUP_STATE,
      ...deviceOf(holder, lead),
      ...template.base.look,
      ...shot.look,
      ...behind,
      sizeId,
      width,
      height,
      windowUrl: url,
      count,
      arrangementId: shot.trio ? trio.id : '',
      hasMockup: shot.camera !== undefined,
      texts: (shot.words?.lines ?? []).map(([content, style]) => createText(content === ADDRESS && host ? host : content, { fill, ...style })),
    }
    const aspects = media.map((m) => m.aspect)
    const [from, to] = (shot.camera ?? []).map((view) => placementFor(designed, aspects, shot.trio ? { ...view, zoom: view.zoom * trio.closer } : view))
    const state = settled({ ...designed, ...from })

    const enter = shot.enter ? { ...createMockupMotion(shot.enter[0]), duration: toCentiseconds(shot.enter[1] * beat), ...(shot.trio && { by: 'device' as const }) } : null
    const span = { start: enter?.duration ?? 0, end: duration }
    const clip = shot.words ? { ...createTextClip({ start: 0, end: duration }), enter: { ...createTextMotion(shot.words.enter), duration: toCentiseconds((shot.words.beats ?? 1) * beat) } } : null
    return {
      ...createSlide(state),
      media,
      // All of the film is painted with the colours of its first screenshot.
      customPalette: palette.length > 0 ? palette : null,
      animation: {
        ...DEFAULT_ANIMATION,
        duration,
        transition: shot.transition ? { id: shot.transition, duration: 600 } : null,
        enter,
        // Set off gently after coming, and already under way after a cut.
        moves: to ? [{ ...createMove({ ...to, home: to }, span), fitted: true, curve: enter ? 'glide' : 'linear' }] : [],
        texts: clip ? [clip] : [],
        held: clip?.id ?? null,
      },
    }
  })
}

/** A document with the film of a template, and its music. */
export function createFilm(template: FilmTemplate, source: FilmSource): StudioDoc {
  const slides = filmSlides(template, source)
  const music = MUSIC.find(({ id }) => id === template.music)!
  return { ...createDoc(slides[0]), slides, animated: true, sounds: [createSoundClip('music', musicSound(music))] }
}

/** The first moment of a slide in which all that comes has come, in ms. */
export const settledAt = ({ animation: { enter, texts, duration } }: Slide): number => Math.min(duration - 1, Math.max(enter?.duration ?? 0, ...texts.map(wholeAt)))

/** The moment of a film that tells most about its template, in ms. */
export function posterOf({ poster: [shot, part] }: FilmTemplate, slides: Slide[]): number {
  const before = slides.slice(0, shot).reduce((sum, { animation }) => sum + animation.duration, 0)
  return before + slides[shot].animation.duration * part
}
