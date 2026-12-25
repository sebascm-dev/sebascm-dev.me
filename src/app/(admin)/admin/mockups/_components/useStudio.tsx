'use client'

// State of the studio: the document with its undo history, what is selected,
// autosave and export. Panels read it through `useStudio()`.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject, type SetStateAction } from 'react'
import { toast } from '@/lib/toast'
import {
  EMPTY_MEDIA,
  EXPORT_FORMATS,
  canRedo,
  canUndo,
  changeSlide,
  commit,
  createDoc,
  createHistory,
  exportFileName,
  fillDoc,
  fillSlots,
  getActiveSlide,
  glimpseOf,
  heldClip,
  holdTextClip,
  isMoved,
  isOpening,
  isSameShot,
  isSettled,
  movesCamera,
  nearestMove,
  nextEmptySlot,
  othersWith,
  patchSlide,
  pickedKey,
  poseAt,
  redo,
  replaceShot,
  resolveOutputSize,
  restNear,
  seenFrom,
  settledAt,
  slideHasContent,
  slidePalette,
  standAt,
  stopOf,
  tidyPatch,
  undo,
  updateActiveSlide,
  wholeAt,
  type BackgroundPreset,
  type DragMode,
  type Glimpse,
  type History,
  type MockupState,
  type Moment,
  type Move,
  type MoveEnd,
  type Part,
  type Picked,
  type Slide,
  type SlidePicked,
  type SlotMedia,
  type Sound,
  type SoundKind,
  type StudioDoc,
  type TextItem,
} from '@/lib/mockup'
import { createReels } from './export/reels'
import { magicBackgroundsFor } from './MockupCanvas'
import { captionOf, isPictureFile, isSoundFile, isVideoFile, readImage, readShot } from './media'
import { ClockContext } from './player'
import type { Projector } from './projector'
import { NO_PHOTO, PhotoUnavailable, renderSlide } from './renderSlide'
import { saveBlob } from './saveBlob'
import type { Speaker } from './speaker'
import { deleteCaptures, listCaptures, listDocs, listFiles, listSounds, readCapture, saveCapture, saveDoc, sweepFiles, type Capture } from './storage'
import type { TextRange } from './TextView'
import { useFilm, type TimelineView } from './useFilm'
import { tabOf, usePanels, type Mode, type Phase, type SeenTab, type Tab } from './usePanels'
import { useSounds } from './useSounds'

export type SaveStatus = 'empty' | 'pending' | 'saved' | 'error'

/** Changes of the same kind closer together than this are one undo step. A drag, whose kind is its own, always is. */
const COALESCE_MS = 700
const DRAG = 'drag:'
const AUTOSAVE_MS = 600

type Studio = {
  doc: StudioDoc
  /** The one being edited. While one of its moves is picked, the camera is where the move has it. */
  slide: Slide
  state: MockupState
  palette: string[]
  magic: BackgroundPreset[]
  hasMedia: boolean

  tab: Tab
  /** The one to go back to from what is heard. */
  seenTab: SeenTab
  /** Opens a tab. The one that is open stays as it is, unless told how. */
  setTab: (tab: Tab, mode?: Mode) => void
  /** In an animated document, whether the settings are about how things look or about how they move. */
  mode: Mode
  phase: Phase
  /** Opens the settings of how something moves, and takes the film to where it can be seen. */
  openMotion: (tab: SeenTab, phase: Phase) => void
  /** What is chosen on the timeline: what the settings in sight are about, or several things. */
  picks: Picked[]
  /** The move of the camera in hand, if it is a move: what is done to the camera is done to it. */
  move: Move | null
  /** The end of that move that is being set: where it takes the camera or, if the slide opens with it, where from. */
  end: MoveEnd
  /** When what is in hand is in its place, if it is a move or a text. The mockup is then seen whole, though it may be coming or going. */
  stop: number | null
  /** Chooses something and opens its settings; with `more`, adds it to what is chosen or takes it out. */
  pick: (picked: Picked, more?: boolean, end?: MoveEnd) => void
  /** Chooses all of it, without opening anything. */
  setPicks: (picks: Picked[]) => void
  release: () => void

  timeline: TimelineView
  setTimeline: (patch: Partial<TimelineView>) => void
  /** The film is drawn with less, for a computer that cannot keep up with it. Files are not affected. */
  light: boolean
  setLight: (patch: { on: boolean }) => void
  seek: (moment: Moment) => void
  pause: () => void
  /** Takes the film to where the words in hand can be read, for them to be written. */
  showWords: () => void
  /** Shows a stretch of the film once, and leaves it where it says. */
  glance: (glimpse: Glimpse | null, wait?: number) => void
  /** Whoever draws the videos of the film. */
  projector: Projector
  /** Changes how something of a slide moves and shows it, once there has been time for more changes. False when it cannot be done. */
  animate: (change: (slide: Slide) => Slide, picked: SlidePicked, options?: { part?: Part; kind?: string; wait?: number }) => boolean

  /** Which sounds the settings are about, in their tab. */
  track: SoundKind
  /** Opens the sounds of a track, the last one by default, with the one that is heard now in hand; or `fresh`, with none, for the next one to go where the film is. */
  openSounds: (kind?: SoundKind, fresh?: boolean) => void
  /** Whoever plays the sounds, along with the film or on their own. */
  speaker: Speaker
  /** Has a sound be heard on its own, from some ms of it on, or stops it. */
  listen: (sound: Sound, from?: number) => void
  /** Puts a sound in the film, and plays it there. */
  putSound: (kind: SoundKind, sound: Sound) => void
  /** Key of the sound that has been put in the film, until it is ready to be heard. */
  arriving: string | null
  /** Sounds of one's own, most recent first. */
  ownSounds: Sound[]
  loadSounds: (files: File[]) => Promise<void>
  removeSound: (sound: Sound) => Promise<void>

  /** What dragging the canvas does. */
  dragMode: DragMode
  setDragMode: (mode: DragMode) => void
  /** Whether the wheel moves the mockup. */
  wheel: boolean
  setWheel: (on: boolean) => void
  /** Takes the mockup back to where the composition chosen last puts it. */
  tidy: () => void
  /** The canvas being edited, for whoever has to measure it. */
  canvasRef: RefObject<HTMLDivElement | null>
  activeSlot: number
  setActiveSlot: (slot: number) => void
  selectedTextId: string | null
  selectText: (id: string | null) => void
  /** Caret or selection inside the selected line. */
  textRange: TextRange | null
  setTextRange: (range: TextRange | null) => void
  /** The same, for whoever needs it outside of a render. */
  textRangeRef: RefObject<TextRange | null>
  /** Whether the place of the texts is being chosen, and the canvas should say which it is. */
  textPointed: boolean
  setTextPointed: (on: boolean) => void
  /** Whether the text runs past the edges of the canvas. */
  textOverflow: boolean
  setTextOverflow: (overflows: boolean) => void

  /** Merges a patch into the active slide. */
  update: (patch: Partial<MockupState>) => void
  /** Replaces the state of the active slide. */
  setState: (action: SetStateAction<MockupState>, kind?: string) => void
  updateSlide: (change: (slide: Slide) => Slide, kind?: string) => void
  updateText: (id: string, patch: Partial<TextItem>) => void
  changeText: (id: string, change: (item: TextItem) => TextItem, kind?: string) => void
  changeDoc: (change: (doc: StudioDoc) => StudioDoc, kind?: string) => void
  goToSlide: (id: string) => void

  canUndo: boolean
  canRedo: boolean
  undo: () => void
  redo: () => void

  /** Puts screenshots and videos on the devices, from the active one on, and keeps them in the library. */
  loadScreenshots: (files: File[], slot?: number) => Promise<void>
  /** Reads screenshots and videos for whoever asks for them, and keeps them in the library. */
  readShots: (files: File[], place: (shots: SlotMedia[]) => void) => Promise<void>
  /** Takes whatever is dropped or pasted: what can be heard goes to the film, and the rest to the devices. */
  loadFiles: (files: File[], slot?: number) => Promise<void>
  clearScreenshot: (slot: number) => void
  loadBackground: (file: File) => Promise<void>

  /** Screenshots used before, most recent first. */
  captures: Capture[]
  libraryOpen: boolean
  setLibraryOpen: (open: boolean) => void
  pickCapture: (capture: Capture) => Promise<void>
  removeCaptures: (ids: string[]) => Promise<void>

  saveStatus: SaveStatus
  /** Starts another mockup: from nothing, unless there is something to start from. */
  newDoc: (doc?: StudioDoc) => void
  openDoc: (doc: StudioDoc) => void

  /** Whether a picture is being made. */
  exporting: boolean
  /** Downloads what is on the canvas or, with `all`, a picture of each slide. */
  download: (all?: boolean) => Promise<boolean>
  /** Copies what is on the canvas. */
  copy: () => Promise<boolean>
}

const StudioContext = createContext<Studio | null>(null)

export function useStudio(): Studio {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('useStudio must be used inside StudioProvider')
  return studio
}

const isImage = (file: File) => {
  if (isPictureFile(file)) return true
  toast.error('Ese archivo no es una imagen.')
  return false
}

/** Whether a device can show it. */
const isShot = (file: File) => {
  if (isPictureFile(file) || isVideoFile(file)) return true
  toast.error('Ese archivo no es una imagen ni un vídeo.')
  return false
}

/** What to say when some of the files chosen could not be read. */
function unread(files: File[], lost: number): string {
  if (files.length === 1) return isVideoFile(files[0]) ? 'No se ha podido leer el vídeo. Prueba con un MP4 o un WebM.' : 'No se ha podido leer la imagen.'
  if (lost === files.length) return 'No se han podido leer los archivos.'
  return lost === 1 ? 'Uno de los archivos no se ha podido leer.' : `${lost} de los archivos no se han podido leer.`
}

/** Lets what has just changed get to the screen. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve))

const toBlob = (canvas: HTMLCanvasElement, mime: string) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('empty blob'))), mime, 0.95))

/** A slide to be made into a picture: as it was designed or, in a film, as the canvas shows it some ms after it comes. */
type Shot = { slide: Slide; at: number | null; whole?: boolean }

/** @param host Element where exports are rendered; null until mounted. */
export function StudioProvider({ host, children }: { host: HTMLElement | null; children: ReactNode }) {
  const [history, setHistory] = useState<History<StudioDoc>>(() => createHistory(createDoc()))
  const lastChange = useRef({ at: 0, kind: '' })
  const [dragMode, setDragMode] = useState<DragMode>('zoom')
  const [wheel, setWheel] = useState(true)
  const [chosenSlot, setActiveSlot] = useState(0)
  const [chosenText, chooseText] = useState<string | null>(null)
  const [textRange, storeTextRange] = useState<TextRange | null>(null)
  const textRangeRef = useRef<TextRange | null>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const [textPointed, setTextPointed] = useState(false)
  const [textOverflow, setTextOverflow] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('empty')
  const [restored, setRestored] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [captures, setCaptures] = useState<Capture[]>([])
  const [libraryOpen, setLibraryOpen] = useState(false)

  const setTextRange = useCallback((range: TextRange | null) => {
    textRangeRef.current = range
    storeTextRange((r) => (r?.id === range?.id && r?.from === range?.from && r?.to === range?.to ? r : range))
  }, [])

  const selectText = useCallback(
    (id: string | null) => {
      chooseText(id)
      if (textRangeRef.current && textRangeRef.current.id !== id) setTextRange(null)
    },
    [setTextRange],
  )

  const doc = history.present
  const { tab, seenTab, mode, phase, track, end: asked, openTab, openTrack, picks, setPicks, choose, release } = usePanels(doc)

  /** Looks at something else of the document. It is navigation, not an edit: it leaves no undo step. */
  const show = useCallback((change: (doc: StudioDoc) => StudioDoc) => {
    lastChange.current.kind = ''
    setHistory((h) => {
      const present = change(h.present)
      return present === h.present ? h : { ...h, present }
    })
  }, [])
  const film = useFilm(doc, show)
  const { clock, projector, speaker, view: timeline, setView: setTimeline, light, setLight, seek, glance, pause, showWords } = film
  const goToSlide = useCallback((slideId: string) => seek({ slideId, at: 0 }), [seek])

  const changeDoc = useCallback((change: (doc: StudioDoc) => StudioDoc, kind = '') => {
    const now = performance.now()
    // Decided out here so the updater itself stays pure.
    const coalesce = kind !== '' && lastChange.current.kind === kind && (kind.startsWith(DRAG) || now - lastChange.current.at < COALESCE_MS)
    lastChange.current = { at: now, kind }
    setHistory((h) => commit(h, change(h.present), { coalesce }))
  }, [])

  /** What goes with opening a tab. The settings of a line live in that of the text: leaving it lets go of them. */
  const turnTo = useCallback(
    (next: Tab) => {
      setLibraryOpen(false)
      if (next !== 'text') selectText(null)
      if (next !== 'sound') speaker.listen(null)
    },
    [selectText, speaker],
  )
  const turnToTrack = useCallback<typeof openTrack>(
    (kind, picked) => {
      openTrack(kind, picked)
      turnTo('sound')
    },
    [openTrack, turnTo],
  )
  const { ownSounds, setOwnSounds, arriving, openSounds, listen, putSound, loadSounds, removeSound } = useSounds({ doc, picks, track, open: tab === 'sound', film, changeDoc, openTrack: turnToTrack })
  const several = picks.length > 1
  const setTab = useCallback(
    (next: Tab, how?: Mode) => {
      if (next === 'sound') return openSounds()
      if (how || next !== tab || several) openTab(next, how ?? (next === tab ? mode : 'style'))
      turnTo(next)
    },
    [openSounds, openTab, turnTo, tab, mode, several],
  )
  const pick = useCallback(
    (picked: Picked, more = false, end?: MoveEnd) => {
      const only = choose(picked, more, end)
      if (!only) return
      turnTo(tabOf(only))
      // The settings of a text are those of the one in hand.
      if (only.kind === 'text') show((d) => changeSlide(d, only.slideId, (slide) => holdTextClip(slide, only.id)))
    },
    [choose, turnTo, show],
  )

  const designed = getActiveSlide(doc)
  const [only, another] = picks
  const move = only?.kind === 'move' && !another && only.slideId === designed.id ? (designed.animation.moves.find(({ id }) => id === only.id) ?? null) : null
  // Taken away from the start of its slide, a move has only one end.
  const end: MoveEnd = move && isOpening(move) ? asked : 'end'
  const clip = doc.animated && tab === 'text' ? heldClip(designed) : null
  const stop = move ? stopOf(move, end) : clip && wholeAt(clip)
  const slide = useMemo(() => (move ? { ...designed, state: seenFrom(designed.state, standAt(designed.state, move, end)) } : designed), [designed, move, end])
  const { state } = slide
  const palette = slidePalette(slide)
  const magic = magicBackgroundsFor(palette, state.magicSeed)
  // Selections survive undo and slide changes only while they still exist.
  const activeSlot = Math.min(chosenSlot, state.count - 1)
  const selectedTextId = state.texts.some((t) => t.id === chosenText) ? chosenText : null

  const updateSlide = useCallback((change: (slide: Slide) => Slide, kind?: string) => changeDoc((d) => updateActiveSlide(d, change), kind), [changeDoc])

  const setState = useCallback(
    (action: SetStateAction<MockupState>, kind?: string) =>
      updateSlide((s) => {
        const next = typeof action === 'function' ? action(s.state) : action
        return next === s.state ? s : { ...s, state: next }
      }, kind),
    [updateSlide],
  )

  const animate = useCallback<Studio['animate']>(
    (change, picked, { part, kind, wait } = {}) => {
      const before = doc.slides.find(({ id }) => id === picked.slideId)
      const next = before && change(before)
      if (!next || next === before) return false
      changeDoc((d) => changeSlide(d, picked.slideId, change), kind && `${pickedKey(picked)}:${kind}`)
      glance(glimpseOf(next, picked, part), wait)
      return true
    },
    [doc.slides, changeDoc, glance],
  )

  const openMotion = useCallback(
    (of: SeenTab, phase: Phase) => {
      openTab(of, 'animate', phase)
      turnTo(of)
      pause()
      const { id: slideId, animation } = designed
      const { at } = clock.get().moment
      const nearest = nearestMove(animation, at)
      const words = heldClip(designed)
      const subject: SlidePicked | null =
        of === 'slide' ? animation.transition && { slideId, kind: 'transition' } : of === 'text' ? words && { slideId, kind: 'text', id: words.id } : phase !== 'middle' ? { slideId, kind: phase } : nearest && { slideId, kind: 'move', id: nearest.id }
      if (!subject) return
      const end = nearest && isOpening(nearest) && at < stopOf(nearest, 'end') / 2 ? 'start' : 'end'
      if (subject.kind === 'move') choose(subject, false, end)
      const glimpse = glimpseOf(designed, subject, subject.kind === 'move' ? end : phase)
      if (glimpse) seek({ slideId, at: glimpse.rest })
    },
    [openTab, turnTo, pause, designed, clock, choose, seek],
  )

  /** Stops the film where the camera can be seen in the place that is being changed. */
  const settle = useCallback(() => {
    const { moment, playing } = clock.get()
    const at = moment.slideId === designed.id ? moment.at : 0
    const rest = !move ? restNear(designed.animation, at) : end === 'end' && isSettled(designed.animation, move, at) ? at : stopOf(move, end)
    if (playing) clock.pause()
    if (playing || rest !== at) seek({ slideId: designed.id, at: rest })
  }, [clock, designed, move, end, seek])

  // A patch that changes nothing returns the same slide, which the history
  // ignores — so a click or a still pointer never leaves an empty undo step.
  const update = useCallback(
    (patch: Partial<MockupState>) => {
      updateSlide((s) => patchSlide(s, patch, move?.id, end), [...Object.keys(patch), move?.id, end].join())
      if (doc.animated && movesCamera(patch)) settle()
    },
    [updateSlide, move?.id, end, doc.animated, settle],
  )

  const tidy = useCallback(() => {
    if (isMoved(state)) update(tidyPatch(state))
  }, [state, update])

  const changeText = useCallback(
    (id: string, change: (item: TextItem) => TextItem, kind = '') => setState((s) => ({ ...s, texts: s.texts.map((t) => (t.id === id ? change(t) : t)) }), kind && `text:${id}:${kind}`),
    [setState],
  )
  const updateText = useCallback((id: string, patch: Partial<TextItem>) => changeText(id, (t) => ({ ...t, ...patch }), Object.keys(patch).join()), [changeText])

  const handleUndo = useCallback(() => {
    lastChange.current.kind = ''
    setHistory(undo)
  }, [])
  const handleRedo = useCallback(() => {
    lastChange.current.kind = ''
    setHistory(redo)
  }, [])

  // ── Media ────────────────────────────────────────────────────────────────

  const placeShots = useCallback(
    (shots: SlotMedia[], slot: number) => {
      const [shot] = shots
      const before = slide.media[slot]
      const others = shot.video || isSameShot(before, shot) ? 0 : othersWith(doc, before)
      changeDoc((d) => fillDoc(d, shots, slot))
      // The next paste goes to the following empty device, so filling a
      // composition is just paste, paste, paste.
      setActiveSlot(nextEmptySlot(fillSlots(slide, shots, slot), slot))
      // A video is seen from its beginning.
      if (shots.some(({ video }) => video)) goToSlide(slide.id)
      // The films of the templates show the same one again and again.
      if (others > 0) {
        toast.info(others === 1 ? 'La captura de antes sigue en otra diapositiva.' : `La captura de antes sigue en otras ${others} diapositivas.`, {
          action: { label: 'Cambiar también', onClick: () => changeDoc((d) => replaceShot(d, before, shot)) },
        })
      }
    },
    [doc, slide, changeDoc, goToSlide],
  )

  const readShots = useCallback<Studio['readShots']>(async (files, place) => {
    const chosen = files.filter(isShot)
    if (chosen.length === 0) return
    const tried = await Promise.allSettled(chosen.map(async (file) => ({ file, ...(await readShot(file)) })))
    const read = tried.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
    if (read.length < chosen.length) toast.error(unread(chosen, chosen.length - read.length))
    if (read.length === 0) return
    place(read.map(({ shot }) => shot))
    // The canvas goes first: keeping them can wait, and may well fail.
    await nextTask()
    const kept = await Promise.all(read.map(({ file, shot, film }) => saveCapture(captionOf(file), shot, film).catch(() => null)))
    const fresh = kept.filter((c) => c !== null)
    setCaptures((all) => [...fresh, ...all.filter((c) => fresh.every((f) => f.id !== c.id))])
    // A mockup carries its pictures, but not its videos.
    if (read.some(({ shot }, i) => shot.video && !kept[i])) toast.error('El vídeo no cabe en este navegador: se perderá al cerrar la página.')
  }, [])
  const loadScreenshots = useCallback((files: File[], slot = activeSlot) => readShots(files, (shots) => placeShots(shots, slot)), [activeSlot, readShots, placeShots])

  const loadFiles = useCallback(
    async (files: File[], slot?: number) => {
      const shots = files.filter((file) => !isSoundFile(file))
      if (shots.length > 0) await loadScreenshots(shots, slot)
      if (shots.length < files.length) await loadSounds(files.filter(isSoundFile))
    },
    [loadScreenshots, loadSounds],
  )

  const pickCapture = useCallback(
    async (capture: Capture) => {
      // Choosing the one already there would only leave an empty undo step.
      if (slide.media[activeSlot].id === capture.id) return
      try {
        placeShots([await readCapture(capture)], activeSlot)
      } catch {
        toast.error('No se ha podido abrir la captura.')
      }
    },
    [activeSlot, placeShots, slide],
  )

  const removeCaptures = useCallback(async (ids: string[]) => {
    try {
      await deleteCaptures(ids)
      setCaptures((all) => all.filter((c) => !ids.includes(c.id)))
    } catch {
      toast.error('No se ha podido eliminar.')
    }
  }, [])

  const clearScreenshot = useCallback((slot: number) => updateSlide((s) => ({ ...s, customPalette: null, media: s.media.map((m, i) => (i === slot ? EMPTY_MEDIA : m)) })), [updateSlide])

  const loadBackground = useCallback(
    async (file: File) => {
      if (!isImage(file)) return
      try {
        const backgroundImage = await readImage(file)
        updateSlide((s) => ({ ...s, backgroundImage, state: { ...s.state, backgroundId: 'image' } }))
      } catch {
        toast.error('No se ha podido leer la imagen de fondo.')
      }
    },
    [updateSlide],
  )

  // ── Saving ───────────────────────────────────────────────────────────────

  const replaceDoc = useCallback(
    (next: StudioDoc, status: SaveStatus) => {
      lastChange.current.kind = ''
      clock.pause()
      setHistory(createHistory(next))
      setActiveSlot(0)
      selectText(null)
      release()
      setSaveStatus(status)
    },
    [clock, selectText, release],
  )

  // Picks up where the last visit left off.
  useEffect(() => {
    let cancelled = false
    // First of all: what comes from now on is not to be taken for something left behind.
    const files = listFiles()
    const docs = listDocs()
    const library = listCaptures()
    const sounds = listSounds()
    docs
      .then(([last]) => {
        if (!cancelled && last) replaceDoc(last.doc, 'saved')
      })
      .catch(() => {
        // Private windows may refuse IndexedDB: the editor works all the same.
      })
      .finally(() => {
        if (!cancelled) setRestored(true)
      })
    library
      .then((all) => {
        if (!cancelled) setCaptures(all)
      })
      .catch(() => {})
    sounds
      .then((all) => {
        if (!cancelled) setOwnSounds(all)
      })
      .catch(() => {})
    Promise.all([files, docs, library, sounds])
      .then(([kept, saved, shots, own]) => sweepFiles(kept, saved, [...shots, ...own]))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [replaceDoc, setOwnSounds])

  const savedDoc = useRef<StudioDoc | null>(null)
  useEffect(() => {
    if (!restored || savedDoc.current === doc) return
    if (savedDoc.current === null && saveStatus === 'saved') {
      savedDoc.current = doc
      return
    }
    if (savedDoc.current?.id !== doc.id && !doc.slides.some(slideHasContent)) return
    const save = () => {
      clearTimeout(timer)
      setSaveStatus('pending')
      saveDoc(doc)
        .then(() => {
          savedDoc.current = doc
          setSaveStatus('saved')
        })
        .catch(() => setSaveStatus('error'))
    }
    const timer = setTimeout(save, AUTOSAVE_MS)
    // The page may be on its way out: there is no later.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [doc, restored, saveStatus])

  // ── Export ───────────────────────────────────────────────────────────────

  const render = useCallback(
    async ({ slide: target, at, whole }: Shot) => {
      if (!host) throw new Error('studio not mounted')
      const { width, height, exportScale } = target.state
      const size = resolveOutputSize(width, height, exportScale).width
      if (at === null) return renderSlide(target, host, size)
      const reels = createReels()
      try {
        return await renderSlide(target, host, size, { moment: at, pose: poseAt(doc.slides, doc.slides.indexOf(target), at, { whole, placed: true }), reels })
      } finally {
        reels.close()
      }
    },
    [host, doc],
  )

  const onCanvas = useCallback((): Shot => {
    if (!doc.animated) return { slide, at: null }
    const { slideId, at } = clock.get().moment
    return { slide: doc.slides.find(({ id }) => id === slideId) ?? getActiveSlide(doc), at, whole: at === stop }
  }, [clock, doc, slide, stop])

  const download = useCallback(
    async (all = false): Promise<boolean> => {
      const shots = all ? doc.slides.map((s): Shot => ({ slide: s, at: null })) : [onCanvas()]
      const ready = shots.filter((shot) => slideHasContent(shot.slide))
      if (ready.length === 0) {
        toast.error('Añade una captura o un texto antes de exportar.')
        return false
      }
      if (ready.some(({ slide: { state: s } }) => s.exportFormat === 'jpeg' && s.backgroundId === 'transparent')) {
        toast.error('JPEG no admite transparencia. Elige PNG o WebP.')
        return false
      }
      setExporting(true)
      try {
        const now = new Date()
        // One at a time: several 6K canvases at once can exhaust the memory.
        for (const [i, shot] of ready.entries()) {
          const canvas = await render(shot)
          const format = EXPORT_FORMATS.find((f) => f.id === shot.slide.state.exportFormat)!
          saveBlob(await toBlob(canvas, format.mime), exportFileName(now, format.id, ready.length > 1 ? i : undefined))
        }
        toast.success(ready.length > 1 ? `${ready.length} imágenes descargadas.` : 'Mockup descargado.')
        return true
      } catch (error) {
        console.error('Mockup export failed', error)
        toast.error(error instanceof PhotoUnavailable ? NO_PHOTO : 'No se ha podido generar la imagen.')
        return false
      } finally {
        setExporting(false)
      }
    },
    [doc, onCanvas, render],
  )

  const copy = useCallback(async (): Promise<boolean> => {
    const shot = onCanvas()
    if (!slideHasContent(shot.slide)) {
      toast.error('Añade una captura o un texto antes de copiar.')
      return false
    }
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      toast.error('Tu navegador no permite copiar imágenes.')
      return false
    }
    setExporting(true)
    try {
      // The item receives the *promise* of the PNG: writing starts inside the
      // click, as the browser requires. Rendering first would let the gesture
      // expire and the write be refused.
      const blob = render(shot).then((canvas) => toBlob(canvas, 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      toast.success('Imagen copiada al portapapeles (PNG).')
      return true
    } catch (error) {
      console.error('Mockup copy failed', error)
      toast.error(error instanceof PhotoUnavailable ? NO_PHOTO : 'No se ha podido copiar la imagen.')
      return false
    } finally {
      setExporting(false)
    }
  }, [render, onCanvas])

  const newDoc = useCallback(
    (next: StudioDoc = createDoc()) => {
      replaceDoc(next, 'empty')
      const [first] = next.slides
      setTab(first.state.hasMockup ? 'mockup' : 'text', 'style')
      // A film may well start with nothing in sight.
      if (next.animated) seek({ slideId: first.id, at: settledAt(first) })
    },
    [replaceDoc, setTab, seek],
  )
  const openDoc = useCallback((next: StudioDoc) => replaceDoc(next, 'saved'), [replaceDoc])

  const studio = useMemo<Studio>(
    () => ({
      doc,
      slide,
      state,
      palette,
      magic,
      hasMedia: slide.media.slice(0, state.count).some((m) => m.image),
      tab,
      seenTab,
      setTab,
      mode,
      phase,
      openMotion,
      picks,
      move,
      end,
      stop,
      pick,
      setPicks,
      release,
      timeline,
      setTimeline,
      light,
      setLight,
      seek,
      pause,
      showWords,
      glance,
      projector,
      animate,
      track,
      openSounds,
      speaker,
      listen,
      putSound,
      arriving,
      ownSounds,
      loadSounds,
      removeSound,
      dragMode,
      setDragMode,
      wheel,
      setWheel,
      tidy,
      canvasRef,
      activeSlot,
      setActiveSlot,
      selectedTextId,
      selectText,
      textRange,
      setTextRange,
      textRangeRef,
      textPointed,
      setTextPointed,
      textOverflow,
      setTextOverflow,
      update,
      setState,
      updateSlide,
      updateText,
      changeText,
      changeDoc,
      goToSlide,
      canUndo: canUndo(history),
      canRedo: canRedo(history),
      undo: handleUndo,
      redo: handleRedo,
      loadScreenshots,
      readShots,
      loadFiles,
      clearScreenshot,
      loadBackground,
      captures,
      libraryOpen,
      setLibraryOpen,
      pickCapture,
      removeCaptures,
      saveStatus,
      newDoc,
      openDoc,
      exporting,
      download,
      copy,
    }),
    [
      doc, slide, state, palette, magic, tab, seenTab, setTab, mode, phase, openMotion, picks, move, end, stop, pick, setPicks, release, timeline, setTimeline, light, setLight, seek, pause, showWords, glance, projector, animate, track, openSounds, speaker, listen, putSound, arriving, ownSounds, loadSounds, removeSound, dragMode, wheel, tidy, activeSlot, selectedTextId, selectText, textRange, setTextRange, textPointed, textOverflow, update, setState, updateSlide, updateText, changeText, changeDoc, goToSlide,
      history, handleUndo, handleRedo, loadScreenshots, readShots, loadFiles, clearScreenshot, loadBackground, captures, libraryOpen, pickCapture, removeCaptures, saveStatus, newDoc, openDoc, exporting, download, copy,
    ],
  )

  return (
    <ClockContext.Provider value={clock}>
      <StudioContext.Provider value={studio}>{children}</StudioContext.Provider>
    </ClockContext.Provider>
  )
}
