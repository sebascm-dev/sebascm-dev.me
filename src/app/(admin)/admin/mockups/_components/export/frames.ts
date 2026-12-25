// Reads the frames of a video one by one, for each picture of the film to have
// the one it should: a player shows them when it can, and that is not enough
// for a file.

import { isMp4, isWebm, readAhead, readMp4, readWebm, sourceOf, type PictureTrack } from '@/lib/video'
import { fileOf, fileUrl } from '../files'
import { closeVideo, openVideo, stopAt } from '../media'
import type { Turn } from '../projector'

/** What there is to see, and what it has to be turned. */
export type Frame = { picture: CanvasImageSource; turn: Turn }

/** Whoever reads the frames of a video. Each one is there until the next is asked for. */
export type Reader = {
  /** @param time Ms since the video starts. */
  at: (time: number) => Promise<Frame>
  close: () => void
}

/** Ms by which a frame is asked for late: just when one takes over from another, it is the new one that is wanted. */
const LATE = 1
/** Pictures sent to be decoded without having come back. */
const AHEAD = 8
/** Bytes of the file read at once. */
const ROOM = 4 << 20

/** The last of some sorted numbers that is not over another one; the first, when all of them are. */
function lastUpTo(sorted: ArrayLike<number>, value: number): number {
  let [low, high] = [0, sorted.length - 1]
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (sorted[middle] <= value) low = middle
    else high = middle - 1
  }
  return low
}

/** Goes through a file with a decoder of the browser, or null when it has none for it. */
async function createDecoder(file: Blob, { places, turn, codec, description, width, height }: PictureTrack): Promise<Reader | null> {
  const config: VideoDecoderConfig = { codec, description, codedWidth: width, codedHeight: height }
  const { supported } = await VideoDecoder.isConfigSupported(config)
  if (!supported) return null

  const { read } = readAhead(sourceOf(file), ROOM)
  const seen = Float64Array.from(places, ({ time }) => time).sort()
  const keys = places.flatMap(({ key }, i) => (key ? [i] : []))
  /** Those that have come back, in the order in which they are seen. */
  let ready: VideoFrame[] = []
  let next = 0
  let over = false
  /** The last one that was asked for: those before it are gone. */
  let shown = -Infinity
  let failure: unknown = null
  let wake = () => {}

  const decoder = new VideoDecoder({
    output: (frame) => {
      ready.push(frame)
      wake()
    },
    error: (error) => {
      failure = error
      wake()
    },
  })
  decoder.addEventListener('dequeue', () => wake())
  decoder.configure(config)

  const goTo = (place: number) => {
    for (const frame of ready) frame.close()
    ;[ready, next, over] = [[], place, false]
    decoder.reset()
    decoder.configure(config)
  }

  return {
    async at(time) {
      const wanted = seen[lastUpTo(seen, (time + LATE) * 1_000)]
      // The last picture that stands on its own and comes before it, in the order in which they are decoded.
      const key = keys.findLast((i) => places[i].time <= wanted) ?? 0
      if (key > next || wanted < shown) goTo(key)
      shown = wanted
      for (;;) {
        while (ready.length > 1 && ready[1].timestamp <= wanted) ready.shift()!.close()
        if (ready[0] && (ready[0].timestamp >= wanted || over)) return { picture: ready[0], turn }
        if (failure) throw failure
        if (next < places.length && decoder.decodeQueueSize < AHEAD) {
          const { offset, size, time: timestamp, key: whole } = places[next++]
          decoder.decode(new EncodedVideoChunk({ type: whole ? 'key' : 'delta', timestamp, data: await read(offset, offset + size) }))
        } else if (next >= places.length) {
          if (over) throw new Error('there is nothing to see in the file')
          await decoder.flush()
          over = true
        } else await new Promise<void>((resolve) => (wake = resolve))
      }
    },
    close() {
      for (const frame of ready) frame.close()
      ready = []
      if (decoder.state !== 'closed') decoder.close()
    },
  }
}

/** Takes a player to each frame. It is slower, but it can cope with any file that is seen in the studio. */
async function createPlayer(id: string): Promise<Reader> {
  const url = await fileUrl(id)
  if (!url) throw new Error('the file is gone')
  const video = await openVideo(url)
  return {
    async at(time) {
      await stopAt(video, Math.min(video.duration, (time + LATE) / 1_000))
      return { picture: video, turn: 0 }
    },
    close: () => closeVideo(video),
  }
}

/** Opens a video of the library to be read from its beginning on. */
export async function openFrames(id: string): Promise<Reader> {
  let reader = await decoderFor(id).catch(() => null)
  if (!reader) return createPlayer(id)
  return {
    async at(time) {
      try {
        return await reader!.at(time)
      } catch {
        // What a file says of itself is not always so.
        reader!.close()
        reader = await createPlayer(id)
        return reader.at(time)
      }
    },
    close: () => reader?.close(),
  }
}

async function decoderFor(id: string): Promise<Reader | null> {
  const file = await fileOf(id)
  if (!file || typeof VideoDecoder === 'undefined') return null
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const read = isMp4(head) ? readMp4 : isWebm(head) ? readWebm : null
  const pictures = read && (await read(sourceOf(file))).pictures
  // It would give the colours alone of those that are seen through.
  return pictures && !pictures.through ? createDecoder(file, pictures) : null
}
