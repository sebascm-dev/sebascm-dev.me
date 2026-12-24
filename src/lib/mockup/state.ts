import { DEFAULT_WINDOW } from './browser'
import { findDevice, type BorderId, type ExportFormat, type SceneId, type ShadowMode, type StyleId } from './catalog'
import type { NoiseKind, SceneBlend, VfxId, WatermarkKind, WatermarkPosition, WatermarkStyle } from './effects'
import type { ShapeSetId } from './shapes'
import type { CustomGradient } from './gradient'
import { arrangementsFor, canTurn, familyOf, layoutsFor, placeAt, placementOf, roundPlacement, samePlacement, takenSides, type Arrangement, type DeviceCount, type Family, type Layout, type Placement } from './layouts'
import type { PortraitMode, PortraitTuning } from './portrait'
import type { TextAlign, TextItem, TextPosition, TextVerticalAlign } from './text'

export type DeviceRef = {
  deviceId: string
  variantId: string
  /** Laid on its side; only phones and tablets can be. */
  landscape?: boolean
}

export type MockupState = {
  // Mockup tab
  deviceId: string
  variantId: string
  landscape: boolean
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
  /**
   * Space between text and mockup, in % of the margins around them: 50 keeps
   * them together and 100 shares the canvas out evenly.
   */
  gapToMockup: number
  // Frame tab
  sizeId: string
  width: number
  height: number
  /** A catalogue preset id, or one of: transparent, color, custom-gradient, image, magic-*. */
  backgroundId: string
  /** Version of the Magic background; each one deals the colours again. */
  magicSeed: number
  customColor: string
  customGradient: CustomGradient
  portraitMode: PortraitMode
  /** Dose of the whole mode in %, 100 = as it was designed. */
  portraitAmount: number
  /** Settings of the mode changed by hand. */
  portraitTuning: Partial<PortraitTuning>
  /** Middle of the area in focus, in % of the canvas. */
  portraitX: number
  portraitY: number
  /** Size of that area; shape goes from a circle (0) to a band (100). */
  portraitSize: number
  portraitShape: number
  portraitAngle: number
  watermarkEnabled: boolean
  watermarkKind: WatermarkKind
  watermarkText: string
  /** Data URL of the logo, if there is one. */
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
  sceneBlend: SceneBlend
  /** Underlay darkens only the background; overlay falls over the mockup too. */
  sceneLayer: 'underlay' | 'overlay'
  shapesSet: ShapeSetId
  shapesComposition: number
  /** Pieces swapped by hand, as places in their set; the rest are those of the composition. */
  shapesPieces: number[]
  /** Degrees their colours are turned by. */
  shapesHue: number
  // Right panel
  /** How many devices share the canvas. */
  count: DeviceCount
  /** Composition of several devices; see currentArrangement(). */
  arrangementId: string
  /** Placement that the last layout, look or template chosen gave: tidying up goes back to it. */
  home: Placement
  /** Strength of the 3D perspective in %; 0 flattens it. */
  perspective: number
  exportScale: 1 | 2 | 3
  exportFormat: ExportFormat
} & Placement

/** What `gapToMockup` can be. */
export const GAP_RANGE = { min: 25, max: 150 } as const

/** Placement of a mockup nobody has moved. */
const FLAT: Placement = { zoom: 100, offsetX: 0, offsetY: 0, rotateX: 0, rotateY: 0, rotateZ: 0 }

export const DEFAULT_MOCKUP_STATE: MockupState = {
  deviceId: 'screenshot',
  variantId: 'default',
  landscape: false,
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
  gapToMockup: 50,
  sizeId: '4:3',
  width: 1920,
  height: 1440,
  backgroundId: 'gradient-sunset',
  magicSeed: 0,
  customColor: '#22d3ee',
  // The colours of the default background, ready to be changed.
  customGradient: { kind: 'linear', angle: 40, colors: ['#ff6432', '#ff0065', '#7b2eff'] },
  portraitMode: 'none',
  portraitAmount: 100,
  portraitTuning: {},
  portraitX: 50,
  portraitY: 50,
  portraitSize: 30,
  portraitShape: 0,
  portraitAngle: 0,
  watermarkEnabled: false,
  watermarkKind: 'both',
  watermarkText: 'sebascm.dev',
  watermarkImage: null,
  watermarkStyle: 'default',
  watermarkTheme: 'light',
  watermarkPosition: 'bl',
  watermarkSize: 80,
  watermarkInset: 5,
  noiseKind: 'noise',
  noise: 0,
  bgBlur: 0,
  vignette: 0,
  vfx: 'none',
  vfxIntensity: 50,
  sceneId: 'none',
  sceneShadowId: 'blinds',
  sceneOpacity: 50,
  sceneBlend: 'shade',
  sceneLayer: 'overlay',
  shapesSet: 'glass',
  shapesComposition: 0,
  shapesPieces: [],
  shapesHue: 0,
  count: 1,
  arrangementId: '',
  ...FLAT,
  home: FLAT,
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
    | 'sceneBlend'
    | 'noise'
    | 'vignette'
    | 'rotateX'
    | 'rotateY'
    | 'rotateZ'
    | 'zoom'
    | 'portraitMode'
    | 'portraitAmount'
    | 'portraitTuning'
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

/** Puts the mockup somewhere and makes that its place. */
const placed = (home: Placement) => ({ ...home, home })
/** Makes the place where the mockup is its own. */
export const settled = (state: MockupState): MockupState => ({ ...state, home: placementOf(state) })

/** Takes the mockup back to its place, as close and as turned as it is now. */
export const tidied = (state: MockupState): MockupState => ({ ...state, ...roundPlacement(placeAt(state.home, state.zoom)) })

const OPPOSITE: Record<TextPosition, TextPosition> = { left: 'right', right: 'left', top: 'bottom', bottom: 'top' }

/** Side of the mockup the text goes to: the other one when the layout runs off the chosen one. */
export const textSide = ({ textPosition, home }: Pick<MockupState, 'textPosition' | 'home'>): TextPosition => (takenSides(home).includes(textPosition) ? OPPOSITE[textPosition] : textPosition)

/** Placing a mockup that was hidden or removed brings it back. */
const SHOWN = { hasMockup: true, hideMockup: false }

export function deviceForSlot(state: Pick<MockupState, 'deviceId' | 'variantId' | 'landscape' | 'slotDevices'>, slotIndex: number): DeviceRef {
  return state.slotDevices[slotIndex] ?? { deviceId: state.deviceId, variantId: state.variantId, landscape: state.landscape }
}

/**
 * How each device of the slide is framed. Pages stand on the lower edge of the
 * canvas unless there is a text there, or devices of another kind with them.
 */
export function slideFamilies(state: MockupState, count: DeviceCount = state.count): Family[] {
  const refs = Array.from({ length: count }, (_, i) => deviceForSlot(state, i))
  const kinds = refs.map((ref) => findDevice(ref.deviceId).kind)
  const written = !state.hideText && state.texts.length > 0 && textSide(state) === 'bottom'
  const resting = !written && count < 3 && kinds.every((kind) => kind === 'resting')
  return kinds.map((kind, i) => (kind === 'resting' && !resting ? 'capture' : familyOf(kind, refs[i].landscape)))
}

/** Whether the devices of the slide stand on the lower edge of the canvas. */
export const restsOnEdge = (state: MockupState): boolean => slideFamilies(state)[0] === 'resting'

/** Composition of the devices, or null for a lone one. An id of other devices gives way to the first of these. */
export function currentArrangement(state: MockupState): Arrangement | null {
  if (state.count === 1) return null
  const options = arrangementsFor(slideFamilies(state))
  return options.find((a) => a.id === state.arrangementId) ?? options[0]
}

/** What choosing a layout changes: a single device, placed that way. */
export const lonePatch = (layout: Layout) => ({ count: 1 as DeviceCount, ...placed(placementOf(layout)), ...SHOWN })

/** What choosing a composition changes: that many devices, centred and straight. */
export const groupPatch = (count: DeviceCount, arrangementId: string) => ({ count, arrangementId, ...placed(FLAT), ...SHOWN })

/** The place a lone device starts in. */
const firstPlace = (state: MockupState): Placement => placementOf(layoutsFor(slideFamilies(state)[0])[0])

/**
 * A mockup in one of the layouts of its kind takes the first one of its new
 * kind. One that was moved by hand stays where it is, and tidying it up will
 * take it there.
 */
function followDevice(before: MockupState, after: MockupState): MockupState {
  if (after.count > 1) return after
  const [from] = slideFamilies(before)
  const [to] = slideFamilies(after)
  if (from === to) return after
  if (layoutsFor(from).some((layout) => samePlacement(before, layout))) return { ...after, ...placed(firstPlace(after)) }
  return samePlacement(before, before.home) ? after : { ...after, home: firstPlace(after) }
}

/** Changes the device of one slot; with a single device it is the main one. */
export function setSlotDevice(state: MockupState, slotIndex: number, { deviceId, variantId, landscape }: DeviceRef): MockupState {
  const device = { deviceId, variantId, landscape: Boolean(landscape) && canTurn(findDevice(deviceId).kind) }
  if (state.count === 1) return followDevice(state, { ...state, ...device, slotDevices: [] })
  // Every slot gets pinned, so changing one never drags the others along.
  const slotDevices = Array.from({ length: state.count }, (_, i) => (i === slotIndex ? device : deviceForSlot(state, i)))
  return { ...state, ...(slotIndex === 0 ? device : null), slotDevices }
}

/** Takes one device out of a group; the rest close ranks. */
export function removeSlotDevice(state: MockupState, slotIndex: number): MockupState {
  const [main, ...others] = Array.from({ length: state.count }, (_, i) => deviceForSlot(state, i)).filter((_, i) => i !== slotIndex)
  const count = (others.length + 1) as DeviceCount
  const next = { ...state, ...main, landscape: Boolean(main.landscape), count, slotDevices: count === 1 ? [] : [main, ...others] }
  return count === 1 ? { ...next, ...placed(firstPlace(next)) } : next
}

// ─── Combos ─────────────────────────────────────────────────────────────────

/** Ready-made sets of devices, the largest first. */
export type DeviceCombo = { id: string; label: string; devices: DeviceRef[] }

const ref = (deviceId: string, variantId: string): DeviceRef => ({ deviceId, variantId })
const COMBO_BROWSER = ref('browser', 'safari-light')
const COMBO_PHONE = ref('iphone-18-pro', 'black')
const COMBO_TABLET = ref('ipad-pro-11', 'black')
const COMBO_LAPTOP = ref('macbook-pro-14', 'black')
const COMBO_DESKTOP = ref('imac-24', 'blue')
const COMBO_WATCH = ref('watch-ultra', 'natural')

export const DEVICE_COMBOS: DeviceCombo[] = [
  { id: 'browser-phone', label: 'Navegador y móvil', devices: [COMBO_BROWSER, COMBO_PHONE] },
  { id: 'phone-watch', label: 'Móvil y reloj', devices: [COMBO_PHONE, COMBO_WATCH] },
  { id: 'tablet-phone-watch', label: 'Tableta, móvil y reloj', devices: [COMBO_TABLET, COMBO_PHONE, COMBO_WATCH] },
  { id: 'tablet-phone', label: 'Tableta y móvil', devices: [COMBO_TABLET, COMBO_PHONE] },
  { id: 'laptop-tablet-phone', label: 'Portátil, tableta y móvil', devices: [COMBO_LAPTOP, COMBO_TABLET, COMBO_PHONE] },
  { id: 'laptop-phone', label: 'Portátil y móvil', devices: [COMBO_LAPTOP, COMBO_PHONE] },
  { id: 'desktop-laptop-tablet-phone', label: 'Sobremesa, portátil, tableta y móvil', devices: [COMBO_DESKTOP, COMBO_LAPTOP, COMBO_TABLET, COMBO_PHONE] },
  { id: 'laptop-tablet', label: 'Portátil y tableta', devices: [COMBO_LAPTOP, COMBO_TABLET] },
  { id: 'desktop-laptop-tablet', label: 'Sobremesa, portátil y tableta', devices: [COMBO_DESKTOP, COMBO_LAPTOP, COMBO_TABLET] },
  { id: 'desktop-laptop', label: 'Sobremesa y portátil', devices: [COMBO_DESKTOP, COMBO_LAPTOP] },
]

/** A slide with a given set of devices, next to each other at their real size. */
export function applyCombo(state: MockupState, { devices }: Pick<DeviceCombo, 'devices'>): MockupState {
  const [main] = devices
  return { ...state, ...main, landscape: Boolean(main.landscape), slotDevices: devices, ...groupPatch(devices.length as DeviceCount, 'mix-stacked') }
}

export function applyLook(state: MockupState, look: Look): MockupState {
  return settled({ ...state, ...look.patch })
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
