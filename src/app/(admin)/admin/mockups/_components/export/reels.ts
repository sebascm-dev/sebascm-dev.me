// The videos of a slide, at any moment of it.

import { frameAt, type Slide } from '@/lib/mockup'
import { project, type Projector } from '../projector'
import { openFrames, type Reader } from './frames'

/** Shows on the screens of a slide the frames that its videos have at each moment. */
export function createReels() {
  const screens = new Map<number, HTMLCanvasElement>()
  const readers = new Map<string, Promise<Reader>>()
  const projector: Projector = {
    lend(slot, screen) {
      screens.set(slot, screen)
      return () => {
        if (screens.get(slot) === screen) screens.delete(slot)
      }
    },
  }
  const close = (keep = '') => {
    for (const [key, reader] of readers) {
      if (keep && key.startsWith(keep)) continue
      readers.delete(key)
      reader.then((open) => open.close()).catch(() => {})
    }
  }
  return {
    projector,
    async show({ id, media }: Slide, at: number) {
      close(`${id}/`)
      const shown = [...screens].map(async ([slot, screen]) => {
        const footage = media[slot].video
        if (!footage) return
        const key = `${id}/${slot}`
        let reader = readers.get(key)
        if (!reader) readers.set(key, (reader = openFrames(footage.file)))
        try {
          const { picture, turn } = await (await reader).at(frameAt(footage, at))
          project(picture, screen, turn)
        } catch {
          // Without its file, the picture that stands for it stays.
        }
      })
      await Promise.all(shown)
    },
    close: () => close(),
  }
}
