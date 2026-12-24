'use client'

/* eslint-disable @next/next/no-img-element */
// The watermark logo is an in-memory data URL; next/image adds nothing here.

import { forwardRef, memo, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import {
  NOISE_KINDS,
  analysePalette,
  buildLightOverlay,
  buildMagicBackgrounds,
  buildPortrait,
  buildShadow,
  buildShapes,
  buildTransform,
  buildVfxLayers,
  deviceForSlot,
  findBackground,
  findDevice,
  findShadowScene,
  mockupEm,
  perspectiveLength,
  placeDevices,
  radiusLength,
  resolveBackground,
  restsOnEdge,
  shadowModeFor,
  slidePalette,
  slotAspect,
  watermarkPlacement,
  windowOptions,
  windowRadius,
  type BackgroundPreset,
  type MockupState,
  type PlacedDevice,
  type Slide,
  type VfxLayer,
} from '@/lib/mockup'
import { DeviceFrame, type EmptyScreen } from './DeviceFrame'
import { paint } from './painter'
import { SHAPE_COLORS, ShapeView } from './Shapes'
import { buildShell, buildWindowShell } from './shells'
import { TextBlock, type TextHandlers } from './TextView'

/** Pixels a painted background is drawn with while editing. */
const PREVIEW_PAINT_WIDTH = 420
const STAGE_PAINT_WIDTH = 1920
/** Part of the canvas a title takes, for the inks that fill its letters. */
const INK_SHARE = 0.5

/** Margin around the text, and its distance to the mockup, in canvas widths. */
const TEXT_MARGIN = 0.09
/** Part of the canvas a page that stands on its lower edge fills. */
const RESTING_SHARE = 0.88

export type CanvasHandlers = TextHandlers & {
  /** A file dropped straight onto one of the devices. */
  onDropSlot: (slot: number, file: File) => void
}

type Props = {
  slide: Slide
  /** On-screen width, in px. Everything else derives from it. */
  width: number
  /** Uses the reduced copy of the screenshots. */
  preview?: boolean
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

/** Visual treatment of the watermark for each style and theme. */
function watermarkStyle(state: MockupState, unit: number): CSSProperties {
  const dark = state.watermarkTheme === 'dark'
  const u = unit * (state.watermarkSize / 80)
  const base: CSSProperties = { color: dark ? '#0a0a0a' : '#ffffff', fontSize: 34 * u, fontWeight: 500, lineHeight: 1, letterSpacing: '-0.01em' }

  switch (state.watermarkStyle) {
    case 'shadow':
      return { ...base, textShadow: `0 ${2 * unit}px ${12 * unit}px rgba(0, 0, 0, ${dark ? 0.2 : 0.6})` }
    case 'glass':
      return {
        ...base,
        padding: `${14 * u}px ${24 * u}px`,
        borderRadius: 999,
        background: dark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.28)',
        boxShadow: `inset 0 0 0 ${1.5 * unit}px ${dark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(255, 255, 255, 0.25)'}`,
      }
    case 'badge':
      return {
        ...base,
        color: dark ? '#ffffff' : '#0a0a0a',
        padding: `${14 * u}px ${26 * u}px`,
        borderRadius: 999,
        background: dark ? '#0a0a0a' : '#ffffff',
        boxShadow: `0 ${4 * unit}px ${18 * unit}px rgba(0, 0, 0, 0.25)`,
      }
    default:
      return { ...base, opacity: 0.85 }
  }
}

type DeviceViewProps = {
  slide: Slide
  index: number
  place: PlacedDevice
  width: number
  preview: boolean
  empty: EmptyScreen
  background: string
  /** How far the composition has been dragged from its place, in px. */
  offset: { x: number; y: number }
  handlers?: CanvasHandlers
}

/** One device of the composition: placement, 3D, frame style and shadow. */
function DeviceView({ slide, index, place, width, preview, empty, background, offset, handlers }: DeviceViewProps) {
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
  // Most of a long page standing on the edge is out of sight: it does not count.
  const em = mockupEm(deviceWidth, resting ? Math.max(1, aspect) : aspect)
  // Styles wrap the screenshot; every other device keeps its own body.
  const shell = device.kind === 'screenshot' ? buildShell(state.styleId, em) : device.kind === 'browser' ? buildWindowShell(variant.id, em) : null
  const radius = device.kind === 'browser' ? windowRadius(variant.id, state.windowScale) * deviceWidth : radiusLength(state.radius, em)
  // On its side, the device turns its shadow with it: the light turns back.
  const light = ref.landscape ? { x: -state.lightY, y: state.lightX } : { x: state.lightX, y: state.lightY }
  const shadow = buildShadow(shadowModeFor(device.kind, state.shadowMode), state.shadowOpacity, slidePalette(slide)[0] ?? null, em, light)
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
      radius={resting ? `${radius}px ${radius}px 0 0` : radius}
      em={em}
      look={windowOptions(state)}
      url={state.windowUrl}
      // With a frame style, the shadow belongs to the frame's outline instead.
      shadow={shell ? 'none' : shadow}
      light={buildLightOverlay(state.lightAngle, state.lightIntensity)}
      empty={empty}
    />
  )

  const outerShadow = shell && [shell.outer, shadow].filter((v) => v && v !== 'none').join(', ')
  const outerRadius = shell ? (radius > 0 ? radius + shell.padding : 0) : 0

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
        title={handlers && !media.image ? 'Haz clic para elegir una captura' : undefined}
        style={{ width: deviceWidth, transform: `translate(-50%, ${resting ? 0 : -50}%)` }}
        onDragOver={handlers ? (e) => e.preventDefault() : undefined}
        onDrop={
          handlers
            ? (e) => {
                const file = e.dataTransfer.files[0]
                if (!file) return
                e.preventDefault()
                e.stopPropagation()
                handlers.onDropSlot(index, file)
              }
            : undefined
        }
      >
        <div
          style={{
            transform: buildTransform({ ...turn, perspective: perspectiveLength(state.perspective, em) }),
            // A long page turns around the part of it that is in sight.
            transformOrigin: resting ? `50% ${Math.min(deviceHeight, height * RESTING_SHARE) / 2}px` : undefined,
          }}
        >
          {shell ? (
            <div className="relative" style={{ margin: -shell.padding, padding: shell.padding, borderRadius: outerRadius, boxShadow: outerShadow || undefined }}>
              <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: outerRadius }}>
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
            frame
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Publishes where the centre of `cell` falls on the canvas as CSS variables,
 * so the glass frames can line their backdrop up when a text pushes them off
 * the middle. Straight to the DOM: it is layout, and needs no second render.
 */
function usePublishedCentre(cell: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const node = cell.current
    if (!node) return
    node.style.setProperty('--cell-x', `${node.offsetLeft + node.offsetWidth / 2}px`)
    node.style.setProperty('--cell-y', `${node.offsetTop + node.offsetHeight / 2}px`)
  })
}

const Canvas = forwardRef<HTMLDivElement, Props>(function MockupCanvas({ slide, width, preview = false, paintWidth, empty = 'prompt', handlers }, ref) {
  const { state } = slide
  const unit = width / state.width
  const height = state.height * unit
  const cellRef = useRef<HTMLDivElement>(null)

  const palette = slidePalette(slide)
  const magic = magicBackgroundsFor(palette, state.magicSeed)
  const painting = (magic.find((m) => m.id === state.backgroundId) ?? findBackground(state.backgroundId))?.painting
  const pixels = paintWidth ?? (preview ? PREVIEW_PAINT_WIDTH : Math.min(state.width, STAGE_PAINT_WIDTH))
  const background =
    (painting && paint(painting, state, pixels)) ??
    resolveBackground(state.backgroundId, { customColor: state.customColor, imageUrl: slide.backgroundImage, magic })
  const portrait = buildPortrait(state.portraitMode, state.portraitIntensity)
  const backgroundBlur = portrait.blur + state.bgBlur
  const shadowScene = state.sceneId === 'shadow' ? findShadowScene(state.sceneShadowId) : null
  const brand = analysePalette(palette).brand
  const shapeColors: [string, string] = brand.length ? [brand[0], brand[1] ?? SHAPE_COLORS[1]] : SHAPE_COLORS
  const grain = state.noise > 0 ? NOISE_KINDS.find((n) => n.id === state.noiseKind) : undefined

  const showMockup = state.hasMockup && !state.hideMockup
  const showText = !state.hideText && state.texts.length > 0

  // The devices take their own space next to the text. Zoom is left out, so
  // zooming never pushes the text.
  const group = placeDevices(state, slide.media.map((m) => m.aspect))
  /** Fills the canvas from the text down to the lower edge, at its real size. */
  const resting = restsOnEdge(state)
  const cellUnit = (width / 100) * (resting ? state.zoom / 100 : 1)
  const cellWidth = group.width * cellUnit
  const cellHeight = group.height * cellUnit
  usePublishedCentre(cellRef)

  const offsetX = (state.offsetX / 100) * width
  const offsetY = (state.offsetY / 100) * height
  const groupTransform = [
    offsetX || offsetY ? `translate(${offsetX}px, ${offsetY}px)` : null,
    state.count > 1 ? buildTransform({ ...state, perspective: perspectiveLength(state.perspective, mockupEm(group.width * (width / 100), group.width / group.height)) }) : null,
  ].filter((t) => t && t !== 'none')

  const shadowLayer = shadowScene && (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{
        background: shadowScene.css,
        filter: `blur(${shadowScene.blur * unit * 2}px)`,
        mixBlendMode: 'multiply',
        opacity: Math.min(1, state.sceneOpacity / 50),
        transform: shadowScene.transform ?? 'scale(1.15)',
      }}
    />
  )

  // The text always comes first, whichever edge the line starts from.
  const [direction, start, end] = (
    {
      left: ['row', 'marginLeft', 'marginRight'],
      right: ['row-reverse', 'marginRight', 'marginLeft'],
      top: ['column', 'marginTop', 'marginBottom'],
      bottom: ['column-reverse', 'marginBottom', 'marginTop'],
    } as const
  )[state.textPosition]
  /** The text goes over a resting mockup, in the middle of the room it leaves. */
  const crowned = resting && direction === 'column'
  /** Text and mockup share the canvas out instead of standing together. */
  const spread = state.textSpread && showText && showMockup && !crowned
  const margin = showText ? TEXT_MARGIN * width * (spread ? 0.4 : 1) : 0

  return (
    <div ref={ref} className="relative overflow-hidden" style={{ width, height, contain: 'strict', fontFamily: 'var(--font-studio), system-ui, sans-serif' }}>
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

      <Layers layers={portrait.behind} />

      {grain && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ backgroundImage: grain.background, backgroundSize: `${grain.tile * unit}px`, opacity: (state.noise / 100) * 0.7, mixBlendMode: 'overlay' }}
        />
      )}

      {state.sceneId === 'shapes' && (
        <div className="absolute inset-0 pointer-events-none">
          {buildShapes({ composition: state.shapesComposition, kind: state.shapesKind, seed: state.shapesSeed }).map((item, i) => (
            <ShapeView key={i} item={item} colors={shapeColors} />
          ))}
        </div>
      )}

      {state.sceneLayer === 'underlay' && shadowLayer}

      {/* Text and mockup share a flex line. The outer auto margins centre the
          pair while it fits; once it does not, they collapse and the text stays
          put at its margin while the mockup runs off the canvas. Spread out,
          each one is centred in its own share instead. */}
      <div
        className="absolute inset-0 flex pointer-events-none"
        style={{
          flexDirection: showText ? direction : 'column',
          alignItems: 'center',
          justifyContent: spread ? 'space-evenly' : showText ? 'flex-start' : resting ? 'flex-end' : 'center',
          padding: margin,
          gap: showText && showMockup ? (TEXT_MARGIN * width * state.textMockupGap) / 100 : 0,
        }}
      >
        {showText && (
          <TextBlock state={state} width={width} palette={palette} paintWidth={pixels * INK_SHARE} handlers={handlers} marginStart={spread ? undefined : start} marginEnd={showMockup && !crowned ? undefined : end} />
        )}
        {showMockup && (
          <div
            ref={cellRef}
            className="relative shrink-0"
            style={{
              width: cellWidth,
              height: cellHeight,
              ...(showText && !spread && !crowned ? { [end]: 'auto' } : null),
              // Reaches the edge through the padding, and gives way to the text.
              ...(resting ? { flexShrink: showText && !crowned ? 0 : 1, minHeight: 0, maxHeight: height - TEXT_MARGIN * width, marginBottom: -margin, alignSelf: showText && !crowned ? 'flex-end' : undefined } : null),
            }}
          >
            <div className="absolute inset-0" style={{ transform: groupTransform.join(' ') || undefined }}>
              {group.devices.map((place, index) => (
                <DeviceView
                  key={index}
                  slide={slide}
                  index={index}
                  place={place}
                  width={width}
                  preview={preview}
                  empty={empty}
                  background={background}
                  offset={{ x: offsetX, y: offsetY }}
                  handlers={handlers}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {state.sceneLayer === 'overlay' && shadowLayer}

      {state.vignette > 0 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at center, rgba(0, 0, 0, 0) 50%, rgba(0, 0, 0, ${(state.vignette / 100) * 0.75}) 100%)` }}
        />
      )}

      <Layers layers={portrait.above} />
      <Layers layers={buildVfxLayers(state.vfx, state.vfxIntensity)} />

      {state.watermarkEnabled && (state.watermarkImage || state.watermarkText.trim()) && (
        <div className="absolute pointer-events-none whitespace-nowrap" style={{ ...watermarkPlacement(state.watermarkPosition, state.watermarkInset), ...watermarkStyle(state, unit) }}>
          {state.watermarkImage ? (
            <img src={state.watermarkImage} alt="" style={{ height: 48 * unit * (state.watermarkSize / 80), width: 'auto', display: 'block' }} />
          ) : (
            state.watermarkText
          )}
        </div>
      )}
    </div>
  )
})

export const MockupCanvas = memo(Canvas)
