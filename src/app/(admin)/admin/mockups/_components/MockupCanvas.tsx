'use client'

/* eslint-disable @next/next/no-img-element */
// The watermark logo is an in-memory data URL; next/image adds nothing here.

import { forwardRef, memo, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import {
  NOISE_KINDS,
  SAFE_BOX,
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
  fitMockupWidth,
  fontFamily,
  isGradient,
  textReferenceWidth,
  mockupAspect,
  mockupEm,
  perspectiveLength,
  radiusLength,
  resolveBackground,
  resolveSlots,
  slidePalette,
  slotHeight,
  watermarkPlacement,
  type BackgroundPreset,
  type MockupState,
  type Slide,
  type SlotPlacement,
  type TextItem,
  type VfxLayer,
} from '@/lib/mockup'
import { DeviceFrame, type EmptyScreen } from './DeviceFrame'
import { paint } from './painter'
import { SHAPE_COLORS, ShapeView } from './Shapes'
import { buildShell } from './shells'

/** Pixels a painted background is drawn with while editing. */
const PREVIEW_PAINT_WIDTH = 420
const STAGE_PAINT_WIDTH = 1920

/** Margin around the text, and its distance to the mockup, in canvas widths. */
const TEXT_MARGIN = 0.09
/** Widest an automatic text block grows, in % of the canvas. */
const TEXT_MAX_WIDTH = { side: 42, stacked: 82 }

export type CanvasHandlers = {
  /** A file dropped straight onto one of the devices. */
  onDropSlot: (slot: number, file: File) => void
  onTextChange: (id: string, content: string) => void
  onTextSelect: (id: string) => void
  selectedTextId: string | null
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

function TextLine({ item, fontSize, textAlign, handlers }: { item: TextItem; fontSize: number; textAlign: MockupState['textAlign']; handlers?: CanvasHandlers }) {
  const ref = useRef<HTMLDivElement>(null)
  const editable = Boolean(handlers)

  // The browser owns the text while it is being typed: writing it back on every
  // keystroke would send the caret to the start.
  useLayoutEffect(() => {
    if (ref.current && ref.current.textContent !== item.content) ref.current.textContent = item.content
  }, [item.content, editable])

  const gradient = isGradient(item.fill)
  const style: CSSProperties = {
    fontFamily: fontFamily(item.fontId),
    fontSize,
    fontWeight: item.bold ? 700 : 400,
    fontStyle: item.italic ? 'italic' : 'normal',
    textTransform: item.uppercase ? 'uppercase' : 'none',
    lineHeight: fontSize > 0 && item.size >= 3.5 ? 1.08 : 1.35,
    letterSpacing: item.size >= 3.5 ? '-0.03em' : '-0.01em',
    textAlign,
    opacity: item.opacity / 100,
    whiteSpace: 'pre-wrap',
    maxWidth: '100%',
    overflowWrap: 'break-word',
    // Letter widths that scale exactly: the same slide is drawn at many sizes
    // (stage, thumbnails, export) and must break its lines in the same place.
    textRendering: 'geometricPrecision',
    // Descenders of a clipped gradient need the box to reach below them.
    paddingBottom: gradient ? '0.12em' : undefined,
    marginBottom: gradient ? '-0.12em' : undefined,
    ...(gradient
      ? { backgroundImage: item.fill, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent', caretColor: '#ffffff' }
      : { color: item.fill }),
  }

  if (!handlers) return <div style={style}>{item.content}</div>

  return (
    <div
      ref={ref}
      data-keep-popover
      role="textbox"
      aria-label="Texto de la diapositiva"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      className="pointer-events-auto cursor-text rounded-[0.12em] outline-offset-4 outline-white/60 hover:outline hover:outline-1 data-[selected=true]:outline data-[selected=true]:outline-1"
      data-selected={handlers.selectedTextId === item.id}
      style={{ ...style, minWidth: '0.5em' }}
      onPointerDown={(e) => e.stopPropagation()}
      onFocus={() => handlers.onTextSelect(item.id)}
      onClick={() => handlers.onTextSelect(item.id)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.currentTarget.blur()
      }}
      onInput={(e) => handlers.onTextChange(item.id, e.currentTarget.textContent ?? '')}
    />
  )
}

function TextBlock({ state, width, margin, handlers }: { state: MockupState; width: number; margin: CSSProperties; handlers?: CanvasHandlers }) {
  const side = state.textPosition === 'left' || state.textPosition === 'right'
  const alignment = { left: 'flex-start', center: 'center', right: 'flex-end' }[state.textAlign]
  const maxWidth = side ? TEXT_MAX_WIDTH.side : TEXT_MAX_WIDTH.stacked
  const reference = textReferenceWidth(width, (width * state.height) / state.width)
  return (
    <div
      className="relative flex flex-col shrink-0"
      style={{
        ...margin,
        zIndex: 10,
        gap: (state.textGap / 1000) * width,
        width: state.textWidth === null ? 'max-content' : (state.textWidth / 100) * width,
        maxWidth: state.textWidth === null ? (maxWidth / 100) * width : undefined,
        alignItems: state.textWidth === null ? alignment : 'stretch',
        // On the cross axis the block goes where its alignment says.
        alignSelf: side ? { start: 'flex-start', center: 'center', end: 'flex-end' }[state.textVerticalAlign] : alignment,
      }}
    >
      {state.texts.map((item) => (
        <TextLine key={item.id} item={item} textAlign={state.textAlign} fontSize={(item.size / 100) * reference * (state.textSize / 50)} handlers={handlers} />
      ))}
    </div>
  )
}

type DeviceViewProps = {
  slide: Slide
  index: number
  placement: SlotPlacement
  width: number
  preview: boolean
  empty: EmptyScreen
  background: string
  /** How far the composition has been dragged from its place, in px. */
  offset: { x: number; y: number }
  handlers?: CanvasHandlers
}

/** One device of the composition: placement, 3D, frame style and shadow. */
function DeviceView({ slide, index, placement, width, preview, empty, background, offset, handlers }: DeviceViewProps) {
  const { state } = slide
  const media = slide.media[index]
  const ref = deviceForSlot(state, index)
  const device = findDevice(ref.deviceId)
  const variant = device.variants.find((v) => v.id === ref.variantId) ?? device.variants[0]
  const height = (width * state.height) / state.width

  const aspect = mockupAspect(device, media.aspect)
  const percent = fitMockupWidth({
    canvasAspect: state.width / state.height,
    mockupAspect: aspect,
    zoom: state.zoom,
    box: { width: placement.scale, height: slotHeight(placement) },
  })
  const deviceWidth = (percent / 100) * width
  const em = mockupEm(deviceWidth, aspect)
  // Styles wrap the flat, media-shaped devices; physical ones keep their body.
  const flat = device.kind === 'screenshot' || device.kind === 'browser'
  const shell = flat ? buildShell(state.styleId, em) : null
  const radius = radiusLength(state.radius, em)
  const shadow = buildShadow(state.shadowMode, state.shadowOpacity, slidePalette(slide)[0] ?? null, em, { x: state.lightX, y: state.lightY })
  const x = (placement.x / 100) * width
  const y = (placement.y / 100) * height

  const frame = (
    <DeviceFrame
      device={device}
      variant={variant}
      image={preview ? (media.thumb ?? media.image) : media.image}
      radius={radius}
      em={em}
      // With a frame style, the shadow belongs to the frame's outline instead.
      shadow={shell ? 'none' : shadow}
      light={buildLightOverlay(state.lightAngle, state.lightIntensity)}
      empty={empty}
    />
  )

  const outerShadow = shell && [shell.outer, shadow].filter((v) => v && v !== 'none').join(', ')
  const outerRadius = shell ? (radius > 0 ? radius + shell.padding : 0) : 0

  return (
    <div className="absolute left-1/2 top-1/2" style={{ transform: `translate(${x}px, ${y}px)`, zIndex: placement.z ?? index }}>
      <div
        // Only the device itself catches pointer and drop events, so overlapping
        // slots never steal each other's drops. data-slot tells the editor which
        // device a click landed on.
        data-slot={index}
        className={handlers ? (media.image ? 'pointer-events-auto' : 'pointer-events-auto cursor-pointer') : undefined}
        title={handlers && !media.image ? 'Haz clic para elegir una captura' : undefined}
        style={{ width: deviceWidth, transform: 'translate(-50%, -50%)' }}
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
            transform: buildTransform({
              rotateX: state.rotateX + placement.rotateX,
              rotateY: state.rotateY + placement.rotateY,
              rotateZ: state.rotateZ + placement.rotateZ,
              perspective: perspectiveLength(state.perspective, em),
            }),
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
                      top: `calc(${deviceWidth / aspect / 2 + shell.padding - offset.y - y}px - var(--cell-y, ${height / 2}px))`,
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
  const background =
    (painting && paint(painting, state, paintWidth ?? (preview ? PREVIEW_PAINT_WIDTH : Math.min(state.width, STAGE_PAINT_WIDTH)))) ??
    resolveBackground(state.backgroundId, { customColor: state.customColor, imageUrl: slide.backgroundImage, magic })
  const portrait = buildPortrait(state.portraitMode, state.portraitIntensity)
  const backgroundBlur = portrait.blur + state.bgBlur
  const shadowScene = state.sceneId === 'shadow' ? findShadowScene(state.sceneShadowId) : null
  const brand = analysePalette(palette).brand
  const shapeColors: [string, string] = brand.length ? [brand[0], brand[1] ?? SHAPE_COLORS[1]] : SHAPE_COLORS
  const grain = state.noise > 0 ? NOISE_KINDS.find((n) => n.id === state.noiseKind) : undefined

  const placements = resolveSlots(state.count, state.arrangementId)
  const showMockup = state.hasMockup && !state.hideMockup
  const showText = !state.hideText && state.texts.length > 0

  // A lone device takes its own space next to the text; a group takes the box
  // it is arranged in. Zoom is left out, so zooming never pushes the text.
  const lone = deviceForSlot(state, 0)
  const loneAspect = mockupAspect(findDevice(lone.deviceId), slide.media[0].aspect)
  const cellWidth =
    state.count === 1
      ? (fitMockupWidth({ canvasAspect: state.width / state.height, mockupAspect: loneAspect, zoom: 100 }) / 100) * width
      : (SAFE_BOX.width / 100) * width
  const cellHeight = state.count === 1 ? cellWidth / loneAspect : (SAFE_BOX.height / 100) * height
  usePublishedCentre(cellRef)

  const offsetX = (state.offsetX / 100) * width
  const offsetY = (state.offsetY / 100) * height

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
          put at its margin while the mockup runs off the canvas. */}
      <div
        className="absolute inset-0 flex pointer-events-none"
        style={{
          flexDirection: direction,
          alignItems: 'center',
          justifyContent: showText ? 'flex-start' : 'center',
          padding: showText ? TEXT_MARGIN * width : 0,
          gap: showText && showMockup ? (TEXT_MARGIN * width * state.textMockupGap) / 100 : 0,
        }}
      >
        {showText && (
          <TextBlock state={state} width={width} handlers={handlers} margin={{ [start]: 'auto', ...(showMockup ? null : { [end]: 'auto' }) }} />
        )}
        {showMockup && (
          <div ref={cellRef} className="relative shrink-0" style={{ width: cellWidth, height: cellHeight, ...(showText ? { [end]: 'auto' } : null) }}>
            <div className="absolute inset-0" style={{ transform: offsetX || offsetY ? `translate(${offsetX}px, ${offsetY}px)` : undefined }}>
              {placements.map((placement, index) => (
                <DeviceView
                  key={index}
                  slide={slide}
                  index={index}
                  placement={placement}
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
