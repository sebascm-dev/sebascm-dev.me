// Pictures that move: the GIFs, and some WebP, PNG and AVIF files. A browser
// plays them at its own pace and there is no way to stop them, so they become
// videos: those can be cut, sped up and put in time with a film.

import { createWebm, paceOf, vp9Codecs } from '@/lib/video'
import { createReader, openLayeredEncoder, type LayeredEncoder } from './export/veil'

/** The most µs from one picture that stands on its own to the next: a player can only jump to these. */
const KEY_EVERY = 1_000_000

/** Opens a picture to go through what is seen in it; null when it stands still, or when the browser does not know how to. */
async function openMoving(file: File): Promise<ImageDecoder | null> {
  if (typeof ImageDecoder === 'undefined' || !(await ImageDecoder.isTypeSupported(file.type))) return null
  const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: file.type, preferAnimation: true })
  try {
    await decoder.tracks.ready
    const track = decoder.tracks.selectedTrack
    if (track?.animated && track.frameCount > 1) return decoder
  } catch {
    // Whoever shows it will tell that it cannot be read.
  }
  decoder.close()
  return null
}

export async function isMoving(file: File): Promise<boolean> {
  const decoder = await openMoving(file).catch(() => null)
  decoder?.close()
  return decoder !== null
}

/** Whether something is seen through some pixels, of four bytes. */
function hasHoles(pixels: Uint8ClampedArray): boolean {
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 255) return true
  return false
}

/** A picture made into a video that shows the same, or null when it does not move or the browser cannot make one. */
export async function videoOf(file: File): Promise<File | null> {
  const decoder = await openMoving(file)
  if (!decoder) return null
  const { frameCount } = decoder.tracks.selectedTrack!
  const see = async (frameIndex: number) => (await decoder.decode({ frameIndex })).image
  let encoder: LayeredEncoder | null = null
  try {
    // It goes through it twice: until its end nobody knows how long it lasts, nor whether it can be seen through.
    const durations: (number | null)[] = []
    let through = false
    const first = await see(0)
    // Colours are told by squares of two pixels: a side left with half a square loses it.
    const [width, height] = [first.displayWidth & ~1, first.displayHeight & ~1]
    first.close()
    const read = createReader({ width, height })
    for (let i = 0; i < frameCount; i++) {
      const frame = await see(i)
      durations.push(frame.duration)
      // Some have room for it and make no use of it.
      through ||= frame.format?.includes('A') !== false && hasHoles(read(frame))
      frame.close()
    }
    const moments = paceOf(durations)
    const total = moments[frameCount] / 1_000
    const fps = (frameCount * 1_000) / total

    const webm = createWebm({ total, fps: null, sound: null })
    encoder = await openLayeredEncoder(vp9Codecs(width, height, fps), { width, height, fps }, through, webm.add)
    let key = -Infinity
    for (let i = 0; i < frameCount; i++) {
      const frame = await see(i)
      const at = { timestamp: moments[i], duration: moments[i + 1] - moments[i] }
      const alone = at.timestamp - key >= KEY_EVERY
      if (alone) key = at.timestamp
      const whole = new VideoFrame(frame, { ...at, visibleRect: { x: 0, y: 0, width, height } })
      frame.close()
      try {
        await encoder.add(whole, at, alone)
      } finally {
        whole.close()
      }
    }
    const made = webm.finish(await encoder.finish(), through)
    return new File([made], file.name, { type: made.type })
  } finally {
    encoder?.close()
    decoder.close()
  }
}
