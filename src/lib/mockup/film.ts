// What there is to see at each moment of an animated document. Pure functions
// of the time, so that the screen and the file show exactly the same.

import { rampOf, textClips, type MockupMotion, type Move, type SlideAnimation, type TextClip, type TextMotion, type TransitionId, type Turns } from './animation'
import type { Slide, StudioDoc } from './document'
import { placeAt, placementOf, type Offset, type Placed, type PlacedDevice, type Placement } from './layouts'
import { PLAIN, STILL, TEXT_UNITS, blendLooks, clamp01, ease, emphasisLook, findEmphasis, inTurn, lerp, mockupLook, textLook, turnOf, type CurveId, type MockupLook, type TextLook, type TextUnit } from './motion'
import { placeDevices } from './render'
import { currentArrangement, type MockupState } from './state'

// ─── The film ───────────────────────────────────────────────────────────────

/** A slide in its place of the film, in ms. */
export type Scene = { slide: Slide; index: number; start: number; end: number }

export function scenesOf({ slides }: Pick<StudioDoc, 'slides'>): Scene[] {
  let at = 0
  return slides.map((slide, index) => ({ slide, index, start: at, end: (at += slide.animation.duration) }))
}

export const filmLength = ({ slides }: Pick<StudioDoc, 'slides'>): number => slides.reduce((sum, { animation }) => sum + animation.duration, 0)

/** The scene on at a time; the last one also holds the very end. */
export const sceneAt = (scenes: Scene[], time: number): Scene => scenes.find(({ end }) => time < end) ?? scenes[scenes.length - 1]

// ─── A moment ───────────────────────────────────────────────────────────────

/** Where the mockup is seen from: a placement, and the part of its offset that its layout gives. */
export type Camera = Placement & { place: Offset }

/** Larger or smaller, and to one side in % of the width of the canvas. */
export type Shift = { scale: number; x: number }

export type TextPose = {
  /** What its pieces are, from the largest to the smallest. */
  units: TextUnit[]
  /** What is done to one of the `count` pieces of a kind. */
  look: (unit: TextUnit, index: number, count: number) => TextLook
}

export type Pose = {
  /** Since the slide came, in ms. */
  at: number
  /** The text in sight, if there is one. */
  clip: TextClip | null
  /** What its pieces are doing; null while it is still. */
  text: TextPose | null
  /** What is done to the whole mockup. */
  look: MockupLook
  /** A single one while the devices go together, or one for each of them. */
  seats: { camera: Camera; look: MockupLook }[]
  /** Places in the group, while they are not those of the slide. */
  spots: PlacedDevice[] | null
  /** Texts that the mockup still has to move away from, or back to, and how much of the way is left. */
  glide: { clip: TextClip | null; weight: number }[]
  backdrop: Shift
  content: Shift
  veil: { color: string; opacity: number } | null
  /** Dose of the portrait that the camera asks for, 0 to 1. */
  portrait: number
}

/** What the mockup takes to give way to a text, or to take its room back. */
const GLIDE_TIME = 1_250
/** Size of the background at rest, and how much of the zoom of the camera it follows. */
const PARALLAX = { rest: 1.12, share: 0.268 }

/** Two motions that do not fit in their time take it in proportion. */
const squeeze = (first: number, last: number, length: number) => Math.min(1, length / (first + last || 1))

// ─── The camera ─────────────────────────────────────────────────────────────

const cameraOf = (at: Placed): Camera => ({ ...placementOf(at), place: placeAt(at.home, at.zoom) })

const mixOffset = (a: Offset, b: Offset, p: number): Offset => ({ offsetX: lerp(a.offsetX, b.offsetX, p), offsetY: lerp(a.offsetY, b.offsetY, p) })

function mixCamera(a: Camera, b: Camera, p: number): Camera {
  if (p <= 0 || a === b) return a
  if (p >= 1 && p < 1 + 1e-9) return b
  return {
    ...mixOffset(a, b, p),
    zoom: lerp(a.zoom, b.zoom, p),
    rotateX: lerp(a.rotateX, b.rotateX, p),
    rotateY: lerp(a.rotateY, b.rotateY, p),
    rotateZ: lerp(a.rotateZ, b.rotateZ, p),
    place: mixOffset(a.place, b.place, p),
  }
}

function mixSpot(a: PlacedDevice, b: PlacedDevice, p: number): PlacedDevice {
  if (p <= 0 || a === b) return a
  const mix = (key: keyof PlacedDevice) => lerp(a[key], b[key], p)
  return { x: mix('x'), y: mix('y'), width: mix('width'), rotateX: mix('rotateX'), rotateY: mix('rotateY'), rotateZ: mix('rotateZ'), z: p < 0.5 ? a.z : b.z }
}

type Cue = Turns & { at: number; ramp: number; curve: CurveId; camera: Camera; portrait: number; /** Composition, when some move changes it. */ spots: PlacedDevice[] | null }

/** Everything the camera is told to do, in order. It goes back on its own unless another move takes over. */
function cuesOf(moves: Move[], base: Camera, duration: number, spotsOf: (arrangementId: string | null) => PlacedDevice[] | null): Cue[] {
  const shown = moves.filter((move) => !move.hidden)
  return shown.flatMap((move, i) => {
    const { ramp, curve, by, stagger } = move
    const go: Cue = { at: move.start, ramp: rampOf(move), curve, by, stagger, camera: cameraOf(move), portrait: move.portrait ? 1 : 0, spots: spotsOf(move.arrangementId) }
    const followed = shown[i + 1] && shown[i + 1].start - move.end < 1
    if (followed || move.end >= duration) return [go]
    return [go, { ...go, at: move.end, ramp, camera: base, portrait: 0, spots: spotsOf(null) }]
  })
}

/** Goes through the cues up to a time, each from wherever the one before had got to. */
function follow<T>(cues: Cue[], time: number, seat: number, seats: number, base: T, target: (cue: Cue) => T, mix: (a: T, b: T, p: number) => T): T {
  let value = base
  for (const [i, cue] of cues.entries()) {
    if (cue.at > time) break
    const until = Math.min(time, cues[i + 1]?.at ?? Infinity)
    const p = cue.ramp > 0 ? clamp01((until - cue.at) / cue.ramp) : 1
    value = mix(value, target(cue), ease(cue.curve, inTurn(p, seat, seats, cue.by === 'device' ? cue.stagger / 100 : 0)))
  }
  return value
}

// ─── The mockup coming and going ────────────────────────────────────────────

/** The look of the mockup, or of one of its devices, between its entrance and its exit. */
function lookAt({ enter, exit, duration }: SlideAnimation, time: number, by: Turns['by'], seat = 0, seats = 1): MockupLook {
  const fit = squeeze(enter?.duration ?? 0, exit?.duration ?? 0, duration)
  const turn = ({ stagger }: MockupMotion, p: number) => inTurn(clamp01(p), seat, seats, by === 'device' ? stagger / 100 : 0)
  if (enter?.by === by && time < enter.duration * fit) return mockupLook(enter.id, enter.curve, turn(enter, time / (enter.duration * fit)))
  const left = duration - time
  if (exit?.by === by && left < exit.duration * fit) return mockupLook(exit.id, exit.curve, 1 - turn(exit, 1 - left / (exit.duration * fit)))
  return STILL
}

// ─── The text ───────────────────────────────────────────────────────────────

/** Loops of an emphasis start and stop gently, over this many ms. */
const SOFT = 400
/** What a text drifts while it is in sight: in parts of its size, and in ems. */
const DRIFT = { scale: 0.1, move: 0.5 }

const isDrifting = ({ drift }: TextClip) => drift.scale !== 0 || drift.x !== 0 || drift.y !== 0

/** Progress of a piece of text that goes in its turn. */
function pieceProgress({ duration, stagger, order, unit }: TextMotion, fit: number, elapsed: number, index: number, count: number): number {
  const total = duration * fit
  const share = unit === 'block' || count < 2 ? 0 : stagger / 100
  const waited = elapsed - total * share * turnOf(order, index, count)
  // With all of the time dealt out, each piece is there at once.
  return share >= 1 ? Number(waited >= 0) : clamp01(waited / (total * (1 - share)))
}

const UNITS = TEXT_UNITS.map(({ id }) => id).reverse()

/** What the pieces of a clip are doing, or null while they are still. */
export function textPose(clip: TextClip, time: number): TextPose | null {
  const { enter, exit, emphasis, drift } = clip
  const length = clip.end - clip.start
  const elapsed = time - clip.start
  const fit = squeeze(enter?.duration ?? 0, exit?.duration ?? 0, length)
  const entering = enter && elapsed < enter.duration * fit ? enter : null
  const left = length - elapsed
  const leaving = exit && left < exit.duration * fit ? exit : null
  const drifting = isDrifting(clip)
  if (!entering && !leaving && !emphasis && !drifting) return null

  const soft = emphasis && !findEmphasis(emphasis.id).whole ? clamp01(Math.min(elapsed - (enter?.duration ?? 0) * fit, left - (exit?.duration ?? 0) * fit) / SOFT) : 1
  const through = clamp01(elapsed / length)
  // As the text will be cut from its entrance to its exit, so that it is cut only once.
  const used = new Set([enter?.unit, exit?.unit, emphasis?.unit, drifting ? 'block' : undefined])

  return {
    units: UNITS.filter((unit) => used.has(unit)),
    look: (unit, index, count) => {
      let look = PLAIN
      if (entering?.unit === unit) look = textLook(entering.id, pieceProgress(entering, fit, elapsed, index, count), index)
      if (leaving?.unit === unit) look = blendLooks(look, textLook(leaving.id, 1 - pieceProgress(leaving, fit, leaving.duration * fit - left, index, count), index))
      if (emphasis?.unit === unit) look = blendLooks(look, emphasisLook(emphasis.id, { turns: elapsed / emphasis.period, through, amount: emphasis.amount * soft, index, unit }))
      if (drifting && unit === 'block') {
        const force = drift.amount / 25
        const way = (through - 0.5) * 2 * DRIFT.move * force
        const scale = 1 + DRIFT.scale * force * (drift.scale > 0 ? through : drift.scale < 0 ? 1 - through : 0)
        look = blendLooks(look, { ...PLAIN, scale, x: drift.x * way, y: drift.y * way })
      }
      return look
    },
  }
}

/** The first moment in which all of a text is in sight. */
export function wholeAt({ start, end, enter, exit }: TextClip): number {
  const arrival = enter?.duration ?? 0
  return Math.min(end - 1, start + Math.ceil(arrival * squeeze(arrival, exit?.duration ?? 0, end - start)))
}

const isShown = (clip: TextClip) => !clip.hidden
export const clipAt = (clips: TextClip[], time: number): TextClip | null => clips.find((clip) => isShown(clip) && time >= clip.start && time < clip.end) ?? null

/** Which texts the mockup is still on its way from, as the time since each cut goes by. */
function glideAt(clips: TextClip[], time: number): Pose['glide'] {
  const cuts = [...new Set(clips.filter(isShown).flatMap((clip) => [clip.start, clip.end]))].filter((cut) => cut > 0 && cut <= time).sort((a, b) => a - b)
  if (cuts.length === 0 || time - cuts[cuts.length - 1] >= GLIDE_TIME) return []
  const weights = new Map<TextClip | null, number>([[clipAt(clips, 0), 1]])
  cuts.forEach((cut, i) => {
    const done = ease('spring', clamp01((Math.min(time, cuts[i + 1] ?? Infinity) - cut) / GLIDE_TIME))
    for (const [clip, weight] of weights) weights.set(clip, weight * (1 - done))
    const now = clipAt(clips, cut)
    weights.set(now, (weights.get(now) ?? 0) + done)
  })
  weights.delete(clipAt(clips, time))
  return [...weights].filter(([, weight]) => weight > 0.0005).map(([clip, weight]) => ({ clip, weight }))
}

// ─── From one slide to the next ─────────────────────────────────────────────

type Passage = Pick<Pose, 'backdrop' | 'content' | 'veil'>
const HERE: Shift = { scale: 1, x: 0 }
const VEILS = { flash: '#ffffff', blink: '#000000' }

/** @param far How far it is from being the only one there: 1 at the cut. @param side 1 for the slide that goes, -1 for the one that comes. */
function passage(id: TransitionId, far: number, side: 1 | -1): Passage {
  const leaving = side === 1
  if (id === 'flash' || id === 'blink') return { backdrop: HERE, content: HERE, veil: { color: VEILS[id], opacity: far } }
  const pull = far ** 3
  if (id === 'zoom') {
    return { veil: null, content: { scale: 1 + (leaving ? 0.16 : -0.075) * pull, x: 0 }, backdrop: { scale: 1 + (leaving ? 0.052 : 0.045) * pull, x: 0 } }
  }
  const way = (id === 'left' ? -1 : 1) * side
  return { veil: null, content: { scale: 1, x: way * (leaving ? 17.2 : 15) * pull }, backdrop: { scale: 1 + 0.1 * pull, x: way * (leaving ? 4.6 : 4) * pull } }
}

/** The most of a slide that a transition may take: the other half is for the other one. */
const reachOf = ({ duration }: { duration: number }, slide: SlideAnimation) => Math.min(duration / 2, slide.duration / 2)

function passageAt(slides: Slide[], index: number, time: number): Passage {
  const { animation } = slides[index]
  const before = slides[index - 1]?.animation.transition
  if (before && time < reachOf(before, animation)) return passage(before.id, 1 - time / reachOf(before, animation), -1)
  const after = index < slides.length - 1 ? animation.transition : null
  const left = animation.duration - time
  if (after && left < reachOf(after, animation)) return passage(after.id, clamp01(1 - left / reachOf(after, animation)), 1)
  return { backdrop: HERE, content: HERE, veil: null }
}

// ─── All of it ──────────────────────────────────────────────────────────────

/** Everything about a slide at a time, counted from its start. */
export function poseAt(slides: Slide[], index: number, time: number): Pose {
  const slide = slides[index]
  const { state, animation } = slide
  const { moves, enter, exit, duration, parallax } = animation
  const clips = textClips(slide)
  const clip = clipAt(clips, time)

  const base = cameraOf(state)
  const aspects = slide.media.map((m) => m.aspect)
  const composed = state.count > 1 && moves.some((move) => move.arrangementId !== null)
  const own = composed ? placeDevices(state, aspects).devices : null
  const cues = cuesOf(moves, base, duration, (arrangementId) => (!composed || arrangementId === null ? own : placeDevices({ ...state, arrangementId }, aspects).devices))

  const apart = state.count > 1 && [enter, exit, ...moves].some((motion) => motion?.by === 'device')
  const seats = Array.from({ length: apart ? state.count : 1 }, (_, i, count = apart ? state.count : 1) => ({
    camera: follow(cues, time, i, count, base, (cue) => cue.camera, mixCamera),
    look: apart ? lookAt(animation, time, 'device', i, count) : STILL,
  }))
  const { backdrop, content, veil } = passageAt(slides, index, time)
  const zoom = seats.reduce((sum, seat) => sum + seat.camera.zoom, 0) / seats.length / 100

  return {
    at: time,
    clip,
    text: clip && textPose(clip, time),
    look: lookAt(animation, time, 'all'),
    seats,
    spots: own && own.map((spot, i) => follow(cues, time, i, own.length, spot, (cue) => cue.spots![i], mixSpot)),
    glide: glideAt(clips, time),
    backdrop: { x: backdrop.x, scale: backdrop.scale * (parallax ? Math.max(1.02, PARALLAX.rest * (1 + PARALLAX.share * (zoom - 1))) : 1) },
    content,
    veil,
    portrait: follow(cues, time, 0, 1, 0, (cue) => cue.portrait, lerp),
  }
}

/** Whether nothing of a slide ever moves on its own. */
export const isStill = ({ enter, exit, moves, texts }: SlideAnimation): boolean => !enter && !exit && moves.length === 0 && texts.every((clip) => !clip.enter && !clip.exit && !clip.emphasis && !isDrifting(clip))

/** Composition a move gives to the devices, or that of the slide. */
export const arrangementDuring = (state: MockupState, move: Pick<Move, 'arrangementId'>): string => move.arrangementId ?? currentArrangement(state)?.id ?? ''

// ─── What the canvas lays out ───────────────────────────────────────────────

const NO_WORDS = Symbol('none')
const worded = new WeakMap<MockupState, Map<TextClip | typeof NO_WORDS, MockupState>>()

/**
 * The state of a slide with the words of one of its clips, or with none. Always
 * the same object for the same clip: most of a slide is drawn again only when
 * its state changes.
 */
export function stateWith(state: MockupState, clip: TextClip | null): MockupState {
  if (clip ? !clip.block : state.texts.length === 0) return state
  let versions = worded.get(state)
  if (!versions) worded.set(state, (versions = new Map()))
  const key = clip ?? NO_WORDS
  let version = versions.get(key)
  if (!version) versions.set(key, (version = { ...state, ...(clip ? clip.block : { texts: [] }) }))
  return version
}

/** The dose of portrait of a slide while the camera asks for one of its own. */
export function portraitDuring(state: MockupState, dose: number): Pick<MockupState, 'portraitMode' | 'portraitAmount'> {
  const { portraitMode, portraitAmount } = state
  if (dose <= 0 || portraitMode !== 'none') return { portraitMode, portraitAmount }
  return { portraitMode: 'lens', portraitAmount: portraitAmount * dose }
}
