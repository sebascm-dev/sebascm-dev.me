// The document: an ordered list of slides, each with its own look and media.
// Pure functions over immutable data, so the undo history can hold whole
// documents and share everything that did not change.

import { DEFAULT_ANIMATION, lasting, patchSlide, renewed, reviveAnimation, type SlideAnimation } from './animation'
import { migrateWindowId } from './browser'
import { findDevice, type DeviceKind } from './catalog'
import { isStill } from './film'
import { playedSpan, type Footage } from './footage'
import type { Framing } from './framing'
import { migrateMagicId } from './magic-backgrounds'
import { placementOf } from './layouts'
import type { SoundClip, SoundKind } from './sound'
import { DEFAULT_MOCKUP_STATE, GAP_RANGE, applyCombo, deviceForSlot, removeSlotDevice, resizePatch, type DeviceCombo, type DeviceRef, type MockupState } from './state'
import { createId, createText, reviveText } from './text'

/** Most devices a slide can hold, and therefore media slots it needs. */
export const MAX_SLOTS = 4
export const MAX_SLIDES = 20

export type SlotMedia = {
  /** The one it has in the library of screenshots, if it is there. */
  id?: string
  /** Data URL of the screenshot at full size; of a video, its first frame. */
  image: string | null
  /** Reduced copy for thumbnails and previews. */
  thumb: string | null
  /** Width / height. */
  aspect: number | null
  /** Dominant colours, most common first. */
  palette: string[]
  /** Part of it to show; without one, it fills the screen from its top. */
  framing?: Framing
  /** What moves in it, when it is a video. */
  video?: Footage
}

export type Slide = {
  id: string
  state: MockupState
  media: SlotMedia[]
  /** Data URL of the custom background, if any. */
  backgroundImage: string | null
  /** Palette corrected by hand; null uses the one read from the screenshot. */
  customPalette: string[] | null
  /** Device whose screenshot lends its colours to Magic. */
  paletteSlot: number
  /** What moves in it, once the document is animated. */
  animation: SlideAnimation
}

export type StudioDoc = {
  id: string
  slides: Slide[]
  activeId: string
  /** Whether it is a film rather than some pictures. */
  animated: boolean
  /** What is heard in it, and the tracks that are not to be. */
  sounds: SoundClip[]
  silent: SoundKind[]
}

export const EMPTY_MEDIA: SlotMedia = { image: null, thumb: null, aspect: null, palette: [] }

export type SlideKind = 'mockup' | 'text' | 'both'

export function createSlide(state: MockupState = DEFAULT_MOCKUP_STATE): Slide {
  return {
    id: createId('slide'),
    state,
    media: Array.from({ length: MAX_SLOTS }, () => EMPTY_MEDIA),
    backgroundImage: null,
    customPalette: null,
    paletteSlot: 0,
    animation: DEFAULT_ANIMATION,
  }
}

export function createDoc(slide: Slide = createSlide()): StudioDoc {
  return { id: createId('doc'), slides: [slide], activeId: slide.id, animated: false, sounds: [], silent: [] }
}

export function getActiveSlide(doc: StudioDoc): Slide {
  return doc.slides.find((s) => s.id === doc.activeId) ?? doc.slides[0]
}

/** A new slide continues the look of the current one: same canvas and backdrop. */
export function slideOfKind(kind: SlideKind, from: MockupState): MockupState {
  const base: MockupState = {
    ...DEFAULT_MOCKUP_STATE,
    sizeId: from.sizeId,
    width: from.width,
    height: from.height,
    backgroundId: from.backgroundId === 'image' || from.backgroundId.startsWith('magic-') ? DEFAULT_MOCKUP_STATE.backgroundId : from.backgroundId,
    customColor: from.customColor,
    customGradient: from.customGradient,
    exportFormat: from.exportFormat,
    exportScale: from.exportScale,
  }
  if (kind === 'mockup') return base
  return { ...base, hasMockup: kind === 'both', texts: [createText('Tu título aquí')] }
}

/** Inserts some slides after the active one, as many as there is room for, and selects the first. */
export function insertSlides(doc: StudioDoc, slides: Slide[]): StudioDoc {
  const fitting = slides.slice(0, Math.max(0, MAX_SLIDES - doc.slides.length))
  if (fitting.length === 0) return doc
  const at = doc.slides.findIndex((s) => s.id === doc.activeId) + 1
  return { ...doc, slides: [...doc.slides.slice(0, at), ...fitting, ...doc.slides.slice(at)], activeId: fitting[0].id }
}

export const insertSlide = (doc: StudioDoc, slide: Slide): StudioDoc => insertSlides(doc, [slide])

export function duplicateSlide(doc: StudioDoc, id: string): StudioDoc {
  const source = doc.slides.find((s) => s.id === id)
  if (!source) return doc
  return insertSlide({ ...doc, activeId: id }, { ...source, id: createId('slide'), animation: renewed(source.animation) })
}

/** The last slide cannot be removed: it is replaced by an empty one. */
export function removeSlide(doc: StudioDoc, id: string): StudioDoc {
  const index = doc.slides.findIndex((s) => s.id === id)
  if (index === -1) return doc
  if (doc.slides.length === 1) {
    const slide = createSlide()
    return { ...doc, slides: [slide], activeId: slide.id }
  }
  const slides = doc.slides.filter((s) => s.id !== id)
  const activeId = doc.activeId === id ? slides[Math.min(index, slides.length - 1)].id : doc.activeId
  return { ...doc, slides, activeId }
}

/** Puts the slides in the order of `ids`; unknown or missing ids change nothing. */
export function reorderSlides(doc: StudioDoc, ids: string[]): StudioDoc {
  const slides = ids.map((id) => doc.slides.find((s) => s.id === id)).filter((s) => s !== undefined)
  if (slides.length !== doc.slides.length || slides.every((s, i) => s === doc.slides[i])) return doc
  return { ...doc, slides }
}

export function selectSlide(doc: StudioDoc, id: string): StudioDoc {
  return doc.activeId === id || !doc.slides.some((s) => s.id === id) ? doc : { ...doc, activeId: id }
}

/** Applies `change` to the active slide; returning the same slide changes nothing. */
export function updateActiveSlide(doc: StudioDoc, change: (slide: Slide) => Slide): StudioDoc {
  const current = getActiveSlide(doc)
  const next = change(current)
  if (next === current) return doc
  return { ...doc, slides: doc.slides.map((s) => (s === current ? next : s)) }
}

/** Gives a size to the slide in hand or, when they make a film, to all of them: it only has one. */
export function resizeDoc(doc: StudioDoc, size: Pick<MockupState, 'sizeId' | 'width' | 'height'>): StudioDoc {
  const resized = (slide: Slide) => patchSlide(slide, resizePatch(slide.state, size))
  if (!doc.animated) return updateActiveSlide(doc, resized)
  const slides = doc.slides.map(resized)
  return slides.every((slide, i) => slide === doc.slides[i]) ? doc : { ...doc, slides }
}

/** The videos that a slide has in sight. */
const videosOf = ({ state, media }: Slide): Footage[] => (state.hasMockup ? media.slice(0, state.count).flatMap(({ video }) => video ?? []) : [])

/** When the last of its videos is over, counted from the start of the slide. */
const lastFrameOf = (slide: Slide) => Math.ceil(Math.max(0, ...videosOf(slide).map((video) => playedSpan(video).end)) / 10) * 10

/** What is left of the videos of a slide when it is over, in ms. */
export const overrun = (slide: Slide): number => Math.max(0, lastFrameOf(slide) - slide.animation.duration)

/** Whether there is some video in it: it can only be a film. */
export const hasVideo = (doc: StudioDoc): boolean => doc.slides.some((slide) => videosOf(slide).length > 0)

/** Makes a film out of the slides, or goes back to pictures. These keep all that moved in them, for when it is wanted again. */
export function setAnimated(doc: StudioDoc, animated: boolean): StudioDoc {
  if (doc.animated === animated || (!animated && hasVideo(doc))) return doc
  return resizeDoc({ ...doc, animated }, getActiveSlide(doc).state)
}

/**
 * Swaps the devices of a slide for those of a combo. What the slide already had
 * keeps its model, its finish and its screenshot in the seat of its kind; any
 * other screenshot fills the seats left.
 */
export function comboSlide(slide: Slide, combo: DeviceCombo): Slide {
  const own = Array.from({ length: slide.state.count }, (_, i) => ({ device: deviceForSlot(slide.state, i), media: slide.media[i] }))
  const seats = combo.devices.map((device) => {
    const at = own.findIndex((o) => deviceRole(o.device) === deviceRole(device))
    return at === -1 ? { device, media: null } : own.splice(at, 1)[0]
  })
  const spare = own.map((o) => o.media).filter((m) => m.image)
  const media = seats.map((seat) => seat.media ?? spare.shift() ?? EMPTY_MEDIA)
  return {
    ...slide,
    state: applyCombo(slide.state, { devices: seats.map((seat) => seat.device) }),
    media: Array.from({ length: MAX_SLOTS }, (_, i) => media[i] ?? EMPTY_MEDIA),
    paletteSlot: Math.max(0, media.indexOf(slide.media[slide.paletteSlot])),
  }
}
/** Part a device plays in a combo: an open foldable is one more phone. */
export function deviceRole({ deviceId }: DeviceRef): DeviceKind {
  const { kind } = findDevice(deviceId)
  return kind === 'fold' ? 'phone' : kind
}

/** Whether a slide holds the devices of a combo, whatever their models. */
export function isCombo(state: MockupState, combo: DeviceCombo): boolean {
  const roles = (devices: DeviceRef[]) => devices.map(deviceRole).sort().join()
  return roles(Array.from({ length: state.count }, (_, i) => deviceForSlot(state, i))) === roles(combo.devices)
}

/** Takes a device and its screenshot out of a group. */
export function removeDevice(slide: Slide, slot: number): Slide {
  const media = [...slide.media.filter((_, i) => i !== slot), EMPTY_MEDIA]
  return { ...slide, state: removeSlotDevice(slide.state, slot), media, paletteSlot: Math.max(0, media.indexOf(slide.media[slide.paletteSlot])) }
}

/**
 * Puts screenshots on the devices: the first one where asked, and the rest on
 * the ones that are still empty. A slide in which nothing else moves lasts as
 * long as its videos, and any other one, long enough for them.
 */
export function fillSlots(slide: Slide, shots: SlotMedia[], slot: number): Slide {
  const free = Array.from({ length: slide.state.count }, (_, i) => i).filter((i) => i !== slot && !slide.media[i].image)
  const seats = [slot, ...free].slice(0, shots.length)
  const media = slide.media.map((m, i) => (seats.includes(i) ? shots[seats.indexOf(i)] : m))
  const filled: Slide = {
    ...slide,
    media,
    // Colours fixed by hand belonged to the previous screenshot.
    customPalette: seats.includes(slide.paletteSlot) ? null : slide.customPalette,
    state: slide.state.hasMockup ? slide.state : { ...slide.state, hasMockup: true, hideMockup: false },
  }
  if (!seats.some((i) => media[i].video)) return filled
  const { animation } = slide
  const alone = isStill(animation) && !animation.transition && slide.media.slice(0, slide.state.count).every((m, i) => seats.includes(i) || !m.video)
  const length = lastFrameOf(filled)
  return { ...filled, animation: lasting(animation, alone ? length : Math.max(animation.duration, length)) }
}

/** The same in the slide being edited. A video makes a film out of the whole document. */
export function fillDoc(doc: StudioDoc, shots: SlotMedia[], slot: number): StudioDoc {
  const filled = updateActiveSlide(doc, (slide) => fillSlots(slide, shots, slot))
  return getActiveSlide(filled).media.some(({ video }) => video) ? setAnimated(filled, true) : filled
}

/** Changes the video of a device; the same slide when it stays as it was. */
export function changeFootage(slide: Slide, slot: number, change: (footage: Footage) => Footage): Slide {
  const video = slide.media[slot]?.video
  const next = video && change(video)
  return !next || next === video ? slide : { ...slide, media: slide.media.map((m, i) => (i === slot ? { ...m, video: next } : m)) }
}

/** Whether both are the same screenshot, however each one is shown. */
export const isSameShot = (a: SlotMedia, b: SlotMedia): boolean => a.image !== null && (a.id && b.id ? a.id === b.id : a.image === b.image)

const shownIn = ({ state, media }: Slide): SlotMedia[] => (state.hasMockup ? media.slice(0, state.count).filter((m) => m.image) : [])

/** The screenshots in sight in a document, whole and without repeating any: first those of the slide in hand. */
export function shotsOf(doc: StudioDoc): SlotMedia[] {
  const active = getActiveSlide(doc)
  const all = [active, ...doc.slides.filter((slide) => slide !== active)].flatMap(shownIn)
  return all.filter((shot, i) => all.findIndex((other) => isSameShot(other, shot)) === i).map((shot) => ({ ...shot, framing: undefined }))
}

/** How many slides show a screenshot, apart from the one in hand. */
export const othersWith = (doc: StudioDoc, shot: SlotMedia): number => doc.slides.filter((slide) => slide.id !== doc.activeId && shownIn(slide).some((other) => isSameShot(other, shot))).length

/** Puts a picture wherever another one is, and its colours wherever those of that one had been taken. */
export function replaceShot(doc: StudioDoc, from: SlotMedia, to: SlotMedia): StudioDoc {
  const lent = from.palette.join()
  const slides = doc.slides.map((slide) => {
    const has = slide.media.some((m) => isSameShot(m, from))
    const painted = slide.customPalette !== null && slide.customPalette.join() === lent
    if (!has && !painted) return slide
    return { ...slide, media: has ? slide.media.map((m) => (isSameShot(m, from) ? to : m)) : slide.media, customPalette: painted ? to.palette : slide.customPalette }
  })
  return slides.every((slide, i) => slide === doc.slides[i]) ? doc : { ...doc, slides }
}

/** The next device to fill, or the same one when none is empty. */
export function nextEmptySlot({ state, media }: Slide, slot: number): number {
  const empty = media.findIndex((m, i) => i < state.count && i !== slot && !m.image)
  return empty === -1 ? slot : empty
}

/** Palette of the slide: the hand-made one, or that of the chosen screenshot. */
export function slidePalette(slide: Slide): string[] {
  if (slide.customPalette) return slide.customPalette
  const visible = slide.media.slice(0, slide.state.count)
  const source = visible[slide.paletteSlot]?.image ? visible[slide.paletteSlot] : visible.find((m) => m.image)
  return source?.palette ?? NO_PALETTE
}
// One shared reference: a fresh [] on every call would defeat memoisation.
const NO_PALETTE: string[] = []

/** Whether there is anything worth exporting or saving. */
export function slideHasContent(slide: Slide): boolean {
  const { state } = slide
  const mockup = state.hasMockup && !state.hideMockup && slide.media.slice(0, state.count).some((m) => m.image)
  return mockup || (!state.hideText && state.texts.some((t) => t.content.trim()))
}

/** The gap to the mockup used to be a length of its own, and evening it out a setting apart. */
type OldGap = { textMockupGap?: number; textSpread?: boolean }

function reviveGap({ textMockupGap = 100, textSpread = false }: OldGap): number {
  return textSpread ? 100 : Math.min(GAP_RANGE.max, Math.max(GAP_RANGE.min, textMockupGap / 2))
}

function reviveState({ textMockupGap, textSpread, ...state }: Partial<MockupState> & OldGap): MockupState {
  return { ...DEFAULT_MOCKUP_STATE, gapToMockup: reviveGap({ textMockupGap, textSpread }), ...state }
}

/** Fills in the fields a document saved by an older version may lack. */
export function reviveDoc(doc: StudioDoc): StudioDoc {
  return {
    ...doc,
    animated: doc.animated ?? false,
    sounds: doc.sounds ?? [],
    silent: doc.silent ?? [],
    slides: doc.slides.map((slide) => ({
      ...slide,
      state: {
        ...reviveState(slide.state),
        variantId: migrateWindowId(slide.state.variantId ?? DEFAULT_MOCKUP_STATE.variantId),
        slotDevices: (slide.state.slotDevices ?? []).map((ref) => ref && { ...ref, variantId: ref.deviceId === 'browser' ? migrateWindowId(ref.variantId) : ref.variantId }),
        backgroundId: migrateMagicId(slide.state.backgroundId ?? DEFAULT_MOCKUP_STATE.backgroundId),
        texts: (slide.state.texts ?? []).map(reviveText),
        // A logo used to take the place of the text.
        watermarkKind: slide.state.watermarkKind ?? (slide.state.watermarkImage ? 'logo' : DEFAULT_MOCKUP_STATE.watermarkKind),
        // Without a place to go back to, where it was left is the best one.
        home: slide.state.home ?? placementOf({ ...DEFAULT_MOCKUP_STATE, ...slide.state }),
      },
      media: Array.from({ length: MAX_SLOTS }, (_, i) => ({ ...EMPTY_MEDIA, ...slide.media[i] })),
      customPalette: slide.customPalette ?? null,
      paletteSlot: slide.paletteSlot ?? 0,
      animation: reviveAnimation(slide.animation),
    })),
  }
}
