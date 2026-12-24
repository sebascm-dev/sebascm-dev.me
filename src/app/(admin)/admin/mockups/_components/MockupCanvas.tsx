'use client'

import { forwardRef, memo, useId, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import {
  LAPTOP_LID,
  NOISE_KINDS,
  buildLightOverlay,
  buildMagicBackgrounds,
  bodyCorner,
  boxShadow,
  buildPortrait,
  buildTransform,
  buildVfxLayers,
  castsShadow,
  currentBackground,
  deviceForSlot,
  findDevice,
  mockupEm,
  perspectiveLength,
  photoBackdrop,
  picturePlace,
  placeAt,
  placeDevices,
  radiusLength,
  resolveBackground,
  restsOnEdge,
  screenAspect,
  shadowLayer,
  shadowLayers,
  shadowModeFor,
  shapeSpread,
  slidePalette,
  slotAspect,
  splitShadow,
  strayOf,
  textSide,
  watermarkParts,
  watermarkPlacement,
  windowOptions,
  windowRadius,
  type BackgroundPreset,
  type PlacedDevice,
  type Point,
  type Slide,
  type TextPosition,
  type VfxLayer,
} from '@/lib/mockup'
import { DeviceFrame, type EmptyScreen } from './DeviceFrame'
import { LensFilter } from './Lens'
import { paint } from './painter'
import { ShapesLayer } from './Shapes'
import { buildShell, buildWindowShell } from './shells'
import { TextBlock, type TextHandlers } from './TextView'
import { Watermark } from './Watermark'
import { WideShadow } from './WideShadow'

/** Pixels a painted background is drawn with while editing. */
const PREVIEW_PAINT_WIDTH = 420
const STAGE_PAINT_WIDTH = 1920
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

const blend = (mode: string | undefined) => mode as CSSProperties['mixBlendMode']

function Layers({ layers }: { layers: VfxLayer[] }) {
  return layers.map((layer, i) => (
    <div
      key={i}
      className="absolute inset-0 pointer-events-none"
      // backgroundSize goes in the shorthand's wake, or it would be reset by it.
      style={{ background: layer.background, ...(layer.backgroundSize ? { backgroundSize: layer.backgroundSize } : null), opacity: layer.opacity, mixBlendMode: blend(layer.mixBlendMode) }}
    />
  ))
}

type DeviceViewProps = {
  slide: Slide
  index: number
  place: PlacedDevice
  width: number
  /** Pixels of the screen or of the file per on-screen px. */
  density: number
  preview: boolean
  empty: EmptyScreen
  background: string
  /** How far the composition has been dragged from its place, in px. */
  offset: { x: number; y: number }
  handlers?: CanvasHandlers
}

/** One device of the composition: placement, 3D, frame style and shadow. */
function DeviceView({ slide, index, place, width, density, preview, empty, background, offset, handlers }: DeviceViewProps) {
  const { state } = slide
  const media = slide.media[index]
  const ref = deviceForSlot(state, index)
  const device = findDevice(ref.deviceId)
  const variant = device.variants.find((v) => v.id === ref.variantId) ?? device.variants[0]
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
  const x = place.x * unit
  const y = place.y * unit
  // A lone device turns by itself; a group turns as one, in its container.
  const turn = state.count === 1 ? state : place

  const frame = (
    <DeviceFrame
      device={device}
      variant={variant}
      landscape={ref.landscape}
      image={preview ? (media.thumb ?? media.image) : media.image}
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
      hint={handlers && { label: media.image ? 'Cambiar la captura' : 'Elegir una captura', detail: handlers.source, middle: resting ? inSight / 2 : undefined }}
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
        zIndex: place.z,
      }}
    >
      <div
        // Only the device itself catches pointer and drop events, so overlapping
        // slots never steal each other's drops. data-slot tells the editor which
        // device a click landed on.
        data-slot={index}
        className={handlers ? (media.image ? 'pointer-events-auto' : 'pointer-events-auto cursor-pointer') : undefined}
        style={{ width: deviceWidth, transform: `translate(-50%, ${resting ? 0 : -50}%)` }}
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
                {shell.frost && background !== 'transparent' ? (
                  <div
                    className="absolute"
                    style={{
                      width,
                      height,
                      left: `calc(${deviceWidth / 2 + shell.padding - offset.x - x}px - var(--cell-x, ${width / 2}px))`,
                      top: `calc(${deviceHeight / 2 + shell.padding - offset.y - y}px - var(--cell-y, ${height / 2}px))`,
                      background,
                      filter: `blur(${shell.frost * em}px)`,
                    }}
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

type Line = {
  width: number
  height: number
  /** Side of the canvas with the text, when there is a mockup next to it. */
  side: TextPosition | null
  margin: number
  /** How far the mockup has been moved from the text, in px, and what the text follows it. */
  away: number
  share: number
  /** What is left out of the offset of the mockup, in px. */
  dropped: Point
  /** Height of the mockup when it stands on the lower edge of the canvas. */
  standing: number | null
}

/**
 * Publishes on the canvas, as CSS variables in px, what is only known once the
 * text has taken its place:
 *
 * --cell      middle of the mockup, for the glass of the frames to line up its backdrop
 * --anchor    where the mockup is before its offset is added; it grows from there
 * --scene     middle of what is seen of a mockup with a text, which the shapes go around
 * --text-shift  what the text moves to stay in the middle of the room the mockup leaves
 *
 * Straight to the DOM: it is layout, and needs no second render.
 */
function usePublishedLine({ width, height, side, margin, away, share, dropped, standing }: Line) {
  const cell = useRef<HTMLDivElement>(null)
  /** The room before the text. */
  const start = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = cell.current
    const canvas = node?.closest<HTMLElement>('[data-canvas]')
    const frame = canvas?.getBoundingClientRect()
    if (!node || !canvas || !frame?.width) return
    // A window that is opening is seen smaller than it is.
    const scale = width / frame.width
    const box = node.getBoundingClientRect()
    const left = (box.left - frame.left) * scale
    const top = (box.top - frame.top) * scale
    const middle = { x: left + (box.width * scale) / 2, y: top + (box.height * scale) / 2 }

    const publish = (name: string, value: number) => canvas.style.setProperty(name, `${Math.round(value * 100) / 100}px`)
    publish('--cell-x', middle.x)
    publish('--cell-y', middle.y)
    publish('--anchor-x', middle.x - dropped.x)
    publish('--anchor-y', (standing === null ? middle.y : Math.max(top, height - standing)) - dropped.y)

    const beside = side === 'left' || side === 'right'
    const inSight = (from: number, size: number, length: number) => (Math.max(0, from) + Math.min(length, from + size)) / 2
    publish('--scene-x', side && beside ? inSight(left, box.width * scale, width) : width / 2)
    publish('--scene-y', side && !beside ? inSight(top, box.height * scale, height) : height / 2)

    const room = start.current?.getBoundingClientRect()
    const taken = room ? (beside ? room.width : room.height) * scale : margin
    const shift = away === 0 ? 0 : Math.max(margin - taken, away * share)
    publish('--text-shift', side === 'left' || side === 'top' ? shift : -shift)
  })
  return { cell, start }
}

/** Where a canvas has its mockup, from its middle, before the offset is added. */
export function anchorOf(canvas: HTMLElement | null): Point {
  if (!canvas) return { x: 0, y: 0 }
  const read = (name: string, length: number) => parseFloat(canvas.style.getPropertyValue(name)) / length - 0.5 || 0
  return { x: read('--anchor-x', canvas.offsetWidth), y: read('--anchor-y', canvas.offsetHeight) }
}

const DIRECTION = { left: 'row', right: 'row-reverse', top: 'column', bottom: 'column-reverse' } as const

const Canvas = forwardRef<HTMLDivElement, Props>(function MockupCanvas({ slide, width, preview = false, optics = !preview, paintWidth, empty = 'prompt', handlers }, ref) {
  const { state } = slide
  const unit = width / state.width
  const height = state.height * unit

  const palette = slidePalette(slide)
  const magic = magicBackgroundsFor(palette, state.magicSeed)
  const preset = currentBackground(state, magic)
  const pixels = paintWidth ?? (preview ? PREVIEW_PAINT_WIDTH : Math.min(state.width, STAGE_PAINT_WIDTH))
  const density = paintWidth ? paintWidth / width : typeof window === 'undefined' ? 1 : window.devicePixelRatio
  const background =
    (preset?.painting && paint(preset.painting, state, pixels)) ??
    (preset?.photo && photoBackdrop(preset.photo, { width: pixels, height: (pixels * state.height) / state.width }, preset.css)) ??
    preset?.css ??
    resolveBackground(state.backgroundId, { customColor: state.customColor, imageUrl: slide.backgroundImage, magic })
  const portrait = buildPortrait(state, state, preview ? 3 : 5)
  // useId output contains characters like ':' that break inside url(#…).
  const lensId = `lens${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const backgroundBlur = (portrait?.backdropBlur ?? 0) + state.bgBlur
  const grain = state.noise > 0 ? NOISE_KINDS.find((n) => n.id === state.noiseKind) : undefined

  const mark = watermarkParts(state)

  const showMockup = state.hasMockup && !state.hideMockup
  const showText = !state.hideText && state.texts.length > 0
  const hasShapes = state.sceneId === 'shapes'

  const group = placeDevices(state, slide.media.map((m) => m.aspect))
  /** Fills the canvas from the text down to the lower edge, at its real size. */
  const resting = restsOnEdge(state)
  const margin = MARGIN * Math.min(width, height)
  const side = textSide(state)
  const beside = side === 'left' || side === 'right'
  const paired = showText && showMockup
  /** The text goes over a resting mockup, in the middle of the room it leaves. */
  const crowned = paired && resting && !beside

  // The devices take their own space next to the text.
  const groupWidth = group.width * (width / 100) * (state.zoom / 100)
  const groupHeight = group.height * (width / 100) * (state.zoom / 100)
  // The lid of a laptop is as close to the text as anything else would be: its base reaches further, below.
  const hug = beside && state.count === 1 && findDevice(state.deviceId).kind === 'laptop' ? LAPTOP_LID : 1

  // The layout says how far off the middle the mockup is, but not along the
  // line it shares with the text: there it goes right after it.
  const place = placeAt(state.home, state.zoom)
  const dropped = { x: paired && beside ? (place.offsetX / 100) * width : 0, y: paired && !beside ? (place.offsetY / 100) * height : 0 }
  const offset = { x: (state.offsetX / 100) * width - dropped.x, y: (state.offsetY / 100) * height - dropped.y }
  const moved = strayOf(state)
  /** Rounding aside, how far it has been moved from the text. */
  const away = !paired ? 0 : side === 'left' ? moved.offsetX * (width / 100) : side === 'right' ? -moved.offsetX * (width / 100) : (side === 'top' ? moved.offsetY : -moved.offsetY) * (height / 100)
  const gap = crowned ? 1 : state.gapToMockup / 100
  const { cell: cellRef, start: startRef } = usePublishedLine({ width, height, side: paired ? side : null, margin, away, share: 1 / (1 + gap), dropped, standing: resting ? groupHeight : null })

  const groupTransform = [
    offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px)` : null,
    state.count > 1 ? buildTransform({ ...state, perspective: perspectiveLength(state.perspective, mockupEm(groupWidth, group.width / group.height)) }) : null,
  ].filter((t) => t && t !== 'none')

  const shapes = { state, width, spread: shapeSpread(state, (group.width * state.home.zoom) / 100), paired, mini: preview }
  const shadow = state.sceneId === 'shadow' && <div className="absolute inset-0 pointer-events-none" style={shadowLayer(state.sceneShadowId, state.sceneBlend, state.sceneOpacity, preview && width < 160)} />

  /** Room that grows with what is left of the line. */
  const room = (grow: number, least = 0, ref?: RefObject<HTMLDivElement | null>) => <div ref={ref} style={{ flex: `${grow} 0 0px`, [beside ? 'minWidth' : 'minHeight']: least }} />

  /**
   * Text and mockup share a line, and what they leave of it is dealt out in
   * proportion: as much before the text as after the mockup, and `gapToMockup`
   * of that between them. Once they do not fit, the text stays at its margin
   * and the mockup runs off the canvas.
   *
   * Under a portrait there are two of them, alike to the pixel: the scene keeps
   * the mockup and the other one the text, which the lens must not touch. The
   * same goes for the shapes that stand in front of the mockup.
   */
  const line = (part: 'both' | 'mockup' | 'text') => (
    <div
      className="absolute inset-0 flex pointer-events-none"
      style={{
        // The text always comes first, whichever edge the line starts from.
        flexDirection: showText ? DIRECTION[side] : 'column',
        alignItems: 'center',
        justifyContent: showText ? undefined : resting ? 'flex-end' : 'center',
        padding: !showText ? 0 : beside ? `${margin}px 0` : `0 ${margin}px`,
      }}
    >
      {showText && (
        <>
          {room(1, margin, part === 'text' ? undefined : startRef)}
          <TextBlock
            state={state}
            width={width}
            palette={palette}
            paintWidth={pixels * INK_SHARE}
            ghost={part === 'mockup'}
            follows={away !== 0}
            handlers={part === 'mockup' ? undefined : handlers}
          />
          {room(showMockup ? gap : 1, margin * (showMockup ? state.gapToMockup / 100 : 1))}
        </>
      )}
      {showMockup && (
        <div
          ref={part === 'text' ? undefined : cellRef}
          className="relative shrink-0"
          style={{
            width: groupWidth * hug,
            height: groupHeight,
            // Reaches the edge through the padding, and gives way to the text.
            ...(resting ? { flexShrink: 1, minHeight: 0, maxHeight: height - margin, ...(paired && beside ? { flexShrink: 0, alignSelf: 'flex-end', marginBottom: -margin } : null) } : null),
          }}
        >
          {part !== 'text' && (
            <div data-mockup className="absolute inset-0" style={{ transform: groupTransform.join(' ') || undefined }}>
              {group.devices.map((place, index) => (
                <DeviceView
                  key={index}
                  slide={slide}
                  index={index}
                  place={place}
                  width={width}
                  density={density}
                  preview={preview}
                  empty={empty}
                  background={background}
                  offset={offset}
                  handlers={handlers}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {paired && !crowned && room(1)}
    </div>
  )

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
            transform: backgroundBlur > 0 ? 'scale(1.1)' : undefined,
          }}
        />

        {portrait?.black && <div className="absolute inset-0 pointer-events-none" style={{ background: portrait.black }} />}

        {grain && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{ backgroundImage: grain.background, backgroundSize: `${grain.tile * unit}px`, opacity: (state.noise / 100) * 0.7, mixBlendMode: 'overlay' }}
          />
        )}

        {hasShapes && <ShapesLayer {...shapes} side="back" />}

        {state.sceneLayer === 'underlay' && shadow}

        {line(portrait || hasShapes ? 'mockup' : 'both')}
        {hasShapes && <ShapesLayer {...shapes} side="front" />}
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

      {/* In a preview the lines would be too thin to see, and grey it all out */}
      <Layers layers={buildVfxLayers(state.vfx, state.vfxIntensity, preview ? Math.max(unit, 0.4) : unit)} />

      {mark && (
        <div className="absolute pointer-events-none flex" style={watermarkPlacement(state.watermarkPosition, state.watermarkInset)}>
          <Watermark {...mark} size={34 * unit * (state.watermarkSize / 80)} watermarkStyle={state.watermarkStyle} watermarkTheme={state.watermarkTheme} />
        </div>
      )}
    </div>
  )
})

export const MockupCanvas = memo(Canvas)
