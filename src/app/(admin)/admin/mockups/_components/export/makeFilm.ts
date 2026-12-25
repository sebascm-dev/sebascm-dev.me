// Makes the file of a film. It goes through it picture by picture, and each of
// them is compressed while the next one is drawn.

import { filmLength, filmSize, scenesOf, type FilmFormat, type Fineness, type Slide, type StudioDoc } from '@/lib/mockup'
import { avcCodecs, createMp4, createWebm, vp9Codecs } from '@/lib/video'
import { encodeSound } from './encoder'
import { openGif } from './gif'
import { mixDown } from './mixdown'
import { openStage } from './stage'
import { createReader, openLayeredEncoder } from './veil'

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
      const read = createReader(size)
      for (let i = 0; i < count; i++) {
        await gif.add(read(await stage.draw(timeOf(i))), cuts.has(i))
        progress((i + 1) / count)
      }
      return { file: await gif.finish(), ...size, muted }
    }

    const file = format === 'mp4' ? createMp4({ total, fps: rate, sound }) : createWebm({ total, fps: rate, sound })
    const encoder = await openLayeredEncoder((format === 'mp4' ? avcCodecs : vp9Codecs)(size.width, size.height, rate), { ...size, fps: rate }, through, file.add)
    open.push(encoder)
    for (let i = 0; i < count; i++) {
      await encoder.add(await stage.draw(timeOf(i)), { timestamp: micro(i), duration: micro(i + 1) - micro(i) }, i % (KEY_EVERY * rate) === 0 || cuts.has(i))
      progress((i + 1) / count)
    }
    return { file: file.finish(await encoder.finish(), through), ...size, muted }
  } finally {
    for (const { close } of open) close()
  }
}
