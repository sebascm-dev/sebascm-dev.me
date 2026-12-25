// Pictures that may be seen through. A codec only knows of colours, so how much
// there is of each picture goes apart, as another one in greys.

import type { Packet, PictureFormat } from '@/lib/video'
import { openPictureEncoder } from './encoder'

type Size = { width: number; height: number }
/** When a picture is seen, in µs. */
export type Moment = { timestamp: number; duration: number }

/** Reads the pixels of a picture. */
export function createReader({ width, height }: Size) {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  return (picture: CanvasImageSource): Uint8ClampedArray<ArrayBuffer> => {
    context.clearRect(0, 0, width, height)
    context.drawImage(picture, 0, 0)
    return context.getImageData(0, 0, width, height).data
  }
}

/** The colours of a picture on one side and, on the other, how much there is of it. */
function split(pixels: Uint8ClampedArray<ArrayBuffer>, { width, height }: Size, at: Moment) {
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

export type LayeredEncoder = {
  /** @param key Whether it has to stand on its own. */
  add: (picture: CanvasImageSource, at: Moment, key: boolean) => Promise<void>
  /** Waits for the last ones, and tells what they are like. */
  finish: () => Promise<PictureFormat>
  close: () => void
}

/**
 * @param codecs Names of the codec, from the best way of using it on.
 * @param through Whether the pictures may be seen through.
 * @param take Gets each picture once it is compressed, in order, with how much there is of it.
 */
export async function openLayeredEncoder(codecs: string[], size: Size & { fps: number }, through: boolean, take: (color: Packet, veil: Packet | null) => void): Promise<LayeredEncoder> {
  /** Those that wait for each other. */
  const [colors, veils]: Packet[][] = [[], []]
  const encoderOf = (list: Packet[]) =>
    openPictureEncoder(codecs, size, (packet) => {
      list.push(packet)
      while (colors.length > 0 && (!through || veils.length > 0)) take(colors.shift()!, veils.shift() ?? null)
    })
  const color = await encoderOf(colors)
  const veil = through ? await encoderOf(veils) : null
  const read = through ? createReader(size) : null
  return {
    async add(picture, at, key) {
      if (!veil || !read) return color.add(new VideoFrame(picture, at), key)
      const apart = split(read(picture), size, at)
      await Promise.all([color.add(apart.color, key), veil.add(apart.veil, key)])
    },
    async finish() {
      const [told] = await Promise.all([color.finish(), veil?.finish()])
      return told
    },
    close() {
      color.close()
      veil?.close()
    },
  }
}
