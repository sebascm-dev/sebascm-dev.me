// Turns the files the user drops into slide media, in the browser.

import { extractPalette, type SlotMedia } from '@/lib/mockup'

/** Side of the square the screenshot is shrunk to before sampling colours. */
const PALETTE_SAMPLE = 128
const PALETTE_SIZE = 7
/** Longest side of the copy used by thumbnails. */
const THUMB_SIZE = 560
/** Height of the pictures written among the words, sharp in a 6K title. */
const ICON_HEIGHT = 512

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    // A data URL keeps the bytes inline, which is what lets html-to-image
    // serialise the canvas without tripping over cross-origin restrictions.
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image failed to load'))
    img.src = src
  })
}

function draw(img: HTMLImageElement, width: number, height: number, sampled = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: sampled })
  if (!context) throw new Error('2d context unavailable')
  // Sampling takes real pixels: smoothing would invent the blends of each edge.
  context.imageSmoothingEnabled = !sampled
  context.imageSmoothingQuality = 'high'
  context.drawImage(img, 0, 0, width, height)
  return { canvas, context }
}

/** Name of a file as a caption: without its extension. */
export const captionOf = (file: File) => file.name.replace(/\.[a-z0-9]{2,5}$/i, '').trim() || 'Captura'

export async function readImage(file: File): Promise<string> {
  const image = await readAsDataUrl(file)
  await loadImage(image)
  return image
}

/** A picture to write among the words, no heavier than it needs to be. */
export async function readIcon(file: File): Promise<string> {
  const image = await readAsDataUrl(file)
  const img = await loadImage(image)
  if (img.naturalHeight <= ICON_HEIGHT) return image
  return draw(img, Math.round((img.naturalWidth / img.naturalHeight) * ICON_HEIGHT), ICON_HEIGHT).canvas.toDataURL('image/png')
}

/** The same picture always gets the same id, whatever its name. */
async function contentId(file: File): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash).slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export async function readScreenshot(file: File): Promise<SlotMedia> {
  const [id, image] = await Promise.all([contentId(file), readAsDataUrl(file)])
  const img = await loadImage(image)
  // SVG files without a declared size report zero.
  const naturalWidth = img.naturalWidth || 1200
  const naturalHeight = img.naturalHeight || 900

  const { context } = draw(img, PALETTE_SAMPLE, PALETTE_SAMPLE, true)
  const palette = extractPalette(context.getImageData(0, 0, PALETTE_SAMPLE, PALETTE_SAMPLE).data, PALETTE_SIZE)

  const scale = Math.min(1, THUMB_SIZE / Math.max(naturalWidth, naturalHeight))
  const thumb = scale === 1 ? image : draw(img, Math.round(naturalWidth * scale), Math.round(naturalHeight * scale)).canvas.toDataURL('image/webp', 0.85)

  return { id, image, thumb, aspect: naturalWidth / naturalHeight, palette }
}
