// What takes the longest of a GIF, done where it does not stop the page.

import { compress, createTeller, type Told } from '@/lib/video'
import type { GifAnswers, GifTasks } from './gif'

let teller: ReturnType<typeof createTeller> | null = null
const buffersOf = (told: Told[]) => told.map(({ pixels }) => pixels.buffer)

/** What each task gives, and what of it is handed over rather than copied. */
const tasks: { [K in keyof GifTasks]: (task: GifTasks[K]) => [answer: GifAnswers[K], given: ArrayBufferLike[]] } = {
  start: ({ width, height, through }) => {
    teller = createTeller(width, height, through)
    return [null, []]
  },
  tell: (pictures) => {
    const told = teller!.tell(pictures)
    return [told, buffersOf(told)]
  },
  finish: () => {
    const told = teller!.finish()
    return [told, buffersOf(told)]
  },
  compress: (pixels) => {
    const data = compress(pixels)
    return [data, [data.buffer]]
  },
}

self.addEventListener('message', ({ data: { id, kind, task } }: MessageEvent<{ id: number; kind: keyof GifTasks; task: never }>) => {
  const [answer, given] = tasks[kind](task)
  self.postMessage({ id, answer }, { transfer: given as ArrayBuffer[] })
})
