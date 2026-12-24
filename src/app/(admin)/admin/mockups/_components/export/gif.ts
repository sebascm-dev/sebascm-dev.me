// Puts a GIF together with the help of some workers: one of them tells each
// picture from the one before, and the others compress what is left of it.

import { GIF_END, gifFrame, gifHead, type Told } from '@/lib/video'

type Picture = { pixels: Uint8ClampedArray<ArrayBuffer>; /** Hundredths of a second it is seen. */ delay: number }
export type GifTasks = { start: { width: number; height: number; through: boolean }; tell: Picture[]; finish: null; compress: Uint8Array }
export type GifAnswers = { start: null; tell: Told[]; finish: Told[]; compress: Uint8Array }

function openWorker() {
  const worker = new Worker(new URL('./gif.worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve: (answer: never) => void; reject: (error: unknown) => void }>()
  let last = 0
  worker.addEventListener('message', ({ data: { id, answer } }) => {
    waiting.get(id)?.resolve(answer as never)
    waiting.delete(id)
  })
  worker.addEventListener('error', (event) => {
    for (const { reject } of waiting.values()) reject(new Error(event.message || 'the worker failed'))
    waiting.clear()
  })
  return {
    ask: <K extends keyof GifTasks>(kind: K, task: GifTasks[K], given: Transferable[] = []) =>
      new Promise<GifAnswers[K]>((resolve, reject) => {
        const id = ++last
        waiting.set(id, { resolve, reject })
        worker.postMessage({ id, kind, task }, given)
      }),
    close: () => worker.terminate(),
  }
}

/** Seconds of the film that share their colours, and the most memory their pictures may take. */
const STRETCH = 1
const ROOM = 160 << 20

/** @param rate Pictures of a second. @param through Whether they may be seen through. */
export function openGif({ width, height, rate, through }: { width: number; height: number; rate: number; through: boolean }) {
  const teller = openWorker()
  const packers = Array.from({ length: Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2)) }, openWorker)
  const most = Math.max(2, Math.min(Math.round(STRETCH * rate), Math.floor(ROOM / (width * height * 4))))
  let stretch: Picture[] = []
  let count = 0
  /** Each picture in its place, as the file has it. */
  const frames: Promise<Uint8Array<ArrayBuffer>>[] = []
  /** The stretch that is being told while the pictures of the next one come. */
  let telling: Promise<void> = teller.ask('start', { width, height, through }).then(() => {})

  /** Hundredths at which a picture comes: what each one is off never adds up. */
  const when = (index: number) => Math.round((index * 100) / rate)

  const pack = (told: Told[]) => {
    for (const { pixels, ...rest } of told) {
      const frame = packers[frames.length % packers.length].ask('compress', pixels, [pixels.buffer as ArrayBuffer]).then((data) => gifFrame(rest, data))
      // It is looked at once they are all there.
      frame.catch(() => {})
      frames.push(frame)
    }
  }
  const flush = async () => {
    await telling
    const pictures = stretch
    stretch = []
    if (pictures.length === 0) return
    telling = teller.ask('tell', pictures, pictures.map(({ pixels }) => pixels.buffer)).then(pack)
    telling.catch(() => {})
  }

  return {
    /** @param cut Whether it has nothing to do with the one before. */
    async add(pixels: Uint8ClampedArray<ArrayBuffer>, cut: boolean) {
      if (cut || stretch.length === most) await flush()
      stretch.push({ pixels, delay: when(count + 1) - when(count) })
      count++
    },
    async finish(): Promise<Blob> {
      await flush()
      await telling
      pack(await teller.ask('finish', null))
      return new Blob([gifHead(width, height), ...(await Promise.all(frames)), GIF_END], { type: 'image/gif' })
    },
    close() {
      for (const { close } of [teller, ...packers]) close()
    },
  }
}
