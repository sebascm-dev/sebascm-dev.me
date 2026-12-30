'use client'

import { useEffect } from 'react'
import { calendarReminder, drawConfirmation } from './accessories'
import {
  applyTemplate,
  BACKGROUNDS,
  createText,
  CUSTOM_GRADIENT_ID,
  createSlide,
  DEFAULT_MOCKUP_STATE,
  deviceForSlot,
  TEMPLATES,
  extractPalette,
  findDevice,
  screenAspect,
  wholeZoom,
} from '@/lib/mockup'
import { renderSlide } from '../(admin)/admin/mockups/_components/renderSlide'

const templates = TEMPLATES.filter((t) => !t.patch.texts?.length)

// Find a nearby line of whitespace so the enlarged area doesn't slice through glyphs.
function detailBounds(pic: HTMLImageElement, [start, height]: [number, number]) {
  const sample = document.createElement('canvas')
  sample.width = 180
  sample.height = 600
  const ctx = sample.getContext('2d')!
  ctx.drawImage(pic, 0, 0, sample.width, sample.height)
  const pixels = ctx.getImageData(0, 0, sample.width, sample.height).data
  const quiet = Array.from({ length: sample.height }, (_, y) => {
    let changes = 0
    for (let x = 10; x < 170; x++) {
      const i = (y * 180 + x) * 4
      if (Math.abs(pixels[i + 1] - pixels[i - 3]) > 18) changes++
    }
    return changes <= 4
  })
  function edge(percent: number, sign: number) {
    const row = Math.round(percent * 6)
    for (let d = 0; d <= 24; d++) {
      const y = row + d * sign
      if (y <= 0 || y >= 600) return Math.max(0, Math.min(600, y))
      if (quiet[y - 1] && quiet[y] && quiet[y + 1]) return y
    }
    return row
  }
  const top = edge(start, -1)
  return { top: (pic.naturalHeight * top) / 600, h: (pic.naturalHeight * (edge(start + height, 1) - top)) / 600 }
}
const looks = templates.map((t) => {
  const state = applyTemplate(DEFAULT_MOCKUP_STATE, t)
  return {
    id: t.id,
    label: t.label,
    background: state.backgroundId,
    slots: Array.from({ length: state.count }, (_, i) => deviceForSlot(state, i).deviceId),
  }
})

async function render({
  accessory,
  template,
  images,
  zoom,
  background,
  direction,
  colors,
  headline,
  kicker,
  detail,
  reverse = false,
  apart = false,
}: {
  accessory?: 'correo' | 'calendario'
  template: string
  images: string[]
  zoom?: number
  background?: string
  direction?: string
  colors?: string[]
  headline?: string
  kicker?: string
  detail?: [number, number]
  reverse?: boolean
  apart?: boolean
}) {
  const choice = templates.find((t) => t.id === template)
  if (accessory === 'calendario') images = [...images, calendarReminder()]
  if (!choice) throw Error('Plantilla desconocida')
  const state = applyTemplate(
    { ...DEFAULT_MOCKUP_STATE, width: 2560, height: 1440 },
    choice,
  )
  if (template === 'desktop-browser-light' && images.length === 2) {
    state.count = 2
    state.arrangementId = direction === 'profundidad' ? 'duo-facing' : direction === 'luz' ? 'duo-stagger' : 'duo-overlap'
  }
  if (images.length !== state.count) throw Error('Revisa el número de capturas de la plantilla')
  if (colors && direction) {
    state.backgroundId = CUSTOM_GRADIENT_ID
    state.customGradient = { kind: 'blend', angle: 42, colors }
    state.shadowMode = 'spread'
    state.shadowOpacity = 34
    state.lightX = -0.5
    state.lightY = -0.8
    state.sceneId = direction === 'estudio' ? 'none' : 'shadow'
    state.sceneLayer = 'underlay'
    state.sceneOpacity = direction === 'luz' ? 19 : 12
    state.sceneShadowId = direction === 'luz' ? 'leaves' : 'blinds'
  }
  // Separados, el móvil no tapa el texto que el portátil tenga a la derecha.
  if (template === 'combo-laptop-phone' && apart) state.arrangementId = 'mix-level'
  if (template === 'shadow-duo') state.arrangementId = 'phone-pair'
  if (headline && !detail) {
    const dark = direction !== 'luz'
    state.zoom = state.count === 2 ? 99 : 107
    state.texts = [
      ...(kicker
        ? [
            createText(kicker, {
              fontId: 'geist',
              size: 1.25,
              weight: 500,
              tracking: 0.09,
              uppercase: true,
              fill: dark ? '#cefbff' : '#244858',
            }),
          ]
        : []),
      createText(headline, {
        fontId: 'geist',
        size: headline.length > 28 ? 2.45 : 3.1,
        weight: 700,
        lineHeight: 1.04,
        tracking: -0.05,
        fill: dark ? '#ffffff' : '#0a2132',
      }),
    ]
    state.textWidth = 23
    state.textPosition = 'left'
    state.textAlign = 'left'
    state.textGap = 16
    state.gapToMockup = 55
  }
  if (background) {
    if (!BACKGROUNDS.some((t) => t.id === background)) throw Error('Fondo desconocido')
    state.backgroundId = background
  }
  if (zoom) state.zoom = Math.max(50, Math.min(150, zoom))
  // La iluminación ambiental queda detrás del producto, incluso con una
  // plantilla del catálogo que originalmente superponía sombras al texto.
  state.sceneLayer = 'underlay'
  state.lightIntensity = 0
  state.noise = 5
  state.bgBlur = direction === 'estudio' ? 4 : 1
  const side = reverse ? -1 : 1
  if (state.count === 3 && state.deviceId.startsWith('iphone')) {
    state.arrangementId = direction === 'estudio' ? 'phone-trio-steps' : 'phone-fan'
    state.zoom = Math.min(state.zoom, direction === 'estudio' ? 112 : 107)
    state.shadowMode = 'hug'
    state.shadowOpacity = 19
  }
  if (state.count === 1 && !detail && !headline) {
    state.rotateY = direction === 'estudio' ? 0 : -7 * side
    state.rotateZ = direction === 'profundidad' ? -2 * side : 0
    // Una ventana sola aguanta más tamaño que un móvil sin salirse del lienzo.
    state.zoom = Math.min(state.zoom, state.deviceId.startsWith('iphone') ? 108 : 122)
  }
  if (detail || accessory === 'correo') {
    if (images.length !== 1 || (detail && detail[0] + detail[1] > 100) || !state.deviceId.startsWith('iphone'))
      throw Error('Usa un iPhone en lienzo horizontal con una zona válida')
    state.offsetX = -26 * side
    state.rotateY = (direction === 'estudio' ? -5 : -15) * side
    state.rotateZ = (direction === 'luz' ? 4 : -5) * side
    state.rotateX = 3
    state.zoom = Math.min(zoom ?? 112, 112)
  }
  state.windowUrl = ''
  state.windowRatio = 'auto'
  const slide = createSlide(state)
  await Promise.all(
    images.map(async (image, i) => {
      const pic = new Image()
      pic.src = image
      await pic.decode()
      const slot = deviceForSlot(state, i)
      const ratio = screenAspect(findDevice(slot.deviceId), { landscape: slot.landscape })
      const aspect = pic.naturalWidth / pic.naturalHeight
      const zoom = ratio ? wholeZoom(aspect, ratio) : 100
      if (zoom < 85)
        throw Error(
          'La captura ' +
            (i + 1) +
            ' no encaja en ' +
            slot.deviceId +
            '. Cambia dispositivo o usa plantilla automática.',
        )
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 48
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(pic, 0, 0, 48, 48)
      slide.media[i] = {
        image,
        thumb: image,
        aspect,
        framing: { zoom, x: 50, y: 50 },
        palette: extractPalette(ctx.getImageData(0, 0, 48, 48).data, 6),
      }
    }),
  )
  const out = await renderSlide(slide, document.body, state.width)
  if (accessory === 'correo') drawConfirmation(out, reverse)
  if (detail) {
    // Reproduce el área elegida directamente de la captura, antes del escalado del teléfono.
    const pic = new Image()
    pic.src = images[0]
    await pic.decode()
    const ctx = out.getContext('2d')!
    const { top, h } = detailBounds(pic, detail)
    const scale = Math.min((out.width * 0.49) / pic.naturalWidth, (out.height * 0.79) / h)
    const w = pic.naturalWidth * scale
    const x = out.width * (reverse ? 0.335 : 0.665) - w / 2
    const y = (out.height - h * scale) / 2
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x - 12, y - 12, w + 24, h * scale + 24, 48)
    ctx.fillStyle = '#ffffff2b'
    ctx.fill()
    ctx.strokeStyle = '#ffffff8a'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(x, y, w, h * scale, 36)
    ctx.shadowColor = '#08183155'
    ctx.shadowOffsetY = 25
    ctx.shadowBlur = 65
    ctx.fillStyle = 'white'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.clip()
    ctx.drawImage(pic, 0, top, pic.naturalWidth, h, x, y, w, h * scale)
    ctx.restore()
  }
  // El MCP codifica una sola vez en WebP al recibir el lienzo sin pérdidas.
  return out.toDataURL('image/png')
}

export default function Renderer() {
  useEffect(() => {
    const target = window as Window & {
      mockupStudio?: { backgrounds: string[]; looks: typeof looks; render: typeof render }
    }
    target.mockupStudio = { looks, render, backgrounds: BACKGROUNDS.map((b) => b.id) }
    return () => {
      delete target.mockupStudio
    }
  }, [])
  return <p>Motor local del estudio de mockups</p>
}
