import { DEFAULT_WINDOW } from './browser'
import type { BorderId, ExportFormat, SceneId, ShadowMode, StyleId } from './catalog'
import type { NoiseKind, PortraitMode, ShapeKind, VfxId, WatermarkPosition, WatermarkStyle } from './effects'
import type { TextAlign, TextItem, TextPosition, TextVerticalAlign } from './text'

export type DeviceCount = 1 | 2 | 3

export type DeviceRef = { deviceId: string; variantId: string }

export type MockupState = {
  // Mockup tab
  deviceId: string
  variantId: string
  /** Device of each slot when it differs from the main one, indexed by slot. */
  slotDevices: (DeviceRef | null)[]
  styleId: StyleId
  borderId: BorderId
  radius: number
  shadowMode: ShadowMode
  shadowOpacity: number
  /** Where the light comes from, -1 to 1 on each axis; shadows fall away from it. */
  lightX: number
  lightY: number
  /** Angle of the reflection laid over the screen. */
  lightAngle: number
  /** 0 disables the light reflection. */
  lightIntensity: number
  /** Browser windows: size of their controls in %, shape and address. */
  windowScale: number
  windowRatio: string
  windowUrl: string
  /** False once the mockup is removed from the slide, e.g. a text-only slide. */
  hasMockup: boolean
  hideMockup: boolean
  // Text tab
  texts: TextItem[]
  hideText: boolean
  /** Scale of the whole text block, 50 = the size each line declares. */
  textSize: number
  /** Space between lines, in tenths of the canvas width percentage. */
  textGap: number
  textPosition: TextPosition
  textAlign: TextAlign
  textVerticalAlign: TextVerticalAlign
  /** Width of the block in % of the canvas, or null to fit its content. */
  textWidth: number | null
  /** Space between text and mockup, 100 = the default gap. */
  textMockupGap: number
  /** Shares the canvas out evenly instead of keeping text and mockup together. */
  textSpread: boolean
  // Frame tab
  sizeId: string
  width: number
  height: number
  /** A catalogue preset id, or one of: transparent, color, image, magic-*. */
  backgroundId: string
  /** Version of the Magic background; each one deals the colours again. */
  magicSeed: number
  customColor: string
  portraitMode: PortraitMode
  /** Strength of the portrait effect, 0-100. */
  portraitIntensity: number
  watermarkEnabled: boolean
  watermarkText: string
  /** Data URL of a logo used instead of the text, if any. */
  watermarkImage: string | null
  watermarkStyle: WatermarkStyle
  watermarkTheme: 'light' | 'dark'
  watermarkPosition: WatermarkPosition
  /** Relative size, 100 = the default size. */
  watermarkSize: number
  /** Distance from the edges, in % of the canvas. */
  watermarkInset: number
  noiseKind: NoiseKind
  /** 0-100; 0 draws no grain. */
  noise: number
  /** Background-only blur from the Bg Effects panel, in canvas pixels. */
  bgBlur: number
  vignette: number
  vfx: VfxId
  vfxIntensity: number
  sceneId: SceneId
  sceneShadowId: string
  sceneOpacity: number
  /** Underlay darkens only the background; overlay falls over the mockup too. */
  sceneLayer: 'underlay' | 'overlay'
  shapesComposition: number
  shapesKind: ShapeKind | null
  shapesSeed: number | null
  // Right panel
  /** How many devices share the canvas. */
  count: DeviceCount
  /** Arrangement used when count > 1. */
  arrangementId: string
  zoom: number
  offsetX: number
  offsetY: number
  rotateX: number
  rotateY: number
  rotateZ: number
  /** Strength of the 3D perspective in %; 0 flattens it. */
  perspective: number
  exportScale: 1 | 2 | 3
  exportFormat: ExportFormat
}

export const DEFAULT_MOCKUP_STATE: MockupState = {
  deviceId: 'screenshot',
  variantId: 'default',
  slotDevices: [],
  styleId: 'default',
  borderId: 'curved',
  radius: 20,
  shadowMode: 'spread',
  shadowOpacity: 40,
  lightX: 0,
  lightY: -0.4,
  lightAngle: 135,
  lightIntensity: 0,
  windowScale: DEFAULT_WINDOW.scale,
  windowRatio: DEFAULT_WINDOW.ratio,
  windowUrl: '',
  hasMockup: true,
  hideMockup: false,
  texts: [],
  hideText: false,
  textSize: 50,
  textGap: 10,
  textPosition: 'top',
  textAlign: 'center',
  textVerticalAlign: 'center',
  textWidth: null,
  textMockupGap: 100,
  textSpread: false,
  sizeId: '4:3',
  width: 1920,
  height: 1440,
  backgroundId: 'gradient-sunset',
  magicSeed: 0,
  customColor: '#22d3ee',
  portraitMode: 'none',
  portraitIntensity: 50,
  watermarkEnabled: false,
  watermarkText: 'sebascm.dev',
  watermarkImage: null,
  watermarkStyle: 'default',
  watermarkTheme: 'light',
  watermarkPosition: 'br',
  watermarkSize: 80,
  watermarkInset: 4,
  noiseKind: 'noise',
  noise: 0,
  bgBlur: 0,
  vignette: 0,
  vfx: 'none',
  vfxIntensity: 50,
  sceneId: 'none',
  sceneShadowId: 'blinds',
  sceneOpacity: 40,
  sceneLayer: 'overlay',
  shapesComposition: 0,
  shapesKind: null,
  shapesSeed: null,
  count: 1,
  arrangementId: '',
  zoom: 100,
  offsetX: 0,
  offsetY: 0,
  rotateX: 0,
  rotateY: 0,
  rotateZ: 0,
  perspective: 100,
  exportScale: 1,
  exportFormat: 'png',
}

/** The parts of the state a Magic Preset is allowed to restyle. */
type LookPatch = Partial<
  Pick<
    MockupState,
    | 'styleId'
    | 'borderId'
    | 'radius'
    | 'shadowMode'
    | 'shadowOpacity'
    | 'lightIntensity'
    | 'lightAngle'
    | 'backgroundId'
    | 'magicSeed'
    | 'sceneId'
    | 'sceneShadowId'
    | 'sceneOpacity'
    | 'noise'
    | 'vignette'
    | 'rotateX'
    | 'rotateY'
    | 'rotateZ'
    | 'zoom'
    | 'portraitMode'
    | 'portraitIntensity'
    | 'noiseKind'
    | 'vfx'
    | 'vfxIntensity'
    | 'bgBlur'
  >
>

/**
 * A complete one-click restyle. Magic Presets are generated from the
 * screenshot (see magic.ts); they never touch the canvas size, the device or
 * the export options.
 */
export type Look = { id: string; label: string; patch: LookPatch }

export type Layout = {
  id: string
  label: string
  zoom: number
  offsetX: number
  offsetY: number
  rotateX: number
  rotateY: number
  rotateZ: number
}

const layout = (id: string, label: string, [rotateX, rotateY, rotateZ]: [number, number, number], zoom: number, offsetX = 0, offsetY = 0): Layout => ({
  id,
  label,
  zoom,
  offsetX,
  offsetY,
  rotateX,
  rotateY,
  rotateZ,
})

// Position and angle presets shown as thumbnails in the right column.
export const LAYOUTS: Layout[] = [
  layout('center', 'Centrado', [0, 0, 0], 100),
  layout('rotated', 'Girado', [0, 0, -8], 83),
  layout('tilt-right', 'Inclinado a la derecha', [10, -20, 8], 87),
  layout('tilt-left', 'Inclinado a la izquierda', [10, 20, -8], 87),
  layout('lean', 'Tumbado', [40, 0, 0], 87),
  layout('isometric', 'Isométrico', [45, 0, -45], 71),
  layout('floating', 'Flotando', [38, -6, 25], 79),
  layout('bleed-bottom', 'Asomando por abajo', [0, 0, 0], 112, 0, 24),
  layout('bleed-right', 'Asomando por la derecha', [0, -10, 0], 118, 24, 8),
  layout('close-up', 'Detalle', [22, -18, 10], 170, 16, 14),
]

/**
 * Where one device sits inside a multi-device composition. x and y are offsets
 * from the centre in % of the canvas; scale multiplies the width a single
 * device would get; rotations add to the global tilt.
 */
export type SlotPlacement = {
  x: number
  y: number
  scale: number
  rotateX: number
  rotateY: number
  rotateZ: number
  /** Stacking order; defaults to the slot index (later slots on top). */
  z?: number
  /** Height the device may take, as a multiple of a lone one; see slotHeight(). */
  height?: number
}

export type Arrangement = {
  id: string
  label: string
  count: Exclude<DeviceCount, 1>
  slots: SlotPlacement[]
  /** Belongs to a device combo: placed by hand, so it is not offered on its own. */
  combo?: boolean
}

const slot = (x: number, y: number, scale: number, rotateX = 0, rotateY = 0, rotateZ = 0, z?: number): SlotPlacement =>
  z === undefined ? { x, y, scale, rotateX, rotateY, rotateZ } : { x, y, scale, rotateX, rotateY, rotateZ, z }

const pair = (id: string, label: string, first: SlotPlacement, second: SlotPlacement): Arrangement => ({ id, label, count: 2, slots: [first, second] })
const trio = (id: string, label: string, ...slots: SlotPlacement[]): Arrangement => ({ id, label, count: 3, slots })
const sized = (x: number, y: number, scale: number, height: number, z?: number): SlotPlacement => ({ ...slot(x, y, scale, 0, 0, 0, z), height })

export const ARRANGEMENTS: Arrangement[] = [
  pair('duo-row', 'Lado a lado', slot(-24.6, 0, 0.5), slot(24.6, 0, 0.5)),
  pair('duo-tilt', 'Enfrentados', slot(-24.6, -4, 0.5, 0, 0, -5), slot(24.6, 4, 0.5, 0, 0, 2)),
  pair('duo-overlap', 'Solapados', slot(-16, -6, 0.5, 0, 0, -5), slot(16, 6, 0.5, 0, 0, 5)),
  pair('duo-diagonal', 'Diagonal', slot(-8, 12, 0.5, 15, 20, -20), slot(8, -17, 0.5, 15, 20, -20)),
  pair('duo-stagger', 'Escalonados', slot(-14, -11, 0.5, 0, 30, 0), slot(14, 11, 0.5, 0, 30, 0)),
  pair('duo-facing', 'En ángulo', slot(-20, 11, 0.5, 0, -30, 0), slot(20, -11, 0.5, 0, 30, 0)),
  trio('trio-row', 'En fila', slot(-29, 0, 0.33), slot(0, 0, 0.33), slot(29, 0, 0.33)),
  trio('trio-focus', 'Protagonista', slot(-28, 5, 0.34, 0, 18, 0, 0), slot(0, 0, 0.46, 0, 0, 0, 2), slot(28, 5, 0.34, 0, -18, 0, 1)),
  trio('trio-fan', 'Abanico', slot(-24, 4, 0.36, 0, 0, -10), slot(0, -2, 0.4, 0, 0, 0, 2), slot(24, 4, 0.36, 0, 0, 10)),
  trio('trio-stair', 'Escalera', slot(-24, -14, 0.42), slot(0, 0, 0.42), slot(24, 14, 0.42)),
  trio('trio-cascade', 'Cascada', slot(-18, -12, 0.48, 0, 0, -6), slot(0, 0, 0.48, 0, 0, -6), slot(18, 12, 0.48, 0, 0, -6)),
  trio('trio-isometric', 'Isométrico', slot(-24, 10, 0.4, 40, 0, -30), slot(0, -2, 0.4, 40, 0, -30), slot(24, -14, 0.4, 40, 0, -30)),

  { ...pair('combo-browser-phone', 'Navegador y móvil', sized(-4, -2, 0.86, 1), sized(31, 12, 0.3, 0.72, 2)), combo: true },
  { ...pair('combo-phone-watch', 'Móvil y reloj', sized(-13, 0, 0.5, 1), sized(17, 4, 0.36, 0.78, 2)), combo: true },
  { ...pair('combo-tablet-phone', 'Tableta y móvil', sized(-9, 0, 0.62, 1), sized(21, 11, 0.32, 0.7, 2)), combo: true },
  { ...pair('combo-laptop-tablet', 'Portátil y tableta', sized(-7, -2, 0.86, 1), sized(29, 10, 0.36, 0.68, 2)), combo: true },
  { ...pair('combo-laptop-phone', 'Portátil y móvil', sized(-5, -1, 0.9, 1), sized(33, 11, 0.24, 0.6, 2)), combo: true },
  { ...trio('combo-tablet-phone-watch', 'Tableta, móvil y reloj', sized(-17, 0, 0.6, 1), sized(13, 9, 0.32, 0.74, 2), sized(33, 17, 0.24, 0.5, 3)), combo: true },
  { ...trio('combo-laptop-tablet-phone', 'Portátil, tableta y móvil', sized(-3, -4, 0.84, 1), sized(-32, 11, 0.34, 0.62, 2), sized(33, 13, 0.24, 0.56, 3)), combo: true },
]

/** Ready-made sets of devices: the arrangement plus which device goes where. */
export type DeviceCombo = { id: string; label: string; arrangementId: string; devices: DeviceRef[] }

const ref = (deviceId: string, variantId: string): DeviceRef => ({ deviceId, variantId })
const COMBO_BROWSER = ref('browser', 'safari-light')
const COMBO_PHONE = ref('iphone-18-pro', 'black')
const COMBO_TABLET = ref('ipad-pro-11', 'black')
const COMBO_LAPTOP = ref('macbook-pro-14', 'black')
const COMBO_WATCH = ref('watch-ultra', 'natural')

export const DEVICE_COMBOS: DeviceCombo[] = [
  { id: 'browser-phone', label: 'Navegador + móvil', arrangementId: 'combo-browser-phone', devices: [COMBO_BROWSER, COMBO_PHONE] },
  { id: 'phone-watch', label: 'Móvil + reloj', arrangementId: 'combo-phone-watch', devices: [COMBO_PHONE, COMBO_WATCH] },
  { id: 'tablet-phone-watch', label: 'Tableta + móvil + reloj', arrangementId: 'combo-tablet-phone-watch', devices: [COMBO_TABLET, COMBO_PHONE, COMBO_WATCH] },
  { id: 'tablet-phone', label: 'Tableta + móvil', arrangementId: 'combo-tablet-phone', devices: [COMBO_TABLET, COMBO_PHONE] },
  { id: 'laptop-tablet-phone', label: 'Portátil + tableta + móvil', arrangementId: 'combo-laptop-tablet-phone', devices: [COMBO_LAPTOP, COMBO_TABLET, COMBO_PHONE] },
  { id: 'laptop-tablet', label: 'Portátil + tableta', arrangementId: 'combo-laptop-tablet', devices: [COMBO_LAPTOP, COMBO_TABLET] },
  { id: 'laptop-phone', label: 'Portátil + móvil', arrangementId: 'combo-laptop-phone', devices: [COMBO_LAPTOP, COMBO_PHONE] },
]

/** Placement of a mockup nobody has moved. */
const FLAT = { zoom: 100, offsetX: 0, offsetY: 0, rotateX: 0, rotateY: 0, rotateZ: 0 }

const SINGLE_SLOT: SlotPlacement = { x: 0, y: 0, scale: 1, rotateX: 0, rotateY: 0, rotateZ: 0 }

export function arrangementsFor(count: DeviceCount): Arrangement[] {
  return ARRANGEMENTS.filter((a) => a.count === count && !a.combo)
}

export function resolveSlots(count: DeviceCount, arrangementId: string): SlotPlacement[] {
  if (count === 1) return [SINGLE_SLOT]
  const chosen = ARRANGEMENTS.find((a) => a.count === count && a.id === arrangementId)
  return (chosen ?? arrangementsFor(count)[0]).slots
}

/**
 * Share of the height a lone device would get. Tall devices side by side are
 * limited by their height, not their width, so scaling both alike would leave
 * two tiny phones in an empty canvas.
 */
export function slotHeight(placement: SlotPlacement): number {
  return placement.height ?? Math.min(1, placement.scale * 1.7)
}

export function deviceForSlot(state: Pick<MockupState, 'deviceId' | 'variantId' | 'slotDevices'>, slotIndex: number): DeviceRef {
  return state.slotDevices[slotIndex] ?? { deviceId: state.deviceId, variantId: state.variantId }
}

/** Changes the device of one slot; with a single device it is the main one. */
export function setSlotDevice(state: MockupState, slotIndex: number, device: DeviceRef): MockupState {
  if (state.count === 1) return { ...state, ...device, slotDevices: [] }
  // Every slot gets pinned, so changing one never drags the others along.
  const slotDevices = Array.from({ length: state.count }, (_, i) => (i === slotIndex ? device : deviceForSlot(state, i)))
  return { ...state, ...(slotIndex === 0 ? device : null), slotDevices }
}

export function applyCombo(state: MockupState, combo: DeviceCombo): MockupState {
  return {
    ...state,
    ...combo.devices[0],
    slotDevices: combo.devices,
    count: combo.devices.length as DeviceCount,
    arrangementId: combo.arrangementId,
    ...FLAT,
  }
}

export function setDeviceCount(state: MockupState, count: DeviceCount): MockupState {
  return { ...state, count, arrangementId: count === 1 ? '' : arrangementsFor(count)[0].id, slotDevices: state.slotDevices.slice(0, count) }
}

export function applyLook(state: MockupState, look: Look): MockupState {
  return { ...state, ...look.patch }
}

/** The settings a layout changes: position and angle, nothing else. */
export function layoutPatch({ zoom, offsetX, offsetY, rotateX, rotateY, rotateZ }: Layout) {
  return { zoom, offsetX, offsetY, rotateX, rotateY, rotateZ }
}

/**
 * Changes the canvas size. Text beside the mockup has no room once the canvas
 * is taller than wide, so it moves above it.
 */
export function resizePatch(state: MockupState, size: Pick<MockupState, 'sizeId' | 'width' | 'height'>): Partial<MockupState> {
  const beside = state.textPosition === 'left' || state.textPosition === 'right'
  if (!beside || size.height <= size.width) return size
  return { ...size, textPosition: 'top', textAlign: 'center' }
}
