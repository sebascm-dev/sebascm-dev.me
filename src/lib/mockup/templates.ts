// Templates: complete one-click compositions, grouped like the shots.so
// gallery. Each one is a patch over the default state, so anything it does
// not mention starts clean.

import { DEFAULT_MOCKUP_STATE, DEVICE_COMBOS, applyCombo, settled, type MockupState } from './state'
import { TEXT_TEMPLATES, applyTextTemplate, type TextItem } from './text'

export type TemplateCategoryId = 'promo' | 'launch' | 'combo' | 'desktop' | 'shadow' | 'showcase'

export const TEMPLATE_CATEGORIES: { id: TemplateCategoryId; label: string }[] = [
  { id: 'promo', label: 'Promoción de producto' },
  { id: 'launch', label: 'Lanzamientos con texto' },
  { id: 'combo', label: 'Varios dispositivos' },
  { id: 'desktop', label: 'Escritorio' },
  { id: 'shadow', label: 'Luces y sombras' },
  { id: 'showcase', label: 'Interfaz limpia' },
]

/** Settings a template never touches: they belong to the export, not the look. */
type TemplatePatch = Partial<Omit<MockupState, 'exportFormat' | 'exportScale'>>

export type Template = {
  id: string
  label: string
  category: TemplateCategoryId
  patch: TemplatePatch
}

const combo = (id: string, comboId: string, patch: TemplatePatch): Template => {
  const source = DEVICE_COMBOS.find((c) => c.id === comboId)!
  const { deviceId, variantId, slotDevices, count, arrangementId } = applyCombo(DEFAULT_MOCKUP_STATE, source)
  return { id, label: source.label, category: 'combo', patch: { deviceId, variantId, slotDevices, count, arrangementId, ...patch } }
}

/** Lines of a text template, written with their sample copy. */
const lines = (templateId: string): TextItem[] => applyTextTemplate([], TEXT_TEMPLATES.find((t) => t.id === templateId)!)
/** Same lines in ink, for the pale backdrops. */
const inkLines = (templateId: string): TextItem[] => lines(templateId).map((line) => ({ ...line, fill: '#18181b' }))

export const TEMPLATES: Template[] = [
  // Product promotion — bold, angled hero shots on dark, glowing backdrops.
  {
    id: 'promo-screenshot',
    label: 'Captura',
    category: 'promo',
    patch: { deviceId: 'screenshot', variantId: 'default', backgroundId: 'cosmic-5', rotateX: 22, rotateY: -20, rotateZ: 10, zoom: 142, offsetX: 10, offsetY: 6, shadowMode: 'adaptive', shadowOpacity: 60, radius: 20 },
  },
  {
    id: 'promo-ipad',
    label: 'iPad Pro 13 M5',
    category: 'promo',
    patch: { deviceId: 'ipad-pro-13', variantId: 'black', backgroundId: 'glass-10', rotateX: 12, rotateY: 16, rotateZ: -4, zoom: 106, shadowMode: 'spread', shadowOpacity: 55 },
  },
  {
    id: 'promo-macbook',
    label: 'MacBook Pro 16',
    category: 'promo',
    patch: { deviceId: 'macbook-pro-16', variantId: 'black', backgroundId: 'cosmic-9', rotateX: 16, rotateY: -12, zoom: 110, shadowMode: 'adaptive', shadowOpacity: 50, lightIntensity: 25 },
  },
  {
    id: 'promo-shapes',
    label: 'Formas de cromo',
    category: 'promo',
    patch: { deviceId: 'browser', variantId: 'safari-dark', backgroundId: 'cosmic-1', sceneId: 'shapes', shapesSet: 'chrome', shapesComposition: 0, shadowMode: 'realistic', shadowOpacity: 55 },
  },

  // Launches — headline plus device, the classic announcement layouts.
  {
    id: 'launch-top',
    label: 'Título y navegador',
    category: 'launch',
    patch: { deviceId: 'browser', variantId: 'safari-dark', backgroundId: 'desktop-28', texts: lines('two-classic'), textPosition: 'top', shadowMode: 'realistic', shadowOpacity: 55 },
  },
  {
    id: 'launch-side',
    label: 'Título y móvil',
    category: 'launch',
    patch: { deviceId: 'iphone-18-pro', variantId: 'black', backgroundId: 'gradient-sunset', texts: lines('three-launch'), textPosition: 'left', textAlign: 'left', zoom: 112, rotateZ: 6 },
  },
  {
    id: 'launch-laptop',
    label: 'Título y portátil',
    category: 'launch',
    patch: { deviceId: 'macbook-pro-14', variantId: 'black', backgroundId: 'solid-2', texts: inkLines('three-serif'), textPosition: 'top', shadowOpacity: 35 },
  },
  {
    id: 'launch-dark',
    label: 'Anuncio oscuro',
    category: 'launch',
    patch: { deviceId: 'screenshot', variantId: 'default', styleId: 'glass-dark', backgroundId: 'cosmic-1', texts: lines('two-duotone'), textPosition: 'left', textAlign: 'left', rotateY: -18, rotateX: 6, zoom: 96 },
  },

  // Device combos on neutral or soft backdrops.
  combo('combo-laptop-phone', 'laptop-phone', { backgroundId: 'desktop-2', shadowOpacity: 50 }),
  combo('combo-laptop-tablet-phone', 'laptop-tablet-phone', { backgroundId: 'solid-3', shadowOpacity: 40 }),
  combo('combo-browser-phone', 'browser-phone', { backgroundId: 'abstract-1', shadowOpacity: 50 }),
  combo('combo-tablet-phone-watch', 'tablet-phone-watch', { backgroundId: 'earth-3', shadowOpacity: 50 }),

  // Desktop — browser windows on macOS-like wallpapers.
  {
    id: 'desktop-browser-dark',
    label: 'Navegador',
    category: 'desktop',
    patch: { deviceId: 'browser', variantId: 'chrome-dark', backgroundId: 'desktop-1', zoom: 101, shadowMode: 'realistic', shadowOpacity: 45 },
  },
  {
    id: 'desktop-browser-light',
    label: 'Navegador',
    category: 'desktop',
    patch: { deviceId: 'browser', variantId: 'safari-light', backgroundId: 'desktop-2', zoom: 98, shadowMode: 'realistic', shadowOpacity: 40 },
  },
  {
    id: 'desktop-imac',
    label: 'iMac 24',
    category: 'desktop',
    patch: { deviceId: 'imac-24', variantId: 'blue', backgroundId: 'desktop-8', zoom: 96, shadowMode: 'spread', shadowOpacity: 45 },
  },

  // Light and shadow — phones on pale surfaces under window light and foliage.
  {
    id: 'shadow-duo',
    label: 'iPhone 16 Plus',
    category: 'shadow',
    patch: { deviceId: 'iphone-16-plus', variantId: 'black', count: 2, arrangementId: 'duo-diagonal', backgroundId: 'solid-2', sceneId: 'shadow', sceneShadowId: 'leaves', sceneOpacity: 55, sceneLayer: 'overlay', zoom: 104 },
  },
  {
    id: 'shadow-iphone',
    label: 'iPhone 16',
    category: 'shadow',
    patch: { deviceId: 'iphone-16', variantId: 'white', backgroundId: 'solid-3', sceneId: 'shadow', sceneShadowId: 'monstera', sceneOpacity: 60, sceneLayer: 'overlay', zoom: 94 },
  },
  {
    id: 'shadow-trio',
    label: 'iPhone 16 Pro Max',
    category: 'shadow',
    patch: { deviceId: 'iphone-16-pro-max', variantId: 'black', count: 3, arrangementId: 'phone-trio', backgroundId: 'solid-1', sceneId: 'shadow', sceneShadowId: 'palm', sceneOpacity: 50, sceneLayer: 'overlay' },
  },
  {
    id: 'shadow-ipad',
    label: 'iPad Pro 13 M5',
    category: 'shadow',
    patch: { deviceId: 'ipad-pro-13', variantId: 'black', backgroundId: 'solid-4', sceneId: 'shadow', sceneShadowId: 'blinds', sceneOpacity: 55, sceneLayer: 'overlay', rotateZ: -6, zoom: 96 },
  },
  {
    id: 'shadow-screenshot',
    label: 'Captura',
    category: 'shadow',
    patch: { deviceId: 'screenshot', variantId: 'default', backgroundId: 'solid-3', sceneId: 'shadow', sceneShadowId: 'foliage', sceneOpacity: 60, sceneLayer: 'underlay', zoom: 91, radius: 16 },
  },

  // Clean interface — bright, product-first layouts.
  {
    id: 'showcase-iphone',
    label: 'iPhone 16 Pro',
    category: 'showcase',
    patch: { deviceId: 'iphone-16-pro', variantId: 'black', backgroundId: 'solid-1', shadowMode: 'spread', shadowOpacity: 35, zoom: 96 },
  },
  {
    id: 'showcase-angled',
    label: 'iPhone 16 Pro',
    category: 'showcase',
    patch: { deviceId: 'iphone-16-pro', variantId: 'white', backgroundId: 'solid-3', rotateY: -28, rotateX: 6, zoom: 101, offsetX: 6, shadowMode: 'spread', shadowOpacity: 40 },
  },
  {
    id: 'showcase-card',
    label: 'Captura',
    category: 'showcase',
    patch: { deviceId: 'screenshot', variantId: 'default', styleId: 'card', backgroundId: 'solid-2', zoom: 89, shadowMode: 'hug', shadowOpacity: 30, radius: 14 },
  },
  {
    id: 'showcase-shapes',
    label: 'Formas de cristal',
    category: 'showcase',
    patch: { deviceId: 'iphone-18-pro', variantId: 'black', backgroundId: 'solid-3', sceneId: 'shapes', shapesSet: 'glass', shapesComposition: 0, shadowMode: 'spread', shadowOpacity: 35 },
  },
  {
    id: 'showcase-duo-dark',
    label: 'iPhone 16',
    category: 'showcase',
    patch: { deviceId: 'iphone-16', variantId: 'white', count: 2, arrangementId: 'phone-open', backgroundId: 'solid-8', zoom: 104, shadowMode: 'spread', shadowOpacity: 55 },
  },
  {
    id: 'showcase-trio',
    label: 'iPhone 16',
    category: 'showcase',
    patch: { deviceId: 'iphone-16', variantId: 'black', count: 3, arrangementId: 'phone-fan', backgroundId: 'solid-1', zoom: 104, shadowMode: 'spread', shadowOpacity: 40 },
  },
]

/**
 * Starts from the defaults so nothing from the previous look leaks in, then
 * applies the template, keeping only the user's export choices and canvas size.
 */
export function applyTemplate(state: MockupState, template: Template): MockupState {
  return settled({
    ...DEFAULT_MOCKUP_STATE,
    sizeId: state.sizeId,
    width: state.width,
    height: state.height,
    exportFormat: state.exportFormat,
    exportScale: state.exportScale,
    windowUrl: state.windowUrl,
    ...template.patch,
  })
}
