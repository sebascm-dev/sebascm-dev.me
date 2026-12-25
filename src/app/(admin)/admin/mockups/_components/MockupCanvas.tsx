'use client'

import { forwardRef, memo, useId, useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react'
import {
  LAPTOP_LID,
  NOISE_KINDS,
  STILL,
  buildLightOverlay,
  buildMagicBackgrounds,
  bodyCorner,
  boxShadow,
  buildPortrait,
  buildTransform,
  castsShadow,
  clamp01,
  currentBackground,
  deviceForSlot,
  findDevice,
  findVariant,
  isInk,
  mockupEm,
  perspectiveLength,
  photoBackdrop,
  picturePlace,
  placeAt,
  placeDevices,
  placementOf,
  portraitDuring,
  radiusLength,
  resolveBackground,
  restsOnEdge,
  screenAspect,
  shadowLayers,
  shadowModeFor,
  shapeSpread,
  slidePalette,
  slotAspect,
  splitShadow,
  stateWith,
  strayOf,
  textSide,
  watermarkParts,
  watermarkPlacement,
  windowOptions,
  windowRadius,
  type BackgroundPreset,
  type MockupLook,
  type MockupState,
  type PlacedDevice,
  type Placement,
  type Point,
  type Pose,
  type Painting,
  type Shift,
  type Slide,
} from '@/lib/mockup'
import { DeviceFrame, type EmptyScreen } from './DeviceFrame'
import { LensFilter } from './Lens'
import { LivePicture } from './LivePicture'
import { EffectLayer, ShadowLayer } from './Overlays'
import { canPaint, paint } from './painter'
import { ShapesLayer } from './Shapes'
import { buildShell, buildWindowShell } from './shells'
import { TextBlock, type TextHandlers } from './TextView'
import { Watermark } from './Watermark'
import { WideShadow } from './WideShadow'

/** Pixels a painted background is drawn with while editing. */
const PREVIEW_PAINT_WIDTH = 420
const STAGE_PAINT_WIDTH = 1920
/** Those of one seen through the glass of a frame, which blurs it. */
const FROST_PAINT_WIDTH = 360
/** Those of all of what moves, and across of a video, when it is drawn with less. */
const LEAN_PIXELS = 640 * 360
const LEAN_VIDEO_WIDTH = 720
/** Part of the canvas a title takes, for the inks that fill its letters. */
const INK_SHARE = 0.5

/** Least room around the text, and over a page that stands on the lower edge, in shorter sides of the canvas. */
export const MARGIN = 0.12

export type CanvasHandlers = TextHandlers & {
  /** Files dropped straight onto one of the devices. */
  onDropSlot: (slot: number, files: File[]) => void
  /** Where a click on a device takes its screenshot from. */
  source: string
}

type Props = {
  slide: Slide
  /** On-screen width, in px. Everything else derives from it. */
  width: number
  /** Uses the reduced copy of the screenshots and leaves out what is too small to see. */
  preview?: boolean
  /** Draws the lens of a portrait mode; previews do without it. */
  optics?: boolean
  /** Pixels painted backgrounds are drawn with; the canvas width by default. */
  paintWidth?: number
  /** What devices without a screenshot show. */
  empty?: EmptyScreen
  /** What there is to see at a moment of an animated slide; without it, the slide as it was designed. */
  pose?: Pose
  /** Draws what moves with fewer pixels, for a computer that cannot keep up. */
  lean?: boolean
  /** Which devices have their body drawn as a flat picture, for a file: all of them, or only those in perspective. */
  flat?: 'all' | 'tilted'
  /** Present only on the canvas being edited. */
  handlers?: CanvasHandlers
}

/** One result per palette: every thumbnail of a slide asks for the same list. */
const magicCache = new WeakMap<string[], Map<number, BackgroundPreset[]>>()
export function magicBackgroundsFor(palette: string[], seed = 0): BackgroundPreset[] {
  let versions = magicCache.get(palette)
  if (!versions) magicCache.set(palette, (versions = new Map()))
  let magic = versions.get(seed)
  if (!magic) versions.set(seed, (magic = buildMagicBackgrounds(palette, seed)))
  return magic
}

/** What is behind everything: CSS or, while it moves, a painting at a moment. */
type Ground = { css: string; live: Painting | null; time: number }

type Turned = Pick<Placement, 'rotateX' | 'rotateY' | 'rotateZ'>
/** How the composition is seen: moved from its place, in px, and so many times as large. */
type View = Point & { scale: number }

const UNMOVED: Shift = { scale: 1, x: 0 }

const inPerspective = ({ rotateX, rotateY }: Turned) => rotateX !== 0 || rotateY !== 0

type DeviceViewProps = {
  slide: Slide
  index: number
  place: PlacedDevice
  width: number
  /** Pixels of the screen or of the file per on-screen px. */
  density: number
  preview: boolean
  lean: boolean
  flat: boolean
  empty: EmptyScreen
  ground: Ground
  /** Where it is in the group for the moment, if not in its place. */
  spot?: PlacedDevice
  turn: Turned
  view: View
  /** How the background is seen behind it. */
  backdrop: Shift
  handlers?: CanvasHandlers
}

/**
 * The background as it is seen through the glass of a frame, in line with the
 * one behind it.
 *
 * @param middle Middle of the cell of the mockup, from the corner of the frame.
 * @param scale Size of a px of the canvas inside the frame.
 */
function Frost({ middle, scale, size: { width, height }, ground: { css, live, time }, backdrop, blur }: { middle: Point; scale: number; size: { width: number; height: number }; ground: Ground; backdrop: Shift; blur: number }) {
  const seen = backdrop.scale
  const still = scale === 1 && backdrop === UNMOVED
  const from = (axis: 'x' | 'y', length: number) => (still ? `var(--cell-${axis}, ${length / 2}px)` : `(var(--cell-${axis}, ${length / 2}px) + var(--glide-${axis}, 0px)) * ${scale}`)
  return (
    <div
      className="absolute"
      style={{
        width,
        height,
        left: `calc(${middle.x}px - ${from('x', width)})`,
        top: `calc(${middle.y}px - ${from('y', height)})`,
        background: css,
        filter: `blur(${blur / seen}px)`,
        ...(still
          ? null
          : { transformOrigin: '0 0', transform: `scale(${scale}) translate(${(width / 2) * (1 - seen) + (backdrop.x / 100) * width}px, ${(height / 2) * (1 - seen)}px) scale(${seen})` }),
      }}
    >
      {live && <LivePicture brush={live} size={{ width, height }} pixels={FROST_PAINT_WIDTH} time={time} />}
    </div>
  )
}

/** One device of the composition: placement, 3D, frame style and shadow. */
function DeviceView({ slide, index, place, width, density, preview, lean, flat, empty, ground, spot = place, turn, view, backdrop, handlers }: DeviceViewProps) {
  const { state } = slide
  const media = slide.media[index]
  const ref = deviceForSlot(state, index)
  const device = findDevice(ref.deviceId)
  const variant = findVariant(device, ref.variantId)
  const height = (width * state.height) / state.width
  const unit = (width / 100) * (state.zoom / 100)

  const resting = restsOnEdge(state)
  const aspect = slotAspect(state, index, media.aspect)
  const deviceWidth = place.width * unit
  const deviceHeight = deviceWidth / aspect
  /** Height of it that a page standing on the edge shows. */
  const inSight = Math.min(deviceHeight, height - MARGIN * Math.min(width, height))
  // Most of a long page standing on the edge is out of sight: it does not count.
  const em = mockupEm(deviceWidth, resting ? Math.max(1, aspect) : aspect)
  // Styles wrap the screenshot; every other device keeps its own body.
  const shell = device.kind === 'screenshot' ? buildShell(state.styleId, em) : device.kind === 'browser' ? buildWindowShell(variant.id, em) : null
  const radius = device.kind === 'browser' ? windowRadius(variant.id, state.windowScale) * deviceWidth : radiusLength(state.radius, em)
  const cast = (light: { x: number; y: number }) => splitShadow(shadowLayers(shadowModeFor(device.kind, state.shadowMode), state.shadowOpacity, slidePalette(slide)[0] ?? null, em, light), density)
  // On its side, the device turns its shadow with it: the light turns back.
  const shadow = boxShadow(cast(ref.landscape ? { x: -state.lightY, y: state.lightX } : { x: state.lightX, y: state.lightY }).boxed)
  const { wide } = cast({ x: state.lightX, y: state.lightY })
  const screen = screenAspect(device, { landscape: ref.landscape, ratio: state.windowRatio })
  const x = spot.x * unit
  const y = spot.y * unit
  /** Times it is as large as the box it is laid out in. */
  const grown = spot.width / place.width
  /** Pixels it is seen with. They go in steps, for what is drawn with them not to change with each frame of a zoom. */
  const seen = 2 ** (Math.ceil(2 * Math.log2(deviceWidth * density * view.scale * grown)) / 2)

  const frame = (
    <DeviceFrame
      device={device}
      variant={variant}
      landscape={ref.landscape}
      image={preview ? (media.thumb ?? media.image) : media.image}
      film={media.video && { slideId: slide.id, slot: index, footage: media.video, fineness: Math.min(seen, lean ? LEAN_VIDEO_WIDTH : Infinity) / deviceWidth }}
      place={screen && media.framing && media.aspect ? picturePlace(media.framing, media.aspect, screen) : null}
      matte={media.palette[0]}
      radius={resting ? `${radius}px ${radius}px 0 0` : radius}
      em={em}
      look={windowOptions(state)}
      url={state.windowUrl}
      // With a frame style, the shadow belongs to the frame's outline instead.
      shadow={shell ? 'none' : shadow}
      light={buildLightOverlay(state.lightAngle, state.lightIntensity)}
      empty={empty}
      pixels={flat ? seen : undefined}
      hint={handlers && { label: media.video ? 'Cambiar el vídeo' : media.image ? 'Cambiar la captura' : 'Elegir una captura', detail: handlers.source, middle: resting ? inSight / 2 : undefined }}
    />
  )

  const outerShadow = shell && [shell.outer, shadow].filter((v) => v && v !== 'none').join(', ')
  const outerRadius = shell ? (radius > 0 ? radius + shell.padding : 0) : 0
  const rim = 2 * (shell?.padding ?? 0)
  const wideShadow = wide.length > 0 && castsShadow(device, variant.id) && (
    <WideShadow
      layers={wide}
      width={deviceWidth + rim}
      height={deviceHeight + rim}
      radius={shell ? outerRadius : device.screen ? bodyCorner(device, variant.id) * (ref.landscape ? deviceHeight : deviceWidth) : radius}
      density={density}
    />
  )

  return (
    <div
      className="absolute left-1/2"
      style={{
        // Standing on the lower edge, or from the top of its room when it is taller.
        top: resting ? `max(0px, calc(50% + ${height - deviceHeight}px - var(--cell-y, ${height / 2}px)))` : '50%',
        transform: `translate(${x}px, ${y}px)`,
        zIndex: spot.z,
      }}
    >
      <div
        // Only the device itself catches pointer and drop events, so overlapping
        // slots never steal each other's drops. data-slot tells the editor which
        // device a click landed on.
        data-slot={index}
        className={handlers ? (media.image ? 'pointer-events-auto' : 'pointer-events-auto cursor-pointer') : undefined}
        style={{ width: deviceWidth, transform: `translate(-50%, ${resting ? 0 : -50}%)${grown === 1 ? '' : ` scale(${grown})`}` }}
        onDragOver={handlers ? (e) => e.preventDefault() : undefined}
        onDrop={
          handlers
            ? (e) => {
                const files = Array.from(e.dataTransfer.files)
                if (files.length === 0) return
                e.preventDefault()
                e.stopPropagation()
                handlers.onDropSlot(index, files)
              }
            : undefined
        }
      >
        <div
          style={{
            transform: buildTransform({ ...turn, perspective: perspectiveLength(state.perspective, em) }),
            // A long page turns around the part of it that is in sight.
            transformOrigin: resting ? `50% ${inSight / 2}px` : undefined,
          }}
        >
          {shell ? (
            <div className="relative" style={{ margin: -shell.padding, padding: shell.padding }}>
              {wideShadow}
              {outerShadow && <div className="absolute inset-0" style={{ borderRadius: outerRadius, boxShadow: outerShadow }} />}
              <div className="absolute inset-0 overflow-clip" style={{ borderRadius: outerRadius }}>
                {shell.frost && ground.css !== 'transparent' ? (
                  <Frost
                    middle={{ x: deviceWidth / 2 + shell.padding - (view.x / view.scale + x) / grown, y: deviceHeight / 2 + shell.padding - (view.y / view.scale + y) / grown }}
                    scale={1 / (view.scale * grown)}
                    size={{ width, height }}
                    ground={ground}
                    backdrop={backdrop}
                    blur={shell.frost * em * view.scale}
                  />
                ) : null}
                <div className="absolute inset-0" style={{ background: shell.background, boxShadow: shell.inset, borderRadius: outerRadius }} />
              </div>
              <div className="relative">{frame}</div>
            </div>
          ) : (
            <div className="relative">
              {wideShadow}
              {frame}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── The mockup coming and going ────────────────────────────────────────────

/** Where something is seen, from the middle of its cell, and half of its size, in px. */
type Body = Point & { halfWidth: number; halfHeight: number }

/** Part of its width over which a mockup that is being uncovered fades out. */
const WIPE_EDGE = 0.25

/** CSS of an entrance, or of an exit, on the cell of the mockup. */
function passingStyle(look: MockupLook, body: Body, width: number, height: number): CSSProperties | undefined {
  if (look === STILL) return undefined
  const { x, y } = body
  const reach = reachOf(body)
  /** Shift that takes it out through one of the sides of the canvas. */
  const out = (axis: 'x' | 'y', away: number, at: number, length: number) => {
    if (away === 0) return '0px'
    const middle = `var(--cell-${axis}, ${length / 2}px) + var(--glide-${axis}, 0px)`
    return away < 0 ? `(${middle} + ${at + reach[axis]}px) * ${away}` : `(${length - at + reach[axis]}px - ${middle}) * ${away}`
  }
  const style: CSSProperties = {
    opacity: look.opacity,
    transform: `translate(calc(${out('x', look.awayX, x, width)}), calc(${out('y', look.awayY, y, height)} + ${look.y * height}px)) scale(${look.scale})`,
    transformOrigin: `calc(50% + ${x}px) calc(50% + ${y}px)`,
    filter: look.blur > 0 ? `blur(${(look.blur * (width + height)) / 150}px)` : undefined,
  }
  return look.wipe === 1 ? style : { ...style, ...wipedStyle(look.wipe, x, reach.x, 2 * (width + height)) }
}

/** Turned in 3D it reaches further than it measures. */
const reachOf = ({ halfWidth, halfHeight }: Body): Point => ({ x: halfWidth * 1.15 + halfHeight * 0.1, y: halfHeight * 1.15 + halfWidth * 0.1 })

/** Uncovers what goes from `x - reach` to `x + reach`, in px from the middle of its box. */
function wipedStyle(wipe: number, x: number, reach: number, far: number): CSSProperties {
  const soft = 2 * reach * WIPE_EDGE
  const edge = (from: number) => `calc(50% + ${x - reach - soft + wipe * (2 * reach + soft) + from}px)`
  return maskAround(`linear-gradient(90deg, #000 ${edge(0)}, transparent ${edge(soft)})`, far)
}

/**
 * The same for the shapes around the mockup, which are all over the canvas:
 * they come and go with it as if they were one. When it has gone out through a
 * side, some of them would still be in sight: they fade out on the last stretch.
 */
function companyStyle(look: MockupLook, body: Body, width: number, height: number): CSSProperties | undefined {
  const style = passingStyle(look, body, width, height)
  if (!style) return undefined
  const middle = (axis: 'x' | 'y', length: number) => `calc(var(--cell-${axis}, ${length / 2}px) + var(--glide-${axis}, 0px) + ${body[axis]}px)`
  return {
    ...style,
    opacity: look.opacity * clamp01(6 * (1 - Math.max(Math.abs(look.awayX), Math.abs(look.awayY)))),
    transformOrigin: `${middle('x', width)} ${middle('y', height)}`,
    ...(look.wipe === 1 ? null : wipedStyle(look.wipe, 0, width / 2, 2 * (width + height))),
  }
}

/** A mask that goes as far as `reach` px out of the box, so that shadows and tilted corners are not cut. */
const maskAround = (image: string, reach: number): CSSProperties => ({
  maskImage: image,
  maskSize: `calc(100% + ${2 * reach}px) calc(100% + ${2 * reach}px)`,
  maskPosition: `${-reach}px ${-reach}px`,
  maskRepeat: 'no-repeat',
  maskClip: 'no-clip',
})

// ─── The line that text and mockup share ────────────────────────────────────

/** How a text and the mockup share the canvas. */
function shareLine(state: MockupState, width: number, height: number) {
  const showMockup = state.hasMockup && !state.hideMockup
  const showText = !state.hideText && state.texts.length > 0
  const side = textSide(state)
  const beside = side === 'left' || side === 'right'
  const paired = showText && showMockup
  const resting = restsOnEdge(state)
  /** The text goes over a resting mockup, in the middle of the room it leaves. */
  const crowned = paired && resting && !beside
  return {
    state,
    showMockup,
    showText,
    /** Side of the canvas with the text. */
    side,
    beside,
    paired,
    /** Fills the canvas from the text down to the lower edge, at its real size. */
    resting,
    crowned,
    gap: crowned ? 1 : state.gapToMockup / 100,
    // The layout says how far off the middle the mockup is, but not along the
    // line it shares with the text: there it goes right after it.
    drop: ({ offsetX, offsetY }: Pick<Placement, 'offsetX' | 'offsetY'>): Point => ({ x: paired && beside ? (offsetX / 100) * width : 0, y: paired && !beside ? (offsetY / 100) * height : 0 }),
  }
}
type SharedLine = ReturnType<typeof shareLine>

type Line = {
  width: number
  height: number
  line: SharedLine
  margin: number
  /** How far the mockup has been moved from the text, in px, and what the text follows it. */
  away: number
  share: number
  /** Where the layout puts the mockup, in % of the canvas. */
  place: Pick<Placement, 'offsetX' | 'offsetY'>
  /** Height of the mockup. */
  tall: number
  /** Lines the mockup is on its way from, and what is left of the way from each. */
  ghosts: { line: SharedLine; weight: number }[]
}

/**
 * Publishes on the canvas, as CSS variables in px, what is only known once the
 * text has taken its place:
 *
 * --cell      middle of the mockup, for the glass of the frames to line up its backdrop
 * --anchor    where the mockup is before its offset is added; it grows from there
 * --scene     middle of what is seen of a mockup with a text, which the shapes go around
 * --glide     how far the mockup still is from its place, once the text has changed
 * --text-shift  what the text moves to stay in the middle of the room the mockup leaves
 *
 * Straight to the DOM: it is layout, and needs no second render.
 */
function usePublishedLine({ width, height, line, margin, away, share, place, tall, ghosts }: Line) {
  const cell = useRef<HTMLDivElement>(null)
  /** The room before the text. */
  const start = useRef<HTMLDivElement>(null)
  const others = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const canvas = cell.current?.closest<HTMLElement>('[data-canvas]')
    if (!cell.current || !canvas) return

    /** Measured from its own line, which a transition may be taking away. */
    const measure = (node: HTMLElement, { beside, paired, resting, drop }: SharedLine) => {
      const frame = node.parentElement!.getBoundingClientRect()
      if (!frame.width) return null
      // A window that is opening is seen smaller than it is.
      const scale = width / frame.width
      const box = node.getBoundingClientRect()
      const left = (box.left - frame.left) * scale
      const top = (box.top - frame.top) * scale
      const middle = { x: left + (box.width * scale) / 2, y: top + (box.height * scale) / 2 }
      const dropped = drop(place)
      const inSight = (from: number, size: number, length: number) => (Math.max(0, from) + Math.min(length, from + size)) / 2
      return {
        scale,
        middle,
        anchor: { x: middle.x - dropped.x, y: (resting ? Math.max(top, height - tall) : middle.y) - dropped.y },
        scene: { x: paired && beside ? inSight(left, box.width * scale, width) : width / 2, y: paired && !beside ? inSight(top, box.height * scale, height) : height / 2 },
      }
    }
    const now = measure(cell.current, line)
    if (!now) return

    const glide = { x: 0, y: 0 }
    const scene = { ...now.scene }
    ghosts.forEach((ghost, i) => {
      const node = others.current?.children[i]?.querySelector<HTMLElement>('[data-cell]')
      const before = node && measure(node, ghost.line)
      if (!before) return
      for (const axis of ['x', 'y'] as const) {
        glide[axis] += ghost.weight * (before.anchor[axis] - now.anchor[axis])
        scene[axis] += ghost.weight * (before.scene[axis] - now.scene[axis])
      }
    })

    const publish = (name: string, value: number) => canvas.style.setProperty(name, `${Math.round(value * 100) / 100}px`)
    publish('--cell-x', now.middle.x)
    publish('--cell-y', now.middle.y)
    publish('--anchor-x', now.anchor.x)
    publish('--anchor-y', now.anchor.y)
    publish('--scene-x', scene.x)
    publish('--scene-y', scene.y)
    if (ghosts.length > 0) {
      publish('--glide-x', glide.x)
      publish('--glide-y', glide.y)
    } else {
      canvas.style.removeProperty('--glide-x')
      canvas.style.removeProperty('--glide-y')
    }

    const { side, beside, paired } = line
    const room = start.current?.getBoundingClientRect()
    const taken = room ? (beside ? room.width : room.height) * now.scale : margin
    const shift = away === 0 ? 0 : Math.max(margin - taken, away * share)
    publish('--text-shift', paired && (side === 'left' || side === 'top') ? shift : -shift)
  })
  return { cell, start, others }
}

/** Where a canvas has its mockup, from its middle, before the offset is added. */
export function anchorOf(canvas: HTMLElement | null): Point {
  if (!canvas) return { x: 0, y: 0 }
  const read = (name: string, length: number) => parseFloat(canvas.style.getPropertyValue(name)) / length - 0.5 || 0
  return { x: read('--anchor-x', canvas.offsetWidth), y: read('--anchor-y', canvas.offsetHeight) }
}

const DIRECTION = { left: 'row', right: 'row-reverse', top: 'column', bottom: 'column-reverse' } as const

const shifted = ({ x, scale }: Shift) => (x === 0 && scale === 1 ? undefined : `translateX(${x}%) scale(${scale})`)

const Canvas = forwardRef<HTMLDivElement, Props>(function MockupCanvas({ slide: designed, width, preview = false, optics = !preview, paintWidth, empty = 'prompt', pose, lean = false, flat, handlers }, ref) {
  // At each moment, laid out with the text there is.
  const state = pose ? stateWith(designed.state, pose.clip) : designed.state
  const slide = useMemo(() => (state === designed.state ? designed : { ...designed, state }), [designed, state])
  const unit = width / state.width
  const height = state.height * unit

  const palette = slidePalette(slide)
  const magic = magicBackgroundsFor(palette, state.magicSeed)
  const preset = currentBackground(state, magic)
  const pixels = paintWidth ?? (preview ? PREVIEW_PAINT_WIDTH : Math.min(state.width, STAGE_PAINT_WIDTH))
  const density = paintWidth ? paintWidth / width : typeof window === 'undefined' ? 1 : window.devicePixelRatio
  /** Those of what is drawn again at each moment: no more than are seen. */
  const livePixels = preview ? pixels : Math.min(pixels, Math.ceil(width * density), lean ? Math.round(Math.sqrt((LEAN_PIXELS * state.width) / state.height)) : Infinity)
  const time = pose ? pose.at / 1_000 : null
  // Textures move with the film; lights and clouds of colour stand still.
  const live = (time !== null && preset?.group === 'texture' && canPaint() && preset.painting) || null
  const background =
    (live && preset!.css) ??
    (preset?.painting && paint(preset.painting, state, pixels)) ??
    (preset?.photo && photoBackdrop(preset.photo, { width: pixels, height: (pixels * state.height) / state.width }, preset.css)) ??
    preset?.css ??
    resolveBackground(state.backgroundId, { customColor: state.customColor, imageUrl: slide.backgroundImage, magic })
  const ground: Ground = { css: background, live, time: time ?? 0 }
  const portrait = buildPortrait(pose ? { ...state, ...portraitDuring(state, pose.portrait) } : state, state, preview ? 3 : 5)
  // useId output contains characters like ':' that break inside url(#…).
  const lensId = `lens${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const backgroundBlur = (portrait?.backdropBlur ?? 0) + state.bgBlur
  const grain = state.noise > 0 ? NOISE_KINDS.find((n) => n.id === state.noiseKind) : undefined

  const mark = watermarkParts(state)
  const hasShapes = state.sceneId === 'shapes'

  const group = useMemo(() => placeDevices(state, slide.media.map((m) => m.aspect)), [state, slide.media])
  const shared = shareLine(state, width, height)
  const { showText, side, beside, paired, resting } = shared
  const margin = MARGIN * Math.min(width, height)

  // The devices take their own space next to the text.
  const groupWidth = group.width * (width / 100) * (state.zoom / 100)
  const groupHeight = group.height * (width / 100) * (state.zoom / 100)
  // The lid of a laptop is as close to the text as anything else would be: its base reaches further, below.
  const hug = beside && state.count === 1 && findDevice(state.deviceId).kind === 'laptop' ? LAPTOP_LID : 1

  const place = placeAt(state.home, state.zoom)
  /** How the mockup is seen from a camera, which leaves the text where it is. */
  const viewFrom = (camera: Placement, at: Pick<Placement, 'offsetX' | 'offsetY'>): View => {
    const dropped = shared.drop(at)
    return { x: (camera.offsetX / 100) * width - dropped.x, y: (camera.offsetY / 100) * height - dropped.y, scale: camera.zoom / state.zoom }
  }
  const moved = strayOf(state)
  /** Rounding aside, how far it has been moved from the text. */
  const away = !paired ? 0 : side === 'left' ? moved.offsetX * (width / 100) : side === 'right' ? -moved.offsetX * (width / 100) : (side === 'top' ? moved.offsetY : -moved.offsetY) * (height / 100)
  const ghosts = pose ? pose.glide.map(({ clip, weight }) => ({ weight, line: shareLine(stateWith(designed.state, clip), width, height) })) : NO_GHOSTS
  const { cell: cellRef, start: startRef, others: ghostsRef } = usePublishedLine({ width, height, line: shared, margin, away, share: 1 / (1 + shared.gap), place: pose?.seats[0].camera.place ?? place, tall: groupHeight, ghosts })

  const backdrop = pose?.backdrop ?? UNMOVED
  /** Everything in front of the background, which a transition may be taking away. */
  const scene = pose && shifted(pose.content)

  /** The devices of the group, or some of them, seen from a camera. */
  const devicesFrom = (camera: Placement, at: Pick<Placement, 'offsetX' | 'offsetY'>, seats: number[]) => {
    const view = viewFrom(camera, at)
    const transform = [
      ghosts.length > 0 ? `translate(calc(${view.x}px + var(--glide-x, 0px)), calc(${view.y}px + var(--glide-y, 0px)))` : view.x || view.y ? `translate(${view.x}px, ${view.y}px)` : null,
      view.scale === 1 ? null : `scale(${view.scale})`,
      state.count > 1 ? buildTransform({ ...camera, perspective: perspectiveLength(state.perspective, mockupEm(groupWidth, group.width / group.height)) }) : null,
    ].filter((t) => t && t !== 'none')
    return (
      // A page that stands on the lower edge grows from it.
      <div data-mockup className="absolute inset-0" style={{ transform: transform.join(' ') || undefined, transformOrigin: resting && view.scale !== 1 ? '50% 100%' : undefined }}>
        {seats.map((index) => (
          <DeviceView
            key={index}
            slide={slide}
            index={index}
            place={group.devices[index]}
            spot={pose?.spots?.[index]}
            // A lone device turns by itself; a group turns as one, in its container.
            turn={state.count === 1 ? camera : (pose?.spots?.[index] ?? group.devices[index])}
            view={view}
            backdrop={backdrop}
            width={width}
            density={density}
            preview={preview}
            lean={lean}
            flat={flat === 'all' || (flat === 'tilted' && [camera, pose?.spots?.[index] ?? group.devices[index]].some(inPerspective))}
            empty={empty}
            ground={ground}
            handlers={handlers}
          />
        ))}
      </div>
    )
  }

  /** The whole mockup, or one of its devices, as a camera sees it. */
  const bodyOf = ({ camera }: Pose['seats'][number], index?: number): Body => {
    const view = viewFrom(camera, camera.place)
    const spot = index === undefined ? null : (pose?.spots?.[index] ?? group.devices[index])
    const px = ((width / 100) * camera.zoom) / 100
    const aspect = spot && slotAspect(state, index!, slide.media[index!].aspect)
    return {
      x: view.x + (spot?.x ?? 0) * px,
      y: view.y + (spot?.y ?? 0) * px,
      halfWidth: ((spot?.width ?? group.width) * px) / 2,
      halfHeight: ((spot ? spot.width / aspect! : group.height) * px) / 2,
    }
  }

  /** With shapes around it, the mockup comes and goes with them as one. */
  const together = hasShapes && pose !== undefined && pose.look !== STILL
  const everyDevice = group.devices.map((_, index) => index)
  /** The mockup in its cell. In an animated slide it can come and go, whole or one device after another. */
  const mockup = () => {
    if (!pose) return devicesFrom(state, place, everyDevice)
    const [lead] = pose.seats
    return (
      <div className="absolute inset-0" style={together ? undefined : passingStyle(pose.look, bodyOf(lead), width, height)}>
        {pose.seats.map((seat, i) => {
          const alone = pose.seats.length > 1
          return (
            <div key={i} className="absolute inset-0" style={{ zIndex: alone ? (pose.spots?.[i] ?? group.devices[i]).z : undefined, ...passingStyle(seat.look, bodyOf(seat, alone ? i : undefined), width, height) }}>
              {devicesFrom(seat.camera, seat.camera.place, alone ? [i] : everyDevice)}
            </div>
          )
        })}
      </div>
    )
  }

  const shapes = {
    state: pose ? { ...state, ...cameraOver(state, pose) } : state,
    width,
    spread: shapeSpread(state, (group.width * state.home.zoom) / 100),
    paired: paired || ghosts.some(({ line }) => line.paired),
    mini: preview,
    transform: scene,
    // When each device comes in its turn, they go with the first.
    passing: pose && !together ? companyStyle(pose.seats[0].look, bodyOf(pose.seats[0]), width, height) : undefined,
  }
  const shadow = state.sceneId === 'shadow' && <ShadowLayer state={state} pixels={livePixels} time={time} mini={preview && width < 160} />

  /**
   * Text and mockup share a line, and what they leave of it is dealt out in
   * proportion: as much before the text as after the mockup, and `gapToMockup`
   * of that between them. Once they do not fit, the text stays at its margin
   * and the mockup runs off the canvas.
   *
   * Under a portrait there are two of them, alike to the pixel: the scene keeps
   * the mockup and the other one the text, which the lens must not touch. The
   * same goes for the shapes that stand in front of the mockup.
   *
   * A ghost has neither: it only says where the mockup would be.
   */
  const line = (part: 'both' | 'mockup' | 'text' | 'ghost', own: SharedLine = shared, key?: number) => {
    /** Room that grows with what is left of the line. */
    const room = (grow: number, least = 0, ref?: RefObject<HTMLDivElement | null>) => <div ref={ref} style={{ flex: `${grow} 0 0px`, [own.beside ? 'minWidth' : 'minHeight']: least }} />
    const measured = part !== 'text' && part !== 'ghost'
    return (
      <div
        key={key}
        className="absolute inset-0 flex pointer-events-none"
        style={{
          // The text always comes first, whichever edge the line starts from.
          flexDirection: own.showText ? DIRECTION[own.side] : 'column',
          alignItems: 'center',
          justifyContent: own.showText ? undefined : own.resting ? 'flex-end' : 'center',
          padding: !own.showText ? 0 : own.beside ? `${margin}px 0` : `0 ${margin}px`,
          transform: part === 'ghost' ? undefined : scene,
        }}
      >
        {own.showText && (
          <>
            {room(1, margin, measured ? startRef : undefined)}
            <TextBlock
              state={own.state}
              width={width}
              palette={palette}
              paintWidth={pixels * INK_SHARE}
              ghost={part === 'mockup' || part === 'ghost'}
              follows={away !== 0}
              pose={part === 'mockup' || part === 'ghost' ? null : (pose?.text ?? null)}
              time={part === 'mockup' || part === 'ghost' || !own.state.texts.some(({ fill }) => isInk(fill)) ? null : time}
              handlers={part === 'mockup' || part === 'ghost' ? undefined : handlers}
            />
            {room(own.showMockup ? own.gap : 1, margin * (own.showMockup ? own.state.gapToMockup / 100 : 1))}
          </>
        )}
        {own.showMockup && (
          <div
            ref={measured ? cellRef : undefined}
            data-cell={part === 'ghost' || undefined}
            className="relative shrink-0"
            style={{
              width: groupWidth * (own.beside ? hug : 1),
              height: groupHeight,
              // Reaches the edge through the padding, and gives way to the text.
              ...(own.resting ? { flexShrink: 1, minHeight: 0, maxHeight: height - margin, ...(own.paired && own.beside ? { flexShrink: 0, alignSelf: 'flex-end', marginBottom: -margin } : null) } : null),
            }}
          >
            {measured && mockup()}
          </div>
        )}
        {own.paired && !own.crowned && room(1)}
      </div>
    )
  }

  return (
    // Clipped rather than hidden, which would make it a scroller: the browser
    // gives those a layer of their own, and the lens gets ten times slower.
    <div ref={ref} data-canvas className="relative overflow-clip" style={{ width, height, contain: 'strict', fontFamily: 'var(--font-studio), system-ui, sans-serif' }}>
      {portrait && optics && <LensFilter id={lensId} focus={portrait.focus} lens={portrait.lens} size={state} unit={unit} opaque={background !== 'transparent'} />}

      {/* Everything the lens looks at */}
      <div className="absolute inset-0" style={{ filter: portrait && optics ? `url(#${lensId})` : undefined }}>
        {/* Background — slightly enlarged when blurred, so the soft edge never
            reveals what is behind the canvas */}
        <div
          className="absolute inset-0"
          style={{
            background,
            filter: backgroundBlur > 0 ? `blur(${backgroundBlur * unit}px)` : undefined,
            transform: shifted({ x: backdrop.x, scale: backdrop.scale * (backgroundBlur > 0 ? 1.1 : 1) }),
          }}
        >
          {live && <LivePicture brush={live} size={state} pixels={livePixels} time={ground.time} />}
        </div>

        {portrait?.black && <div className="absolute inset-0 pointer-events-none" style={{ background: portrait.black }} />}

        {grain && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: grain.background, backgroundSize: `${grain.tile * unit}px`, opacity: (state.noise / 100) * 0.7, mixBlendMode: 'overlay' }}
          />
        )}

        {state.sceneLayer === 'underlay' && shadow}

        {hasShapes ? (
          <div className="absolute inset-0 pointer-events-none" style={together ? companyStyle(pose.look, bodyOf(pose.seats[0]), width, height) : undefined}>
            <ShapesLayer {...shapes} side="back" />
            {line('mockup')}
            <ShapesLayer {...shapes} side="front" />
          </div>
        ) : (
          line(portrait ? 'mockup' : 'both')
        )}
        {ghosts.length > 0 && (
          <div ref={ghostsRef} aria-hidden className="absolute inset-0 invisible pointer-events-none">
            {ghosts.map((ghost, i) => line('ghost', ghost.line, i))}
          </div>
        )}
        {hasShapes && !portrait && showText && line('text')}

        {state.sceneLayer === 'overlay' && shadow}
      </div>

      {portrait?.vignette && <div className="absolute inset-0 pointer-events-none" style={{ background: portrait.vignette }} />}

      {state.vignette > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 50%, rgba(0, 0, 0, ${(state.vignette / 100) * 0.75}) 100%)` }}
        />
      )}

      {portrait && showText && line('text')}

      {/* In a preview the grain would be too fine to see, and grey it all out */}
      <EffectLayer state={state} pixels={livePixels} time={time} unit={preview ? Math.max(unit, 0.4) : unit} />

      {mark && (
        <div className="absolute pointer-events-none flex" style={watermarkPlacement(state.watermarkPosition, state.watermarkInset)}>
          <Watermark {...mark} size={34 * unit * (state.watermarkSize / 80)} watermarkStyle={state.watermarkStyle} watermarkTheme={state.watermarkTheme} />
        </div>
      )}

      {/* Over the text too, which stands above everything else */}
      {pose?.veil && <div className="absolute inset-0 z-20 pointer-events-none" style={{ background: pose.veil.color, opacity: pose.veil.opacity }} />}
    </div>
  )
})

const NO_GHOSTS: Line['ghosts'] = []

/** Placement the shapes follow: that of the camera, or the first of them when each device has its own. */
const cameraOver = (state: MockupState, { seats: [{ camera }] }: Pose): Placement => ({ ...placementOf(camera), zoom: Math.max(1, camera.zoom) })

export const MockupCanvas = memo(Canvas)
