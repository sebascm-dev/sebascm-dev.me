// The document: an ordered list of slides, each with its own look and media.
// Pure functions over immutable data, so the undo history can hold whole
// documents and share everything that did not change.

import { migrateWindowId } from './browser'
import { migrateMagicId } from './magic-backgrounds'
import { DEFAULT_MOCKUP_STATE, type MockupState } from './state'
import { createId, createText, reviveText } from './text'

/** Most devices a slide can hold, and therefore media slots it needs. */
export const MAX_SLOTS = 3
export const MAX_SLIDES = 20

export type SlotMedia = {
  /** Data URL of the screenshot at full size. */
  image: string | null
  /** Reduced copy for thumbnails and previews. */
  thumb: string | null
  /** Width / height. */
  aspect: number | null
  /** Dominant colours, most common first. */
  palette: string[]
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
}

export type StudioDoc = { id: string; slides: Slide[]; activeId: string }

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
  }
}

export function createDoc(slide: Slide = createSlide()): StudioDoc {
  return { id: createId('doc'), slides: [slide], activeId: slide.id }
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
    exportFormat: from.exportFormat,
    exportScale: from.exportScale,
  }
  if (kind === 'mockup') return base
  return { ...base, hasMockup: kind === 'both', texts: [createText('Tu título aquí')] }
}

/** Inserts a slide after the active one and selects it. */
export function insertSlide(doc: StudioDoc, slide: Slide): StudioDoc {
  if (doc.slides.length >= MAX_SLIDES) return doc
  const at = doc.slides.findIndex((s) => s.id === doc.activeId) + 1
  return { ...doc, slides: [...doc.slides.slice(0, at), slide, ...doc.slides.slice(at)], activeId: slide.id }
}

export function duplicateSlide(doc: StudioDoc, id: string): StudioDoc {
  const source = doc.slides.find((s) => s.id === id)
  if (!source) return doc
  return insertSlide({ ...doc, activeId: id }, { ...source, id: createId('slide') })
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

/** Fills in the fields a document saved by an older version may lack. */
export function reviveDoc(doc: StudioDoc): StudioDoc {
  return {
    ...doc,
    slides: doc.slides.map((slide) => ({
      ...slide,
      state: {
        ...DEFAULT_MOCKUP_STATE,
        ...slide.state,
        variantId: migrateWindowId(slide.state.variantId ?? DEFAULT_MOCKUP_STATE.variantId),
        slotDevices: (slide.state.slotDevices ?? []).map((ref) => ref && { ...ref, variantId: ref.deviceId === 'browser' ? migrateWindowId(ref.variantId) : ref.variantId }),
        backgroundId: migrateMagicId(slide.state.backgroundId ?? DEFAULT_MOCKUP_STATE.backgroundId),
        texts: (slide.state.texts ?? []).map(reviveText),
      },
      media: Array.from({ length: MAX_SLOTS }, (_, i) => ({ ...EMPTY_MEDIA, ...slide.media[i] })),
      customPalette: slide.customPalette ?? null,
      paletteSlot: slide.paletteSlot ?? 0,
    })),
  }
}
