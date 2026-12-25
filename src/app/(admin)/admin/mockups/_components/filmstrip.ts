'use client'

// Small pictures of a video at even times, for the timeline. They come one by
// one, those that tell most about it first, and are kept for the whole visit.

import { useCallback, useSyncExternalStore } from 'react'
import type { Footage } from '@/lib/mockup'
import { closeVideo, openVideo, stopAt } from './media'
import { fileUrl } from './files'

/** Height of a picture, twice that of its track. */
const HEIGHT = 88
/** Ms between two of them, as long as they are not too many. */
const APART = 400
const MOST = 48

type Strip = { frames: (string | null)[]; listeners: Set<() => void> }

const strips = new Map<string, Strip>()
/** Only one video is read at a time. */
let queue: Promise<unknown> = Promise.resolve()

/** Every index up to `count`, each as far as it can be from those before. */
function spreadOut(count: number): number[] {
  const order: number[] = []
  const done = new Set<number>()
  for (let step = 2 ** Math.ceil(Math.log2(count)); step >= 1; step /= 2) {
    for (let i = 0; i < count; i += step) {
      if (done.has(i)) continue
      done.add(i)
      order.push(i)
    }
  }
  return order
}

async function read(file: string, strip: Strip) {
  const url = await fileUrl(file)
  if (!url) return
  const video = await openVideo(url)
  const canvas = document.createElement('canvas')
  canvas.height = HEIGHT
  canvas.width = Math.max(1, Math.round((HEIGHT * video.videoWidth) / video.videoHeight))
  const context = canvas.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  // Nothing of one is left in those after it, should they be seen through.
  context.globalCompositeOperation = 'copy'
  for (const i of spreadOut(strip.frames.length)) {
    await stopAt(video, ((i + 0.5) / strip.frames.length) * video.duration)
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    strip.frames = strip.frames.with(i, canvas.toDataURL('image/webp', 0.7))
    for (const listener of strip.listeners) listener()
  }
  closeVideo(video)
}

function stripOf({ file, duration }: Footage): Strip {
  let strip = strips.get(file)
  if (!strip) {
    const own: Strip = { frames: Array.from({ length: Math.min(MOST, Math.max(4, Math.ceil(duration / APART))) }, () => null), listeners: new Set() }
    strips.set(file, (strip = own))
    queue = queue.then(() => read(file, own)).catch(() => {})
  }
  return strip
}

/** The pictures of a video that there already are, from its first moment to its last. */
export function useFilmstrip(footage: Footage): (string | null)[] {
  const strip = stripOf(footage)
  const subscribe = useCallback(
    (listener: () => void) => {
      strip.listeners.add(listener)
      return () => {
        strip.listeners.delete(listener)
      }
    },
    [strip],
  )
  const frames = () => strip.frames
  return useSyncExternalStore(subscribe, frames, frames)
}
