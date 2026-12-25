// Pure functions that turn the editor state into CSS values and numbers.

import {
  BACKGROUND_CATEGORIES,
  findBackground,
  findDevice,
  type BackgroundPreset,
  type DevicePreset,
  type ExportFormat,
  type ShadowMode,
} from './catalog'
import { deviceArt } from './art'
import { DEFAULT_WINDOW, browserBar, windowRatio, type WindowOptions } from './browser'
import type { FilmFormat } from './film-file'
import { CUSTOM_GRADIENT_ID, gradientPainting } from './gradient'
import { SAFE_BOX, arrange, type Group } from './layouts'
import { paintingFallback } from './painting'
import { currentArrangement, deviceForSlot, restsOnEdge, type MockupState } from './state'

/** Used by adaptive devices before an image has been dropped in. */
export const PLACEHOLDER_ASPECT = 4 / 3

/**
 * Lengths on the mockup (radius, shadow, frame) are measured in `em`s tied to
 * its width, so they keep their proportions at any zoom.
 */
const EMS_PER_WIDTH = 34.28
/** Distance to the viewer at 100 % perspective, in mockup widths. */
const PERSPECTIVE_WIDTHS = 2.92

/** @param width Width of the device. @param aspect Its width / height. */
export function mockupEm(width: number, aspect: number): number {
  // A phone's width says little about how big it looks; its height does.
  return Math.max(width, (width / aspect) * 0.75) / EMS_PER_WIDTH
}

/** Radius setting (0-60) as a length, given the mockup's em. */
export const radiusLength = (radius: number, em: number) => radius * 0.06 * em

export function perspectiveLength(percent: number, em: number): number | null {
  if (percent <= 0) return null
  return Math.round((PERSPECTIVE_WIDTHS * EMS_PER_WIDTH * em * 100) / percent)
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

export function hexToRgba(hex: string, alpha: number): string {
  let value = hex.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(value)) value = value.split('').map((c) => c + c).join('')
  if (!/^[0-9a-f]{6}$/i.test(value)) return `rgba(0, 0, 0, ${alpha})`
  const n = parseInt(value, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/**
 * A zeroed 3D transform still forces the browser onto a composited layer, and
 * that resampling shows up as blur in the export — so no rotation means none.
 */
export function buildTransform({
  rotateX,
  rotateY,
  rotateZ,
  perspective,
}: Pick<MockupState, 'rotateX' | 'rotateY' | 'rotateZ'> & {
  /** Distance in px, or null for a flat projection. */
  perspective: number | null
}): string {
  if (rotateX === 0 && rotateY === 0 && rotateZ === 0) return 'none'
  return `${perspective ? `perspective(${perspective}px) ` : ''}rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg)`
}

/** Layers of each shadow as [offset, blur, spread], in ems of the mockup. */
const SHADOW_LAYERS: Record<Exclude<ShadowMode, 'none'>, [number, number, number][]> = {
  spread: [
    [0.553, 0.66, -1],
    [1.66, 1.98, -1],
    [3.32, 3.96, -1],
    [5.53, 6.6, -1],
  ],
  hug: [
    [0.1, 0.2, 0],
    [0.35, 0.9, -0.1],
  ],
  // The one of a window on a desk: a hairline, a contact and a long fall.
  realistic: [
    [0, 0.03, 0.025],
    [0.16, 0.4, -0.08],
    [0.5, 1.1, -0.1],
    [1.2, 2.4, -0.35],
  ],
  adaptive: [
    [0.8, 1.6, -0.4],
    [2.2, 5, -0.6],
  ],
}

/** Vertical position of the light for which the layers above are measured. */
const REFERENCE_LIGHT = 0.4

/** One of the shadows of a box-shadow, in px. */
export type ShadowLayer = { x: number; y: number; blur: number; spread: number; color: string }

/**
 * @param adaptiveColor Dominant colour of the screenshot, used by the adaptive
 *   mode; null until an image has been analysed.
 * @param em Size of one mockup em in on-screen px.
 * @param light Where the light comes from; the shadow falls the opposite way.
 */
export function shadowLayers(
  mode: ShadowMode,
  opacity: number,
  adaptiveColor: string | null,
  em = 1,
  light: { x: number; y: number } = { x: 0, y: -REFERENCE_LIGHT },
): ShadowLayer[] {
  if (mode === 'none' || opacity <= 0) return []
  const alpha = Number(Math.min(1, opacity / 100).toFixed(2))
  const directionX = -light.x / REFERENCE_LIGHT
  const directionY = -light.y / REFERENCE_LIGHT
  const color =
    mode === 'adaptive' && adaptiveColor ? hexToRgba(adaptiveColor, Math.min(0.95, Number((alpha * 1.4).toFixed(2)))) : `rgba(0, 0, 0, ${alpha})`

  return SHADOW_LAYERS[mode].map(([offset, blur, spread]) => ({ x: offset * directionX * em, y: offset * directionY * em, blur: blur * em, spread: spread * em, color }))
}

const roundPx = (value: number) => `${Math.round(value * 100) / 100 || 0}px`

export const boxShadow = (layers: ShadowLayer[]): string =>
  layers.map(({ x, y, blur, spread, color }) => `${roundPx(x)} ${roundPx(y)} ${roundPx(blur)} ${roundPx(spread)} ${color}`).join(', ') || 'none'

export const buildShadow = (...look: Parameters<typeof shadowLayers>): string => boxShadow(shadowLayers(...look))

/**
 * Longest blur a box-shadow is drawn with, in pixels of the screen or of the
 * file. Chrome cuts it there without a word, and in 4K a big window needs twice
 * as much: its shadow came out shorter than on screen.
 */
const MAX_BOX_BLUR = 250

/** Tells the layers a box-shadow can draw from those too wide for it. */
export function splitShadow(layers: ShadowLayer[], density: number): { boxed: ShadowLayer[]; wide: ShadowLayer[] } {
  const isWide = ({ blur }: ShadowLayer) => blur * density > MAX_BOX_BLUR
  return { boxed: layers.filter((layer) => !isWide(layer)), wide: layers.filter(isWide) }
}

/** A clip-path that shows what is around a rounded box and hides what is behind it. */
export function clipAround({ width, height, radius, inset = 0 }: { width: number; height: number; radius: number; inset?: number }): string {
  const round = (value: number) => Math.round(value * 100) / 100
  const far = Math.ceil(width + height) * 2
  const r = round(Math.max(0, Math.min(radius, width / 2, height / 2) - inset))
  const [left, top, right, bottom] = [inset, inset, width - inset, height - inset].map(round)
  const corner = (x: number, y: number) => `A${r} ${r} 0 0 1 ${round(x)} ${round(y)}`
  return `path(evenodd, "M${-far} ${-far}H${far * 2}V${far * 2}H${-far}Z M${round(left + r)} ${top}H${round(right - r)}${corner(right, top + r)}V${round(bottom - r)}${corner(right - r, bottom)}H${round(left + r)}${corner(left, bottom - r)}V${round(top + r)}${corner(left + r, top)}Z")`
}

/**
 * A mask that uncovers something from its left, with a soft edge. What sticks
 * out of it on either side, such as a shadow, comes and goes with that side.
 *
 * On the page nothing is masked out of the box of an element, so the box has to
 * be large enough for all of that.
 *
 * @param part How much of it is in sight, from 0 to 1.
 * @param soft How much of it the edge takes.
 * @param from Where it starts, from the left of the box, and @param length what it measures, both in CSS.
 */
export function uncovering(part: number, soft: number, from: string, length: string): string {
  const edge = part * (1 + soft)
  const stops = [0, edge - soft, edge, 1].filter((at) => at >= 0 && at <= 1)
  return `linear-gradient(90deg, ${stops.map((at) => `rgb(0 0 0 / ${clampNumber((edge - at) / soft, 0, 1)}) calc(${from} + ${at} * ${length})`).join(', ')})`
}

/** A glossy highlight laid over the screen, like light catching the glass. */
export function buildLightOverlay(angle: number, intensity: number): string {
  if (intensity <= 0) return 'none'
  const alpha = Number(((intensity / 100) * 0.5).toFixed(2))
  return `linear-gradient(${angle}deg, rgba(255, 255, 255, ${alpha}) 0%, rgba(255, 255, 255, 0) 45%, rgba(255, 255, 255, 0) 100%)`
}

/** The background in use, or undefined when it is a plain colour, an image or none. */
export function currentBackground(state: Pick<MockupState, 'backgroundId' | 'customGradient' | 'width' | 'height'>, magic: BackgroundPreset[]): BackgroundPreset | undefined {
  if (state.backgroundId === CUSTOM_GRADIENT_ID) {
    const painting = gradientPainting(state.customGradient, state)
    return { id: CUSTOM_GRADIENT_ID, label: 'Degradado propio', css: paintingFallback(painting), painting }
  }
  return magic.find((m) => m.id === state.backgroundId) ?? findBackground(state.backgroundId)
}

/** What a background is made of: nothing, colours or a picture. */
export function backgroundSort(backgroundId: string): 'none' | 'color' | 'image' {
  if (backgroundId === 'transparent') return 'none'
  return backgroundId === 'image' || findBackground(backgroundId)?.thumb ? 'image' : 'color'
}

export type BackgroundContext = {
  customColor: string
  /** Data URL of the uploaded background image, if any. */
  imageUrl: string | null
  /** Backgrounds generated from the screenshot's palette. */
  magic: BackgroundPreset[]
}

export function resolveBackground(backgroundId: string, ctx: BackgroundContext): string {
  const fallback = BACKGROUND_CATEGORIES[1].presets[0].css

  if (backgroundId === 'transparent') return 'transparent'
  if (backgroundId === 'color') return ctx.customColor
  if (backgroundId === 'image') {
    return ctx.imageUrl ? `url("${ctx.imageUrl}") center / cover no-repeat` : fallback
  }
  if (backgroundId.startsWith('magic-')) {
    return ctx.magic.find((m) => m.id === backgroundId)?.css ?? fallback
  }
  return findBackground(backgroundId)?.css ?? fallback
}

/**
 * Overall width / height of a device, frame included.
 *
 * @param imageAspect Width / height of the screenshot, used by the devices that
 *   adapt to their media; null while the canvas is still empty.
 * @param look What changes the outline of a browser window, and whether the
 *   device lies on its side.
 */
export function mockupAspect(device: DevicePreset, imageAspect: number | null, { landscape, ...look }: WindowOptions & { variantId?: string; landscape?: boolean } = DEFAULT_WINDOW): number {
  if (landscape) return 1 / mockupAspect(device, imageAspect, look)
  const art = deviceArt(device, look.variantId)
  if (art) return 1000 / art.height
  const media = imageAspect ?? PLACEHOLDER_ASPECT
  if (device.kind !== 'browser') return media
  return 1 / (1 / (windowRatio(look.ratio) ?? media) + browserBar(look.variantId ?? device.variants[0].id, look.scale))
}

/** Width / height of the screen itself, or null when it takes the shape of its screenshot. */
export function screenAspect(device: DevicePreset, { landscape = false, ratio = DEFAULT_WINDOW.ratio }: { landscape?: boolean; ratio?: string } = {}): number | null {
  if (!device.screen) return device.kind === 'browser' ? windowRatio(ratio) : null
  const { width, height } = device.screen
  return landscape ? height / width : width / height
}

/** Whether a shadow suits a device: around a stand or a band it would give away that the device is flat. */
export function castsShadow(device: DevicePreset, variantId: string): boolean {
  const art = deviceArt(device, variantId)
  return !art || art.corner !== undefined
}

/** Radius of the corners of a device with a body, in widths of the device standing up. */
export const bodyCorner = (device: DevicePreset, variantId: string): number => (deviceArt(device, variantId)?.corner ?? 0) / 1000

/** The window settings of a slide, as the frames take them. */
export const windowOptions = (state: Pick<MockupState, 'windowScale' | 'windowRatio'>): WindowOptions => ({ scale: state.windowScale, ratio: state.windowRatio })

/** Overall width / height of the device that sits in a slot. */
export function slotAspect(state: MockupState, slot: number, imageAspect: number | null): number {
  const { deviceId, variantId, landscape } = deviceForSlot(state, slot)
  return mockupAspect(findDevice(deviceId), imageAspect, { ...windowOptions(state), variantId, landscape })
}

/**
 * Width of the mockup as a percentage of the canvas width, such that it fits
 * the safe box at zoom 100 and scales linearly from there.
 *
 * @param box Share of the safe box a device may take, for shared canvases.
 */
export function fitMockupWidth({
  canvasAspect,
  mockupAspect,
  zoom,
  box = { width: 1, height: 1 },
}: {
  canvasAspect: number
  mockupAspect: number
  zoom: number
  box?: { width: number; height: number }
}): number {
  const byWidth = SAFE_BOX.width * box.width
  const byHeight = (SAFE_BOX.height * box.height * mockupAspect) / canvasAspect
  return Math.round(Math.min(byWidth, byHeight) * zoom) / 100
}

/**
 * Every device of a slide in its place at zoom 100. Lengths are in % of the
 * canvas width, also the vertical ones.
 *
 * @param imageAspects Width / height of the screenshot of each device.
 */
export function placeDevices(state: MockupState, imageAspects: (number | null)[]): Group {
  const canvasAspect = state.width / state.height
  const subjects = Array.from({ length: state.count }, (_, i) => ({ kind: findDevice(deviceForSlot(state, i).deviceId).kind, aspect: slotAspect(state, i, imageAspects[i] ?? null) }))
  const arrangement = currentArrangement(state)
  if (arrangement) return arrange(arrangement, subjects, canvasAspect)

  const [{ aspect }] = subjects
  // Whatever does not fit of a page standing on the edge runs off the canvas.
  const width = fitMockupWidth({ canvasAspect, mockupAspect: aspect, zoom: 100, box: { width: 1, height: restsOnEdge(state) ? Infinity : 1 } })
  return { width, height: width / aspect, devices: [{ x: 0, y: 0, width, rotateX: 0, rotateY: 0, rotateZ: 0, z: 0 }] }
}

export function resolveOutputSize(width: number, height: number, scale: number) {
  return { width: width * scale, height: height * scale }
}

/**
 * html-to-image scales the rendered node by a pixel ratio, so the ratio is
 * whatever turns the on-screen width into the requested output width.
 */
export function resolvePixelRatio(nodeWidth: number, targetWidth: number): number {
  if (!nodeWidth || !Number.isFinite(nodeWidth)) return 1
  return targetWidth / nodeWidth
}

export function qualityLabel(outputWidth: number): string {
  if (outputWidth >= 5000) return '6K'
  if (outputWidth >= 3000) return '4K'
  if (outputWidth >= 1800) return 'FHD'
  return 'HD'
}

export function formatResolution(size: { width: number; height: number }): string {
  return `${size.width} × ${size.height}`
}

export function formatScreen({ screen }: DevicePreset, landscape = false): string {
  if (!screen) return 'Se adapta a la imagen'
  return formatResolution(landscape ? { width: screen.height, height: screen.width } : screen)
}

export function exportFileName(date: Date, format: ExportFormat | FilmFormat, index?: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  const order = index === undefined ? '' : `-${index + 1}`
  return `mockup-${stamp}${order}.${format === 'jpeg' ? 'jpg' : format}`
}
