// Everything the editor can pick from. Plain data only — rendering decisions
// live in render.ts and the React components.

import type { Painting } from './painting'
import { photoBackdrop, type PhotoSource } from './photos'

export type DeviceKind =
  | 'screenshot'
  | 'browser'
  /** A screenshot that rests on the lower edge of the canvas. */
  | 'resting'
  | 'phone'
  | 'fold'
  | 'tablet'
  | 'laptop'
  | 'desktop'
  | 'watch'
export type DeviceCategoryId = 'essentials' | 'phone' | 'tablet' | 'laptop' | 'desktop' | 'watch'
export type StyleId =
  | 'default'
  | 'glass-light'
  | 'glass-dark'
  | 'border'
  | 'liquid'
  | 'clear'
  | 'outline'
  | 'bezel'
  | 'metal'
  | 'inset-light'
  | 'inset-dark'
  | 'retro'
  | 'card'
  | 'stack'
  | 'stack-2'
export type BorderId = 'sharp' | 'curved' | 'round'
export type ShadowMode = 'none' | 'spread' | 'hug' | 'realistic' | 'adaptive'
export type SceneId = 'none' | 'shadow' | 'shapes'
export type ExportFormat = 'png' | 'jpeg' | 'webp'

export type DeviceVariant = {
  id: string
  label: string
  /** Colour of the body; the light on its metal comes from it. */
  color: string
  /** Colour of the band of a watch, when it is not the one of its case. */
  band?: string
}

export type DevicePreset = {
  id: string
  label: string
  category: DeviceCategoryId
  /** Heading the device is listed under inside its category, e.g. a phone series. */
  series?: string
  kind: DeviceKind
  /** Screen size in points, or null when the device adapts to the image. */
  screen: { width: number; height: number } | null
  variants: DeviceVariant[]
  isNew?: boolean
}

/** How a background reads, so presets can pair it with a contrasting screenshot. */
export type BackgroundTone = 'dark' | 'light' | 'vivid'

export type BackgroundPreset = {
  id: string
  label: string
  /** Any value valid for the CSS `background` shorthand. */
  css: string
  /** Lighter version for swatches; only the image backgrounds need one. */
  thumb?: string
  tone?: BackgroundTone
  /** Magic backgrounds only: the row they are listed under in the panel. */
  group?: string
  /** Painted by the GPU; `css` is then only its stand-in. */
  painting?: Painting
  /** Asked for at the size it is shown; `css` is what is seen until it arrives. */
  photo?: PhotoSource
}

export type BackgroundCategory = {
  id: string
  label: string
  presets: BackgroundPreset[]
}

export type SizePreset = {
  id: string
  label: string
  /** Secondary line under the label, e.g. the ratio of a social preset. */
  hint?: string
  width: number
  height: number
}

export type SizeGroup = {
  id: string
  label: string
  sizes: SizePreset[]
}

export const DEVICE_CATEGORIES: { id: DeviceCategoryId; label: string }[] = [
  { id: 'essentials', label: 'Esenciales' },
  { id: 'phone', label: 'Móvil' },
  { id: 'tablet', label: 'Tablets' },
  { id: 'laptop', label: 'Portátiles' },
  { id: 'desktop', label: 'Escritorio' },
  { id: 'watch', label: 'Relojes' },
]

// ─── Devices ────────────────────────────────────────────────────────────────

const v = (id: string, label: string, color: string, band?: string): DeviceVariant => ({ id, label, color, ...(band && { band }) })

/** Finish that leaves the screen alone, without the body around it. */
export const BARE_FINISH = 'display'
const DISPLAY = v(BARE_FINISH, 'Display', '#0e0e0e')

const SILVER = v('silver', 'Silver', '#d6d6d8')
const SPACE_BLACK = v('black', 'Space Black', '#2b2b2d')

const BURGUNDY = v('burgundy', 'Burgundy', '#5b2333')
const GLACIER = v('glacier', 'Glacier', '#b7c6df')
const BLACK_18 = v('black', 'Black', '#29292b')
const SILVER_18 = v('silver', 'Silver', '#dcdcde')
const PRO_17 = [v('blue', 'Deep Blue', '#2c3e5a'), v('orange', 'Cosmic Orange', '#d9772b'), v('silver', 'Silver', '#d8d8da')]
const PRO_16 = [v('black', 'Black Titanium', '#3a3a3c'), v('natural', 'Natural Titanium', '#b9b3a8'), v('white', 'White Titanium', '#e8e6e1'), v('desert', 'Desert Titanium', '#bfa48f')]
const BASE_16 = [v('black', 'Black', '#1f1f21'), v('white', 'White', '#ececee'), v('ultramarine', 'Ultramarine', '#5667d8'), v('pink', 'Pink', '#f2adc9'), v('teal', 'Teal', '#8fc9c0')]
const PRO_15 = [v('black', 'Black Titanium', '#3b3b3d'), v('blue', 'Blue Titanium', '#3f4a5a'), v('natural', 'Natural Titanium', '#bab4a9'), v('white', 'White Titanium', '#e6e4df')]
const BASE_15 = [v('black', 'Black', '#35393b'), v('blue', 'Blue', '#cfdde8'), v('green', 'Green', '#d5e3cf'), v('pink', 'Pink', '#f5d4d8'), v('yellow', 'Yellow', '#f4e7a1')]
const PRO_14 = [v('purple', 'Deep Purple', '#5b4e66'), v('gold', 'Gold', '#f3e3c3'), v('silver', 'Silver', '#e3e4df'), v('black', 'Space Black', '#403e3d')]
const BASE_14 = [v('blue', 'Blue', '#a7c1d9'), v('purple', 'Purple', '#d6cce6'), v('red', 'Red', '#c8102e'), v('midnight', 'Midnight', '#232a31'), v('starlight', 'Starlight', '#f0ebe3')]
const IPAD_AIR = [v('blue', 'Blue', '#9db4cf'), v('purple', 'Purple', '#c9b6e4'), v('gray', 'Space Gray', '#4a4a4c'), v('starlight', 'Starlight', '#e9e2d5')]
const MACBOOK_AIR = [v('sky', 'Sky Blue', '#b7cbe0'), v('midnight', 'Midnight', '#2e3642'), SILVER, v('starlight', 'Starlight', '#e3dccf')]

/** Devices of one kind: each one with its finishes and, last, its screen alone. */
const devicesOf =
  (category: DeviceCategoryId, kind: DeviceKind, series?: string) =>
  (id: string, label: string, width: number, height: number, finishes: DeviceVariant[], isNew = false): DevicePreset =>
    ({ id, label, category, ...(series && { series }), kind, screen: { width, height }, variants: [...finishes, DISPLAY], ...(isNew && { isNew }) })

const NEW = true
const IPHONE_LATEST = 'Últimos iPhone'
const IPHONE_OLDER = 'iPhone anteriores'
const ANDROID = 'Android'
const newIphone = devicesOf('phone', 'phone', IPHONE_LATEST)
const olderIphone = devicesOf('phone', 'phone', IPHONE_OLDER)
const android = devicesOf('phone', 'phone', ANDROID)
const tablet = devicesOf('tablet', 'tablet')
const laptop = devicesOf('laptop', 'laptop')
const desktop = devicesOf('desktop', 'desktop')
const watch = devicesOf('watch', 'watch')

const BROWSERS = [
  v('safari-light', 'Safari Light', '#f4f4f6'),
  v('chrome-light', 'Chrome Light', '#dce2eb'),
  v('arc-light', 'Arc Light', '#d9d2f0'),
  v('safari-dark', 'Safari Dark', '#38383b'),
  v('chrome-dark', 'Chrome Dark', '#1b1c1f'),
  v('arc-dark', 'Arc Dark', '#4a4560'),
]

export const DEVICES: DevicePreset[] = [
  // Essentials
  { id: 'screenshot', label: 'Screenshot', category: 'essentials', kind: 'screenshot', screen: null, variants: [v('default', 'Default', '#ffffff')] },
  { id: 'browser', label: 'Navegador', category: 'essentials', kind: 'browser', screen: null, variants: BROWSERS },
  { id: 'minimal-desktop', label: 'Minimal Desktop', category: 'essentials', kind: 'resting', screen: null, variants: [v('default', 'Default', '#ffffff')] },

  // Latest iPhones
  devicesOf('phone', 'fold', IPHONE_LATEST)('iphone-duo', 'iPhone Duo', 890, 626, [v('night', 'Night Sky', '#39414f'), v('star', 'Star White', '#dcdcda')], NEW),
  newIphone('iphone-18-pro', 'iPhone 18 Pro', 402, 874, [GLACIER, BURGUNDY, BLACK_18, SILVER_18], NEW),
  newIphone('iphone-18-pro-max', 'iPhone 18 Pro Max', 440, 956, [BURGUNDY, BLACK_18, GLACIER, SILVER_18], NEW),

  // Android
  android('galaxy-s26-ultra', 'Galaxy S26 Ultra', 720, 1560, [v('violet', 'Cobalt Violet', '#7886b4'), v('black', 'Black', '#3a3d41'), v('sky', 'Sky Blue', '#cfdeee'), v('white', 'White', '#dcdde1')], NEW),
  android('pixel-11-pro', 'Pixel 11 Pro', 640, 1428, [v('canyon', 'Canyon', '#e0b797'), v('olive', 'Olive', '#d3d2bd'), v('fog', 'Fog', '#bccacf'), v('obsidian', 'Obsidian', '#2f3134')], NEW),
  android('nothing-4a-pro', 'Nothing 4a Pro', 630, 1400, [v('silver', 'Silver', '#dedee0'), v('black', 'Black', '#2a2a2a'), v('pink', 'Pink', '#e9b9c0')], NEW),
  devicesOf('phone', 'fold', ANDROID)('galaxy-z-fold-8', 'Galaxy Z Fold8', 2448, 1848, [v('graphite', 'Graphite', '#45474b'), v('lavender', 'Lavender', '#bdc1dc'), v('cream', 'Cream', '#e6e3dc')], NEW),

  // Earlier phones
  olderIphone('iphone-17-air', 'iPhone Air', 420, 912, [v('black', 'Space Black', '#222224'), v('sky', 'Sky Blue', '#bcd6ec'), v('gold', 'Light Gold', '#e8d9b8'), v('white', 'Cloud White', '#f0f0f0')]),
  olderIphone('iphone-17-pro', 'iPhone 17 Pro', 402, 874, PRO_17),
  olderIphone('iphone-17-pro-max', 'iPhone 17 Pro Max', 440, 956, PRO_17),
  olderIphone('iphone-17', 'iPhone 17', 402, 874, [v('black', 'Black', '#1c1c1e'), v('lavender', 'Lavender', '#c8b8e8'), v('sage', 'Sage', '#b7c9b1'), v('mist', 'Mist Blue', '#9fb7d3'), v('white', 'White', '#e8e8ea')]),
  olderIphone('iphone-16-pro', 'iPhone 16 Pro', 402, 874, PRO_16),
  olderIphone('iphone-16-pro-max', 'iPhone 16 Pro Max', 440, 956, PRO_16),
  olderIphone('iphone-16', 'iPhone 16', 393, 852, BASE_16),
  olderIphone('iphone-16-plus', 'iPhone 16 Plus', 430, 932, BASE_16),
  olderIphone('iphone-15-pro', 'iPhone 15 Pro', 393, 852, PRO_15),
  olderIphone('iphone-15-pro-max', 'iPhone 15 Pro Max', 430, 932, PRO_15),
  olderIphone('iphone-15', 'iPhone 15', 393, 852, BASE_15),
  olderIphone('iphone-15-plus', 'iPhone 15 Plus', 430, 932, BASE_15),
  olderIphone('iphone-14-pro', 'iPhone 14 Pro', 393, 852, PRO_14),
  olderIphone('iphone-14-pro-max', 'iPhone 14 Pro Max', 430, 932, PRO_14),
  olderIphone('iphone-14', 'iPhone 14', 390, 844, BASE_14),
  olderIphone('iphone-14-plus', 'iPhone 14 Plus', 428, 926, BASE_14),
  android('nothing-phone', 'Nothing Phone', 540, 1200, [v('white', 'White', '#f2f2f2'), v('black', 'Black', '#2a2a2a'), v('gray', 'Gray', '#8a8a8a')]),
  android('pixel-7-pro', 'Pixel 7 Pro', 720, 1560, [v('obsidian', 'Obsidian', '#202124'), v('snow', 'Snow', '#ece9e2'), v('hazel', 'Hazel', '#9aa38a')]),

  // Tablets
  tablet('ipad-pro-11', 'iPad Pro 11 (M5)', 1668, 2420, [SPACE_BLACK, SILVER], NEW),
  tablet('ipad-pro-13', 'iPad Pro 13 (M5)', 2064, 2752, [SPACE_BLACK, SILVER], NEW),
  tablet('ipad-air', 'iPad Air 11 (M4)', 1640, 2360, IPAD_AIR, NEW),
  tablet('ipad-air-13', 'iPad Air 13 (M4)', 2048, 2732, IPAD_AIR, NEW),
  tablet('ipad-mini', 'iPad mini (A20 Pro)', 1512, 2316, [v('midnight', 'Midnight', '#2b323c'), v('starlight', 'Starlight', '#e9e2d5')], NEW),
  tablet('galaxy-tab-s12', 'Galaxy Tab S12+', 1752, 2800, [v('gray', 'Gray', '#55565a'), v('silver', 'Silver', '#d3d4d7')], NEW),
  tablet('surface-pro-13', 'Surface Pro 13', 1920, 2880, [v('platinum', 'Platinum', '#c9cacc'), v('black', 'Black', '#262628'), v('dune', 'Dune', '#d0bca4')], NEW),

  // Laptops
  laptop('macbook-pro-14-proled', 'MacBook Pro 14 PROLED XDR', 3024, 1986, [SILVER, SPACE_BLACK], NEW),
  laptop('macbook-pro-16-proled', 'MacBook Pro 16 PROLED XDR', 3472, 2266, [SPACE_BLACK, SILVER], NEW),
  laptop('macbook-pro-14', 'MacBook Pro 14 (M5)', 3024, 1964, [SPACE_BLACK, SILVER], NEW),
  laptop('macbook-pro-16', 'MacBook Pro 16 (M5)', 3456, 2234, [SILVER, SPACE_BLACK], NEW),
  laptop('macbook-air-m2', 'MacBook Air 13 (M5)', 2560, 1664, MACBOOK_AIR, NEW),
  laptop('macbook-air-15', 'MacBook Air 15 (M5)', 2880, 1864, MACBOOK_AIR, NEW),
  laptop('macbook-neo', 'MacBook Neo', 2408, 1506, [v('blush', 'Blush', '#eec3c8'), v('citrus', 'Citrus', '#dfe07a'), v('indigo', 'Indigo', '#4d5a86'), SILVER], NEW),
  laptop('dell-xps-14', 'Dell XPS 14', 2880, 1800, [v('graphite', 'Graphite', '#3b3c3f'), v('gold', 'Shimmer Gold', '#d8c7ad')], NEW),
  laptop('surface-laptop', 'Surface Laptop', 2304, 1536, [v('platinum', 'Platinum', '#c9cacc'), v('black', 'Black', '#262628'), v('dune', 'Dune', '#d0bca4'), v('jade', 'Jade', '#a9bdb0')], NEW),
  laptop('macbook-air-13', 'MacBook Air 13 (2020)', 2560, 1600, [SILVER, v('gray', 'Space Gray', '#7d7e80'), v('gold', 'Gold', '#e5cfb4')]),

  // Desktop
  desktop('imac-24', 'iMac 24 (M4)', 4480, 2520, [v('blue', 'Blue', '#b7cde8'), v('green', 'Green', '#b9d8c0'), v('orange', 'Orange', '#f7cbb0'), v('pink', 'Pink', '#f1c5c4'), v('purple', 'Purple', '#cfc8ea'), v('silver', 'Silver', '#dfe0e2'), v('yellow', 'Yellow', '#f6dfa0')], NEW),
  desktop('pro-display-xdr', 'Pro Display XDR', 6016, 3384, [SILVER]),
  desktop('studio-display', 'Studio Display XDR', 5120, 2880, [SILVER], NEW),
  desktop('imac-pro', 'iMac Pro', 5120, 2880, [v('gray', 'Space Gray', '#4a4a4d')]),

  // Wearables
  watch('watch-ultra', 'Apple Watch Ultra', 410, 502, [
    v('natural', 'Correa arena', '#c9c3b8'),
    v('orange', 'Correa naranja', '#c9c3b8', '#e8692e'),
    v('green', 'Correa verde', '#c9c3b8', '#5b6a50'),
    v('blue', 'Correa azul', '#3b3836', '#3c4252'),
    v('black', 'Correa negra', '#3b3836', '#262627'),
    v('white', 'Correa blanca', '#3b3836', '#e4e3df'),
  ]),
  watch('watch-10-46', 'Apple Watch 10 46mm', 416, 496, [v('black', 'Jet Black', '#1f1f1f', '#3a3a3c'), v('rose', 'Rose Gold', '#e3b9a8', '#ecd3c7')]),
  watch('watch-10-42', 'Apple Watch 10 42mm', 374, 446, [v('rose', 'Rose Gold', '#e3b9a8', '#ecd3c7'), v('black', 'Jet Black', '#1f1f1f', '#3a3a3c')]),
  watch('pixel-watch-5', 'Pixel Watch 5', 456, 456, [v('silver', 'Polished Silver', '#d3d4d7', '#dfe8e6'), v('black', 'Matte Black', '#232325', '#3a3942'), v('pyrite', 'Satin Pyrite', '#b7ab84', '#8b8d68'), v('gold', 'Champagne Gold', '#dcc9a6', '#ee8f78')], NEW),
  watch('galaxy-watch-9', 'Galaxy Watch9', 480, 480, [v('silver', 'Silver', '#c9cacd', '#6b7061'), v('graphite', 'Graphite', '#3a3b3e', '#4a4c50'), v('cream', 'Cream', '#ddd8cc', '#ece9e2')], NEW),
]

// Same order as shots.so. Names are kept in English on purpose: they are the
// vocabulary of the tool this editor mirrors.
export const STYLES: { id: StyleId; label: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'glass-light', label: 'Light Glass' },
  { id: 'glass-dark', label: 'Dark Glass' },
  { id: 'border', label: 'Border' },
  { id: 'liquid', label: 'Liquid Glass' },
  { id: 'clear', label: 'Clear Glass' },
  { id: 'outline', label: 'Outline' },
  { id: 'bezel', label: 'Bezel' },
  { id: 'metal', label: 'Liq. Metal' },
  { id: 'inset-light', label: 'Light Inset' },
  { id: 'inset-dark', label: 'Dark Inset' },
  { id: 'retro', label: 'Retro' },
  { id: 'card', label: 'Card' },
  { id: 'stack', label: 'Stack' },
  { id: 'stack-2', label: 'Stack 2' },
]

export const BORDERS: { id: BorderId; label: string; radius: number }[] = [
  { id: 'sharp', label: 'Sharp', radius: 0 },
  { id: 'curved', label: 'Curved', radius: 20 },
  { id: 'round', label: 'Round', radius: 40 },
]

export const SHADOW_MODES: { id: ShadowMode; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'spread', label: 'Spread' },
  { id: 'hug', label: 'Hug' },
  { id: 'realistic', label: 'Realistic' },
  { id: 'adaptive', label: 'Adaptive' },
]

/** Windows trade the tight shadow for the one the system gives them. */
export function shadowModeFor(kind: DeviceKind, mode: ShadowMode): ShadowMode {
  if (mode !== 'hug' && mode !== 'realistic') return mode
  return kind === 'browser' ? 'realistic' : 'hug'
}

export const shadowModesFor = (kind: DeviceKind) => SHADOW_MODES.filter(({ id }) => shadowModeFor(kind, id) === id)

export const SCENES: { id: SceneId; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'shapes', label: 'Shapes' },
]

export const EXPORT_FORMATS: { id: ExportFormat; label: string; mime: string }[] = [
  { id: 'png', label: 'PNG', mime: 'image/png' },
  { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg' },
  { id: 'webp', label: 'WebP', mime: 'image/webp' },
]

export const EXPORT_SCALES = [1, 2, 3] as const

// ─── Canvas sizes ───────────────────────────────────────────────────────────

/** Upright screenshots that App Store Connect asks for: id, name, width and height. */
const APP_STORE_SCREENS: [string, string, number, number][] = [
  ['iphone-69', 'iPhone 6.9"', 1320, 2868],
  ['iphone-63', 'iPhone 6.3"', 1206, 2622],
  ['iphone-65', 'iPhone 6.5"', 1284, 2778],
  ['duo-cover', 'Duo exterior', 1398, 2034],
  ['duo-inner', 'Duo interior', 2007, 2853],
  ['ipad-13', 'iPad 13"', 2064, 2752],
]

export const SIZE_GROUPS: SizeGroup[] = [
  {
    id: 'ratios',
    label: 'Proporciones',
    sizes: [
      { id: '16:9', label: '16:9', width: 1920, height: 1080 },
      { id: '3:2', label: '3:2', width: 1920, height: 1280 },
      { id: '4:3', label: '4:3', width: 1920, height: 1440 },
      { id: '5:4', label: '5:4', width: 1920, height: 1536 },
      { id: '1:1', label: '1:1', width: 1920, height: 1920 },
      { id: '4:5', label: '4:5', width: 1536, height: 1920 },
      { id: '3:4', label: '3:4', width: 1440, height: 1920 },
      { id: '2:3', label: '2:3', width: 1280, height: 1920 },
      { id: '9:16', label: '9:16', width: 1080, height: 1920 },
    ],
  },
  {
    id: 'instagram',
    label: 'Instagram',
    sizes: [
      { id: 'instagram-post', label: 'Post', hint: '1:1', width: 1080, height: 1080 },
      { id: 'instagram-portrait', label: 'Portrait', hint: '4:5', width: 1080, height: 1350 },
      { id: 'instagram-story', label: 'Story', hint: '9:16', width: 1080, height: 1920 },
    ],
  },
  {
    id: 'twitter',
    label: 'Twitter',
    sizes: [
      { id: 'twitter-post', label: 'Tweet', hint: '16:9', width: 1600, height: 900 },
      { id: 'twitter-cover', label: 'Cover', hint: '3:1', width: 1500, height: 500 },
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    sizes: [
      { id: 'youtube-banner', label: 'Banner', hint: '16:9', width: 2560, height: 1440 },
      { id: 'youtube-thumbnail', label: 'Thumbnail', hint: '16:9', width: 1280, height: 720 },
      { id: 'youtube-video', label: 'Video', hint: '16:9', width: 1920, height: 1080 },
    ],
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    sizes: [
      { id: 'pinterest-long', label: 'Long', hint: '10:21', width: 1000, height: 2100 },
      { id: 'pinterest-optimal', label: 'Optimal', hint: '2:3', width: 1000, height: 1500 },
      { id: 'pinterest-square', label: 'Square', hint: '1:1', width: 1000, height: 1000 },
    ],
  },
  {
    id: 'dribbble',
    label: 'Dribbble',
    sizes: [{ id: 'dribbble-shot', label: 'Shot', hint: '4:3', width: 1600, height: 1200 }],
  },
  {
    id: 'appstore',
    label: 'App Store',
    sizes: [
      ...APP_STORE_SCREENS.map(([id, label, width, height]) => ({ id: `appstore-${id}`, label, hint: `${width}:${height}`, width, height })),
      ...APP_STORE_SCREENS.map(([id, label, height, width]) => ({ id: `appstore-${id}-landscape`, label, hint: `${width}:${height}`, width, height })),
      { id: 'appstore-mac', label: 'Mac', hint: '16:10', width: 2880, height: 1800 },
    ],
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    sizes: [
      { id: 'linkedin-post', label: 'Post', hint: '1.91:1', width: 1200, height: 627 },
      { id: 'linkedin-cover', label: 'Cover', hint: '4:1', width: 1584, height: 396 },
    ],
  },
]

// ─── Backgrounds ────────────────────────────────────────────────────────────
// Glass, Desktop, Abstract and part of Earth are images of our own, made by
// scripts/mockup-backgrounds.mjs and mockup-shapes.mjs; the photos of Earth are
// free to use and come from Unsplash; everything else is layered CSS gradients
// and inline SVG noise. Nothing here comes from shots.so.

const T = 'rgba(0, 0, 0, 0)'
let seq = 0
/** Builds a preset with a sequential id inside its family. */
const bg = (family: string, label: string, css: string): BackgroundPreset => ({ id: `${family}-${++seq}`, label, css })

/** Encodes an SVG for use inside a CSS url(); '#' must be escaped as %23. */
const svg = (markup: string) => `url("data:image/svg+xml;utf8,${markup.replace(/#/g, '%23')}")`

/** Fractal noise tile, optionally tinted, for grain-based textures. */
function noise(frequency: number, octaves: number, opacity: number, stretch = '1 1'): string {
  return svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='${octaves}' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><g transform='scale(${stretch})'><rect width='100%' height='100%' filter='url(#n)' opacity='${opacity}'/></g></svg>`,
  )
}

const SOLIDS: [string, string][] = [
  ['White', '#ffffff'], ['Paper', '#f5f5f4'], ['Mist', '#e5e7eb'], ['Stone', '#e7e5e4'],
  ['Slate', '#94a3b8'], ['Steel', '#475569'], ['Charcoal', '#1f2937'], ['Ink', '#0a0a0a'],
  ['Coral', '#fca5a5'], ['Blush', '#fecdd3'], ['Apricot', '#fed7aa'], ['Sand', '#fde68a'],
  ['Lemon', '#fef08a'], ['Sun', '#fde047'], ['Lime', '#d9f99d'], ['Mint', '#86efac'],
  ['Pistachio', '#bbf7d0'], ['Aqua', '#99f6e4'], ['Ice', '#a5f3fc'], ['Sky', '#67e8f9'],
  ['sebascm', '#22d3ee'], ['Azure', '#7dd3fc'], ['Cornflower', '#93c5fd'], ['Periwinkle', '#a5b4fc'],
  ['Lavender', '#c4b5fd'], ['Lilac', '#d8b4fe'], ['Orchid', '#f0abfc'], ['Pink', '#f9a8d4'],
  ['Red', '#ef4444'], ['Tangerine', '#f97316'], ['Magenta', '#db2777'], ['Violet', '#7c3aed'],
  ['Blue', '#2563eb'], ['Emerald', '#059669'], ['Forest', '#14532d'], ['Navy', '#0f1b4c'],
]

const GRADIENTS: [string, string[], number?][] = [
  ['Sunset', ['#ffb347', '#ff2d95', '#c026ff']],
  ['Orchid', ['#ff4fd8', '#a020f0', '#6a00ff']],
  ['Blush', ['#ffffff', '#ffd6f5', '#e9b8ff']],
  ['Pastel Sky', ['#a5f3fc', '#fbcfe8', '#fef9c3']],
  ['Cotton', ['#67e8f9', '#c4b5fd', '#fbcfe8']],
  ['Peach Mint', ['#99f6e4', '#fda4af']],
  ['Lavender Mist', ['#fdf4ff', '#f5d0fe', '#e9d5ff']],
  ['Ice', ['#ffffff', '#e0f2fe']],
  ['Graphite', ['#27272a', '#52525b']],
  ['Aqua', ['#22d3ee', '#06b6d4']],
  ['Lagoon', ['#67e8f9', '#a5f3fc']],
  ['Periwinkle', ['#818cf8', '#c7d2fe']],
  ['Cream', ['#fef3c7', '#fef9c3']],
  ['Butter', ['#fef08a', '#fde68a', '#fcd34d']],
  ['Fire', ['#facc15', '#f97316', '#dc2626']],
  ['Vanilla', ['#fefce8', '#fde68a']],
  ['Teal', ['#5eead4', '#22d3ee']],
  ['Citrus', ['#bef264', '#fde047', '#fb7185']],
  ['Dream', ['#e0e7ff', '#fce7f3']],
  ['Indigo', ['#c7d2fe', '#a5b4fc', '#818cf8']],
  ['Dawn', ['#3b82f6', '#f472b6', '#fb923c']],
  ['Mint', ['#34d399', '#22d3ee', '#3b82f6']],
]

const cosmicBottom = (g1: string, g2: string, base: string) =>
  `radial-gradient(130% 70% at 50% 115%, ${g1} 0%, ${g2} 35%, ${T} 70%), ${base}`
const cosmicCorner = (g1: string, g2: string, base: string) =>
  `radial-gradient(100% 80% at 100% 0%, ${g1} 0%, ${g2} 30%, ${T} 65%), ${base}`
const cosmicBand = (g1: string, g2: string, base: string) =>
  `linear-gradient(160deg, ${T} 38%, ${g2} 54%, ${g1} 60%, ${T} 76%), ${base}`

const COSMIC: [string, string][] = [
  ['Rose', cosmicBottom('#ff7ad9', '#8b5cf6', '#0b0b1a')],
  ['Dusk', cosmicBottom('#f0abfc', '#6366f1', '#09090b')],
  ['Haze', cosmicBottom('#fb7185', '#a855f7', '#0f0f14')],
  ['Violet', cosmicCorner('#c084fc', '#4c1d95', '#0a0a14')],
  ['Nova', cosmicCorner('#60a5fa', '#1e3a8a', '#050510')],
  ['Eclipse', cosmicBottom('#e879f9', '#3b0764', '#030307')],
  ['Comet', cosmicBand('#f472b6', '#7c3aed', '#07070d')],
  ['Nebula', cosmicCorner('#f0abfc', '#6d28d9', '#08060f')],
  ['Pulsar', cosmicBand('#22d3ee', '#1e40af', '#030712')],
  ['Aurora', cosmicBottom('#5eead4', '#0e7490', '#020617')],
  ['Quasar', cosmicBand('#a5b4fc', '#4338ca', '#05050c')],
]

const arc = (c1: string, c2: string, at = '50% 130%') =>
  `radial-gradient(160% 100% at ${at}, ${c1} 0 38%, ${c2} 46%, #ffffff 60%)`
const ring = (c1: string, c2: string) =>
  `radial-gradient(140% 90% at 50% 120%, #ffffff 0 30%, ${c1} 40%, ${c2} 52%, #ffffff 66%)`
const halo = (c1: string, c2: string, at = '50% 50%') =>
  `radial-gradient(40% 35% at ${at}, ${c1} 0%, ${c2} 45%, #ffffff 75%)`

const MYSTIC: [string, string][] = [
  ['Arc', arc('#4f46e5', '#a5b4fc')],
  ['Glow', ring('#f0abfc', '#7c3aed')],
  ['Lilac', arc('#8b5cf6', '#c4b5fd')],
  ['Tide', arc('#6366f1', '#e0e7ff', '0% 120%')],
  ['Bloom', halo('#f0abfc', '#e9d5ff')],
  ['Mint', ring('#6ee7b7', '#10b981')],
  ['Wave', arc('#a855f7', '#f5d0fe', '100% 120%')],
  ['Orb', halo('#c084fc', '#f5d0fe', '50% 35%')],
  ['Dawn', arc('#fb7185', '#fecdd3')],
  ['Halo', ring('#a5b4fc', '#6366f1')],
  ['Pearl', halo('#e0e7ff', '#f5f3ff', '50% 60%')],
  ['Sunrise', arc('#f59e0b', '#fde68a')],
  ['Rose', ring('#fbcfe8', '#ec4899')],
  ['Lagoon', arc('#06b6d4', '#a5f3fc')],
  ['Candy', halo('#f472b6', '#fbcfe8', '40% 40%')],
  ['Gold', ring('#fde68a', '#f59e0b')],
]

/** Image backgrounds in the order they are offered: number of the file and name. */
const IMAGE_FAMILIES: Record<'glass' | 'desktop' | 'abstract' | 'earth', [number, string][]> = {
  glass: [[1, 'Cobalt'], [2, 'Amber'], [3, 'Flare'], [4, 'Ocean'], [5, 'Neon'], [6, 'Chrome'], [7, 'Copper'], [8, 'Rose'], [9, 'Prism'], [10, 'Fern'], [11, 'Pearl'], [12, 'Dusk']],
  // Veils, waves, discs, petals and beams take turns.
  desktop: [
    [28, 'Nebula'], [1, 'Tide'], [19, 'Nightfall'], [13, 'Poppy'], [33, 'Lilac'], [24, 'Spotlight'],
    [29, 'Abyss'], [3, 'Apricot'], [20, 'Lagoon'], [14, 'Iris'], [34, 'Coral'], [25, 'Ember'],
    [31, 'Aurora'], [2, 'Indigo'], [21, 'Sunrise'], [17, 'Raven'], [35, 'Breeze'], [26, 'Emerald'],
    [30, 'Amber'], [9, 'Reef'], [22, 'Eclipse'], [15, 'Orchid'], [36, 'Pearl'], [27, 'Violet'],
    [32, 'Smoke'], [11, 'Dusk'], [23, 'Mint'], [16, 'Fern'], [18, 'Porcelain'], [4, 'Peony'],
    [5, 'Jade'], [6, 'Magma'], [10, 'Meadow'], [7, 'Midnight'], [8, 'Snow'], [12, 'Graphite'],
  ],
  // The 3D ones first; from 1 to 12 they are soft flows of colour.
  abstract: [
    [14, 'Sapphire'], [22, 'Playdough'], [26, 'Foil'], [18, 'Topaz'], [32, 'Balloons'], [16, 'Amethyst'],
    [29, 'Bubblegum'], [34, 'Steel'], [15, 'Emerald'], [19, 'Bubbles'], [23, 'Twist'], [28, 'Facets'],
    [30, 'Grape'], [17, 'Honey'], [21, 'Moonstone'], [36, 'Gold'], [13, 'Lens'], [24, 'Garden'],
    [31, 'Mint'], [20, 'Rosé'], [33, 'Sky'], [27, 'Prism'], [25, 'Knot'], [35, 'Chrome'],
    [1, 'Plum'], [2, 'Reef'], [3, 'Lava'], [4, 'Amber'], [5, 'Frost'], [6, 'Jade'],
    [7, 'Candy'], [8, 'Berry'], [9, 'Cobalt'], [10, 'Smoke'], [11, 'Peach'], [12, 'Citrus'],
  ],
  earth: [[1, 'Alps'], [2, 'Sunset Ridge'], [3, 'Dunes'], [4, 'Sea'], [5, 'Sunset Sea'], [6, 'Highlands'], [7, 'Sahara'], [8, 'Night'], [9, 'Tundra'], [10, 'Grey Sea'], [11, 'Rosewood'], [12, 'Jungle']],
}

const imageBackground = (file: string) => `url("/images/mockups/fondos/${file}.webp") center / cover no-repeat`

function imageFamily(id: keyof typeof IMAGE_FAMILIES, label: string, first: BackgroundPreset[] = []): BackgroundCategory {
  const images = IMAGE_FAMILIES[id].map(([number, name]) => {
    const file = `${id}-${number}`
    return { id: file, label: name, css: imageBackground(file), thumb: imageBackground(`${file}-mini`) }
  })
  return { id, label, presets: [...first, ...images] }
}

/** Photos of the selection of `photos.json`, with their colours from top to bottom. */
const EARTH_PHOTOS: [label: string, id: number, width: number, height: number, sky: string, middle: string, ground: string][] = [
  ['Blue Ridge', 830, 5000, 3333, '#88a7d7', '#7797c7', '#040f36'],
  ['Namib', 525, 5000, 3333, '#a1bff2', '#beb9c5', '#a75031'],
  ['Blush', 213, 4928, 3264, '#dccfc2', '#c5b6b0', '#57667c'],
  ['Matterhorn', 906, 3840, 2880, '#a2b5e9', '#a5b4cb', '#414754'],
  ['Ember Peaks', 902, 3300, 2200, '#c1aea5', '#c07a50', '#c9590c'],
  ['Pine Mist', 634, 2200, 1467, '#fef8f5', '#919c8d', '#19262f'],
  ['Deep', 848, 4912, 3264, '#024c71', '#01638b', '#024458'],
  ['Alpenglow', 866, 4704, 3136, '#b7a6b2', '#c3b3bc', '#243c59'],
  ['Fjord', 1015, 5000, 3333, '#78b7ea', '#2f6ea3', '#577187'],
  ['Crest', 261, 2200, 1650, '#b7bcb7', '#967b64', '#8f7059'],
  ['Red Dusk', 715, 4272, 2848, '#a8899d', '#9d6a58', '#382324'],
  ['Mirror Lake', 575, 2509, 1673, '#6d9cce', '#3b4f55', '#4b7999'],
  ['Dolomites', 814, 5000, 3272, '#e2dde8', '#a296a5', '#483d49'],
  ['Shoreline', 640, 2509, 1673, '#a9b5ba', '#958a7d', '#b28e6f'],
  ['Night Dune', 184, 4288, 2848, '#170b1a', '#704541', '#481a05'],
  ['Swell', 912, 5000, 3333, '#7aa8cf', '#537cb1', '#395a90'],
  ['Cloud Sea', 583, 2509, 1673, '#a5afb0', '#ae9c8f', '#5f5954'],
  ['Island', 472, 5000, 3333, '#3d453f', '#9b9c98', '#5a625c'],
  ['Green Hills', 287, 4288, 2848, '#acb8c8', '#658654', '#babb6a'],
  ['Twilight', 769, 5000, 3333, '#141e35', '#6a566c', '#09080a'],
  ['Violet Bay', 950, 5000, 3333, '#d4d8fb', '#a492d1', '#7b65a1'],
  ['Canyon', 564, 2000, 1333, '#642c1b', '#793c26', '#7c3d20'],
  ['Cove', 851, 2592, 1565, '#1c7994', '#578784', '#937648'],
  ['Palms', 108, 2000, 1333, '#ece9e9', '#ded7d3', '#d2c1b4'],
]

/** Pixels a tile of the panel is shown at on a sharp screen. */
const TILE = { width: 132, height: 88 }

const photoPreset = ([label, id, width, height, ...colors]: (typeof EARTH_PHOTOS)[number]): BackgroundPreset => {
  const photo = { id, width, height }
  const css = `linear-gradient(${colors.join(', ')})`
  return { id: `photo-${id}`, label, css, photo, thumb: photoBackdrop(photo, TILE, css) }
}

const radiant = (c1: string, c2: string, a = '35% 40%', b = '65% 60%') =>
  `radial-gradient(45% 40% at ${a}, ${c1} 0%, ${T} 70%), radial-gradient(40% 40% at ${b}, ${c2} 0%, ${T} 70%), #ffffff`

const RADIANT: [string, string][] = [
  ['Violet', radiant('#c084fc', '#f472b6')],
  ['Iris', radiant('#818cf8', '#c084fc', '40% 35%', '60% 65%')],
  ['Petal', radiant('#fbcfe8', '#fda4af', '50% 30%', '50% 70%')],
  ['Ember', radiant('#fb923c', '#f43f5e')],
  ['Sun', radiant('#fb923c', '#fde047', '50% 50%', '50% 50%')],
  ['Coral', radiant('#fda4af', '#fdba74', '30% 60%', '70% 40%')],
  ['Dusk', radiant('#a855f7', '#fb923c', '70% 30%', '30% 70%')],
  ['Fuchsia', radiant('#e879f9', '#f97316')],
  ['Lilac', radiant('#d8b4fe', '#f0abfc', '60% 40%', '40% 60%')],
  ['Rose', radiant('#f472b6', '#c084fc', '35% 65%', '65% 35%')],
  ['Blush', radiant('#fecdd3', '#fbcfe8')],
  ['Mist', radiant('#e9d5ff', '#c7d2fe', '50% 60%', '50% 40%')],
  ['Night', 'radial-gradient(45% 40% at 40% 60%, #a855f7 0%, rgba(0, 0, 0, 0) 70%), radial-gradient(40% 40% at 60% 40%, #f97316 0%, rgba(0, 0, 0, 0) 70%), #18181b'],
  ['Gold', radiant('#fde047', '#f472b6', '40% 40%', '65% 65%')],
]

const TEXTURE: [string, string][] = [
  ['Paper', `${noise(0.9, 3, 0.18)}, #f7f5f0`],
  ['Linen', `repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.04) 0 1px, rgba(0, 0, 0, 0) 1px 3px), repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.04) 0 1px, rgba(0, 0, 0, 0) 1px 3px), #efe9dd`],
  ['Wood', `${noise(0.02, 3, 0.35, '1 12')}, repeating-linear-gradient(90deg, #a0643c 0 14px, #8a5230 18px 26px, #b07448 30px 40px)`],
  ['Brick', `repeating-linear-gradient(0deg, #8f4230 0 3px, rgba(0, 0, 0, 0) 3px 28px), repeating-linear-gradient(90deg, #8f4230 0 3px, rgba(0, 0, 0, 0) 3px 56px), ${noise(0.8, 2, 0.25)}, #b4583f`],
  ['Concrete', `${noise(0.65, 4, 0.45)}, #9ca3af`],
  ['Marble', `${noise(0.012, 5, 0.55, '1 3')}, #f4f4f5`],
  ['Obsidian', `${noise(0.015, 5, 0.4, '1 3')}, #111113`],
  ['Felt', `${noise(1.2, 2, 0.3)}, #14532d`],
  ['Leather', `${noise(0.35, 4, 0.4)}, #7c2d12`],
  ['Denim', `repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.05) 0 1px, rgba(0, 0, 0, 0) 1px 4px), ${noise(0.9, 2, 0.25)}, #1e3a5f`],
  ['Carbon', 'repeating-linear-gradient(45deg, #1a1a1a 0 4px, #242424 4px 8px), repeating-linear-gradient(-45deg, #1a1a1a 0 4px, #242424 4px 8px)'],
  ['Terrazzo', 'radial-gradient(circle at 20% 30%, #fb923c 0 3%, rgba(0, 0, 0, 0) 3.5%), radial-gradient(circle at 70% 20%, #0f766e 0 2.5%, rgba(0, 0, 0, 0) 3%), radial-gradient(circle at 45% 70%, #1e293b 0 2%, rgba(0, 0, 0, 0) 2.5%), radial-gradient(circle at 85% 75%, #f43f5e 0 2.5%, rgba(0, 0, 0, 0) 3%), #f5f0e8'],
  ['Grid', 'linear-gradient(rgba(34, 211, 238, 0.18) 1px, rgba(0, 0, 0, 0) 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgba(34, 211, 238, 0.18) 1px, rgba(0, 0, 0, 0) 1px) 0 0 / 28px 28px, #fdfdfb'],
]

function family(id: string, label: string, entries: [string, string][]): BackgroundCategory {
  seq = 0
  return { id, label, presets: entries.map(([name, css]) => bg(id, name, css)) }
}

export const BACKGROUND_CATEGORIES: BackgroundCategory[] = [
  family('solid', 'Solid', SOLIDS.map(([name, hex]) => [name, hex])),
  {
    id: 'gradient',
    label: 'Gradient',
    presets: [
      // First entry keeps a stable id: it is the default background.
      { id: 'gradient-sunset', label: 'Sunset', css: 'linear-gradient(140deg, #ff6432 12.8%, #ff0065 43.52%, #7b2eff 84.34%)' },
      ...family(
        'gradient',
        'Gradient',
        GRADIENTS.slice(1).map(([name, stops, angle = 135]): [string, string] => [name, `linear-gradient(${angle}deg, ${stops.join(', ')})`]),
      ).presets,
    ],
  },
  family('cosmic', 'Cosmic', COSMIC),
  family('mystic', 'Mystic', MYSTIC),
  family('radiant', 'Radiant', RADIANT),
  imageFamily('glass', 'Glass'),
  imageFamily('desktop', 'Desktop'),
  imageFamily('abstract', 'Abstract'),
  imageFamily('earth', 'Earth', EARTH_PHOTOS.map(photoPreset)),
  family('texture', 'Texture', TEXTURE),
]

export const BACKGROUNDS: BackgroundPreset[] = BACKGROUND_CATEGORIES.flatMap((c) => c.presets)

export function findBackground(id: string): BackgroundPreset | undefined {
  return BACKGROUNDS.find((b) => b.id === id)
}

export function findDevice(id: string): DevicePreset {
  return DEVICES.find((d) => d.id === id) ?? DEVICES[0]
}

/** One of the finishes of a device; the first, when it does not have the one that is asked for. */
export const findVariant = ({ variants }: DevicePreset, id?: string): DeviceVariant => variants.find((variant) => variant.id === id) ?? variants[0]

export function findSize(id: string): SizePreset | undefined {
  for (const group of SIZE_GROUPS) {
    const size = group.sizes.find((s) => s.id === id)
    if (size) return size
  }
  return undefined
}
