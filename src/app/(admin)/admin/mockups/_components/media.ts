// Turns the files the user drops into slide media and sounds, in the browser.

import { createFootage, extractPalette, type SlotMedia, type Sound } from '@/lib/mockup'
import { holdFile } from './files'
import { isMoving, videoOf } from './moving'
import { decode } from './soundBank'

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

function draw(img: CanvasImageSource, width: number, height: number, sampled = false) {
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

/** A picture to go behind or among others. One that moves stays as it begins: nobody could tell it when to. */
export async function readImage(file: File, tallest = Infinity): Promise<string> {
  const [image, moving] = await Promise.all([readAsDataUrl(file), isMoving(file)])
  const img = await loadImage(image)
  const { naturalWidth: width, naturalHeight: height } = img
  if (height <= tallest && !moving) return image
  const scale = Math.min(1, tallest / height)
  return draw(img, Math.round(width * scale), Math.round(height * scale)).canvas.toDataURL('image/png')
}

/** A picture to write among the words, no heavier than it needs to be. */
export const readIcon = (file: File) => readImage(file, ICON_HEIGHT)

/** The same picture always gets the same id, whatever its name. */
async function contentId(file: Blob): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(hash).slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Its longest side brought down to that of a thumbnail. */
function thumbOf(picture: CanvasImageSource, width: number, height: number): string {
  const scale = Math.min(1, THUMB_SIZE / Math.max(width, height))
  return draw(picture, Math.round(width * scale), Math.round(height * scale)).canvas.toDataURL('image/webp', 0.85)
}

async function readScreenshot(file: File): Promise<SlotMedia> {
  const [id, image] = await Promise.all([contentId(file), readAsDataUrl(file)])
  const img = await loadImage(image)
  // SVG files without a declared size report zero.
  const naturalWidth = img.naturalWidth || 1200
  const naturalHeight = img.naturalHeight || 900

  const { context } = draw(img, PALETTE_SAMPLE, PALETTE_SAMPLE, true)
  const palette = extractPalette(context.getImageData(0, 0, PALETTE_SAMPLE, PALETTE_SAMPLE).data, PALETTE_SIZE)

  const thumb = Math.max(naturalWidth, naturalHeight) <= THUMB_SIZE ? image : thumbOf(img, naturalWidth, naturalHeight)
  return { id, image, thumb, aspect: naturalWidth / naturalHeight, palette }
}

// ─── Videos ─────────────────────────────────────────────────────────────────

const VIDEO_NAMES = /\.(mp4|m4v|mov|webm)$/i
export const isVideoFile = ({ type, name }: File): boolean => type.startsWith('video/') || (type === '' && VIDEO_NAMES.test(name))
export const isPictureFile = ({ type }: File): boolean => type.startsWith('image/')

/** Waits for something to happen to a video, and for what it brings to be as wanted. */
function arrival(video: HTMLVideoElement, type: string, done = () => true): Promise<void> {
  return new Promise((resolve, reject) => {
    const off = new AbortController()
    const check = () => {
      if (!done()) return
      off.abort()
      resolve()
    }
    video.addEventListener(type, check, { signal: off.signal })
    video.addEventListener(
      'error',
      () => {
        off.abort()
        reject(video.error ?? new Error('video failed to load'))
      },
      { signal: off.signal },
    )
  })
}

/** Stops a video at a time of it, in seconds, with its frame ready to be drawn. */
export async function stopAt(video: HTMLVideoElement, time: number): Promise<void> {
  if (video.currentTime === time && video.readyState >= video.HAVE_CURRENT_DATA) return
  video.currentTime = time
  await arrival(video, 'seeked')
}

/** Further than the end of any video. */
const BEYOND = 1e7

/** A player with a video in it, still on its first frame. */
export async function openVideo(url: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url
  await arrival(video, 'loadeddata')
  // What a browser records does not say how long it is until its end is looked for.
  if (!Number.isFinite(video.duration)) {
    video.currentTime = BEYOND
    await arrival(video, 'durationchange', () => Number.isFinite(video.duration))
    await stopAt(video, 0)
  }
  return video
}

/** Lets go of a player and of what it had read. */
export function closeVideo(video: HTMLVideoElement) {
  video.pause()
  video.removeAttribute('src')
  video.load()
}

/** Each browser tells it its own way, and none of them the standard one. */
type Listener = HTMLVideoElement & { audioTracks?: ArrayLike<unknown>; mozHasAudio?: boolean; captureStream?: () => MediaStream }

/** Whether there is anything to hear in a video: most recordings of a screen have no sound at all. */
function hasSound(video: Listener): boolean {
  if (video.audioTracks) return video.audioTracks.length > 0
  if (video.mozHasAudio !== undefined) return video.mozHasAudio
  return !video.captureStream || video.captureStream().getAudioTracks().length > 0
}

/** Part of a long file, from each end, that tells it from any other: reading all of it would take too much memory. */
const SAMPLE = 1 << 20
const longFileId = (file: File) => contentId(new Blob([String(file.size), file.slice(0, SAMPLE), file.slice(-SAMPLE)]))

/** Moments of a video its colours are taken from: many begin or end in black. */
const PALETTE_MOMENTS = [0, 0.35, 0.7]

/** @param source What it was made of, if it was: that is what tells it from any other. */
async function readVideo(file: File, source = file): Promise<SlotMedia> {
  const url = URL.createObjectURL(file)
  try {
    const [id, video] = await Promise.all([longFileId(source), openVideo(url)])
    const { videoWidth: width, videoHeight: height, duration } = video
    if (!width || !height || !(duration > 0)) throw new Error('nothing to see in it')

    const { canvas } = draw(video, width, height)
    const image = canvas.toDataURL('image/webp', 0.94)
    const thumb = thumbOf(canvas, width, height)

    const { context } = draw(video, PALETTE_SAMPLE, PALETTE_SAMPLE, true)
    context.clearRect(0, 0, PALETTE_SAMPLE, PALETTE_SAMPLE)
    const share = Math.ceil(PALETTE_SAMPLE / PALETTE_MOMENTS.length)
    for (const [i, part] of PALETTE_MOMENTS.entries()) {
      await stopAt(video, duration * part)
      context.drawImage(video, 0, i * share, PALETTE_SAMPLE, share)
    }
    const palette = extractPalette(context.getImageData(0, 0, PALETTE_SAMPLE, PALETTE_SAMPLE).data, PALETTE_SIZE)

    const sound = hasSound(video) || null
    closeVideo(video)
    holdFile(id, file)
    return { id, image, thumb, aspect: width / height, palette, video: createFootage(id, { duration: Math.floor(duration * 1_000), width, height, sound }) }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** What goes on a device: a screenshot or, along with its file, something that moves. */
export async function readShot(file: File): Promise<{ shot: SlotMedia; film?: File }> {
  const film = isVideoFile(file) ? file : await videoOf(file).catch(() => null)
  return film ? { shot: await readVideo(film, file), film } : { shot: await readScreenshot(file) }
}

// ─── Sounds ─────────────────────────────────────────────────────────────────

const SOUND_NAMES = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/i
export const isSoundFile = ({ type, name }: File): boolean => type.startsWith('audio/') || (type === '' && SOUND_NAMES.test(name))

/** Seconds of the longest sound: all of it has to be in memory to be heard. */
const LONGEST_SOUND = 15 * 60
export class SoundTooLong extends Error {}

export async function readSound(file: File): Promise<Sound> {
  const [id, { duration }] = await Promise.all([longFileId(file), decode(file)])
  if (duration > LONGEST_SOUND) throw new SoundTooLong()
  holdFile(id, file)
  return { id, own: true, label: captionOf(file), duration: Math.floor(duration * 1_000) }
}
