// Makes the file of a film. It goes through it picture by picture, and each of
// them is compressed while the next one is drawn.

import { filmLength, filmSize, scenesOf, type FilmFormat, type Fineness, type Slide, type StudioDoc } from '@/lib/mockup'
import { avcCodecs, createMp4, createWebm, vp9Codecs, type Packet } from '@/lib/video'
import { encodeSound, openPictureEncoder } from './encoder'
import { openGif } from './gif'
import { mixDown } from './mixdown'
import { openStage } from './stage'

export type FilmOrder = Fineness & {
  doc: StudioDoc
  format: FilmFormat
  /** Without what there is behind the mockup. */
  bare: boolean
  /** The only slide that is wanted; without one, all of them. */
  slideId: string | null
}

export type FilmFile = {
  file: Blob
  width: number
  height: number
  /** There was something to be heard, but the browser does not know how to write it. */
  muted: boolean
}

/** Whoever waits for the file. */
export type Watcher = {
  /** Element in which the pictures are drawn, in sight. */
  host: HTMLElement
  signal: AbortSignal
  /** Told each time there is something new, with the part that is done. */
  progress: (done: number) => void
}

const withoutBackground = (slide: Slide): Slide => ({ ...slide, state: { ...slide.state, backgroundId: 'transparent', noise: 0 } })

/** Seconds from one picture that stands on its own to the next: a player can only jump to these. */
const KEY_EVERY = 2

/** Reads the pixels of a picture. */
function createReader(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  return (picture: CanvasImageSource): Uint8ClampedArray<ArrayBuffer> => {
    context.clearRect(0, 0, width, height)
    context.drawImage(picture, 0, 0)
    return context.getImageData(0, 0, width, height).data
  }
}

export async function makeFilm({ doc, format, side, rate, bare, slideId }: FilmOrder, { host, signal, progress }: Watcher): Promise<FilmFile> {
  const alone = scenesOf(doc).find(({ slide }) => slide.id === slideId)
  const { start, end } = alone ?? { start: 0, end: filmLength(doc) }
  const chosen = alone ? [alone.slide] : doc.slides
  const slides = bare ? chosen.map(withoutBackground) : chosen
  const size = filmSize(slides[0].state, side)
  const through = format !== 'mp4' && slides.some(({ state }) => state.backgroundId === 'transparent')
  const total = end - start
  const count = Math.max(1, Math.round((total * rate) / 1_000))
  /** Time of the film at which each picture is taken, in ms. */
  const timeOf = (index: number) => (index * 1_000) / rate
  const micro = (index: number) => Math.round((index * 1_000_000) / rate)
  /** Pictures with which another slide comes. */
  const cuts = new Set(scenesOf({ slides }).map((scene) => Math.ceil((scene.start * rate) / 1_000)))

  const mix = format === 'gif' ? null : await mixDown(doc, { start, end })
  signal.throwIfAborted()
  const sound = mix && (await encodeSound(mix, format === 'mp4' ? 'mp4a.40.2' : 'opus'))
  const muted = mix !== null && sound === null

  const stage = openStage(slides, host, size, signal)
  /** What has to be let go of, however it ends. */
  const open: { close: () => void }[] = [stage]
  try {
    if (format === 'gif') {
      const gif = openGif({ ...size, rate, through })
      open.push(gif)
      const read = createReader(size.width, size.height)
      for (let i = 0; i < count; i++) {
        await gif.add(read(await stage.draw(timeOf(i))), cuts.has(i))
        progress((i + 1) / count)
      }
      return { file: await gif.finish(), ...size, muted }
    }

    const file = format === 'mp4' ? createMp4({ total, fps: rate, sound }) : createWebm({ total, fps: rate, sound })
    /** Pictures, and what is seen through each of them, that wait for each other. */
    const pairs: { colors: Packet[]; veils: Packet[] } = { colors: [], veils: [] }
    const pair = () => {
      while (pairs.colors.length > 0 && (!through || pairs.veils.length > 0)) file.add(pairs.colors.shift()!, through ? pairs.veils.shift()! : null)
    }
    const encoderOf = async (list: Packet[]) => {
      const encoder = await openPictureEncoder(format === 'mp4' ? avcCodecs(size.width, size.height, rate) : vp9Codecs(size.width, size.height, rate), { ...size, fps: rate }, (packet) => {
        list.push(packet)
        pair()
      })
      open.push(encoder)
      return encoder
    }
    const colors = await encoderOf(pairs.colors)
    const veils = through ? await encoderOf(pairs.veils) : null
    const read = through ? createReader(size.width, size.height) : null

    for (let i = 0; i < count; i++) {
      const picture = await stage.draw(timeOf(i))
      const key = i % (KEY_EVERY * rate) === 0 || cuts.has(i)
      const at = { timestamp: micro(i), duration: micro(i + 1) - micro(i) }
      if (read && veils) {
        const { color, veil } = split(read(picture), size, at)
        await Promise.all([colors.add(color, key), veils.add(veil, key)])
      } else await colors.add(new VideoFrame(picture, at), key)
      progress((i + 1) / count)
    }
    const [told] = await Promise.all([colors.finish(), veils?.finish()])
    return { file: file.finish(told, through), ...size, muted }
  } finally {
    for (const { close } of open) close()
  }
}

/** The colours of a picture on one side and, on the other, how much is seen through it. */
function split(pixels: Uint8ClampedArray<ArrayBuffer>, { width, height }: { width: number; height: number }, at: { timestamp: number; duration: number }) {
  const area = width * height
  // Greys are told by a plane of light, and two of colour that are half as wide and as tall.
  const veil = new Uint8Array(area * 1.5).fill(128, area)
  for (let i = 0; i < area; i++) {
    veil[i] = pixels[4 * i + 3]
    pixels[4 * i + 3] = 255
  }
  return {
    color: new VideoFrame(pixels, { format: 'RGBX', codedWidth: width, codedHeight: height, ...at }),
    veil: new VideoFrame(veil, { format: 'I420', codedWidth: width, codedHeight: height, colorSpace: { fullRange: true, matrix: 'bt709', primaries: 'bt709', transfer: 'bt709' }, ...at }),
  }
}
