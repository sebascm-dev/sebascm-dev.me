'use client'

// Plays the videos of the devices along with the film. Each of them has a
// player of its own, out of sight, whose frames are drawn on the screens.

import { createContext } from 'react'
import { frameAt, isPlaying, type Footage, type Slide, type StudioDoc } from '@/lib/mockup'
import { closeVideo, openVideo } from './media'
import { shownMoment, type Clock } from './player'
import { fileUrl } from './files'

/** Whoever draws the videos of the slide in sight. Without one, a video is its first frame. */
export type Projector = {
  /** Takes charge of the screen of a device, until what it returns is called. */
  lend: (slot: number, screen: HTMLCanvasElement) => () => void
}

export const ProjectorContext = createContext<Projector | null>(null)

/** Degrees something has to be turned, clockwise, to be seen upright. */
export type Turn = 0 | 90 | 180 | 270

/** Draws a frame all over a screen, which hides the picture that stood for it. */
export function project(frame: CanvasImageSource, screen: HTMLCanvasElement, turn: Turn = 0) {
  const context = screen.getContext('2d')
  if (!context) return
  const { width, height } = screen
  const [long, short] = turn % 180 === 0 ? [width, height] : [height, width]
  context.imageSmoothingQuality = 'high'
  // Nothing of the frame before is left where this one can be seen through.
  context.globalCompositeOperation = 'copy'
  context.setTransform(new DOMMatrix().translate(width / 2, height / 2).rotate(turn))
  context.drawImage(frame, -long / 2, -short / 2, long, short)
  context.resetTransform()
  screen.dataset.on = ''
}

/** A player; it has nothing to play until its file arrives. */
type Reel = {
  video: HTMLVideoElement | null
  /** Second in which it is to stand still. */
  wanted: number
  /** The browser does not let it be heard until the page is used. */
  hushed: boolean
  /** Seconds it took to get to another place the last time, and when it can be sent to one again. */
  slow: number
  rested: number
}

/** Seconds a player may be away from the film before it is sent to where it is; closer, it catches up on its way. */
const FAR = 0.3
/** Part of its speed it wins, or loses, for each second it is away; the most of it, and how finely. */
const PULL = 1.5
const HARDEST = 0.2
const STEP = 0.05
/** Ms it is left alone once it is where it was sent. */
const REST = 1_000
/** Two times closer than this are the same one. */
const SAME = 0.0005
/** Players kept without being used, for when the film goes back to them. */
const SPARE = 4

export type LiveProjector = ReturnType<typeof createLiveProjector>

export function createLiveProjector(clock: Clock) {
  let doc: StudioDoc | null = null
  let open = false
  /** The device of each screen. */
  const screens = new Map<HTMLCanvasElement, number>()
  /** Players by slide, device and file; the ones used last, at the end. */
  const reels = new Map<string, Reel>()
  /** Those of the slide in sight, by device. */
  let inSight = new Map<number, Reel>()

  const paint = () => {
    for (const [screen, slot] of screens) {
      const video = inSight.get(slot)?.video
      if (video && video.readyState >= video.HAVE_CURRENT_DATA) project(video, screen)
    }
  }

  const goTo = (reel: Reel, time: number) => {
    reel.wanted = time
    const { video } = reel
    // One place at a time: the last one that was asked for comes after the one it is going to.
    if (video && !video.seeking && Math.abs(video.currentTime - time) > SAME) video.currentTime = time
  }

  /** Sends a player that is on to where the film will be by the time it gets there. */
  const catchUp = (reel: Reel, video: HTMLVideoElement, time: number, speed: number) => {
    const from = performance.now()
    reel.rested = Infinity
    video.currentTime = Math.min(video.duration, time + reel.slow * speed)
    video.addEventListener(
      'seeked',
      () => {
        reel.slow = Math.min(1, (performance.now() - from) / 1_000)
        reel.rested = performance.now() + REST
      },
      { once: true },
    )
  }

  const discard = (reel: Reel) => {
    if (reel.video) closeVideo(reel.video)
    reel.video = null
  }

  const reelFor = (key: string, file: string): Reel => {
    const known = reels.get(key)
    if (known) {
      reels.delete(key)
      reels.set(key, known)
      return known
    }
    const reel: Reel = { video: null, wanted: 0, hushed: false, slow: 0, rested: 0 }
    reels.set(key, reel)
    void fileUrl(file)
      .then((url) => (url ? openVideo(url) : null))
      .then((video) => {
        if (!video) return
        reel.video = video
        if (reels.get(key) !== reel) return discard(reel)
        video.addEventListener('seeked', () => {
          paint()
          if (video.paused) goTo(reel, reel.wanted)
        })
        sync()
      })
      .catch(() => {
        // Its first frame stands for it.
      })
    return reel
  }

  /** Has a video where the film wants it, and going at its pace. */
  const follow = (reel: Reel, footage: Footage, at: number, rate: number, quiet: boolean) => {
    const { video } = reel
    const time = frameAt(footage, at) / 1_000
    if (!video) return
    video.muted = !footage.sound || reel.hushed || quiet
    if (rate === 0 || !isPlaying(footage, at)) {
      if (!video.paused) video.pause()
      return goTo(reel, time)
    }
    const late = time - video.currentTime
    const far = Math.abs(late) > FAR
    const pace = footage.speed * rate
    if (far && !video.seeking && performance.now() > reel.rested) catchUp(reel, video, time, pace)
    const pull = Math.min(HARDEST, Math.max(-HARDEST, late * PULL))
    const speed = pace * (1 + Math.round(pull / STEP) * STEP)
    if (video.playbackRate !== speed) video.playbackRate = speed
    // One that is over a little before the film has got there would start again.
    if (!video.paused || (video.ended && !far)) return
    video.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotAllowedError') reel.hushed = true
    })
  }

  const cue = (slide: Slide, at: number, rate: number, quiet = true) => {
    const found = new Map<number, Reel>()
    if (!slide.state.hasMockup) return found
    slide.media.slice(0, slide.state.count).forEach(({ video: footage }, slot) => {
      if (!footage) return
      const reel = reelFor([slide.id, slot, footage.file].join('/'), footage.file)
      found.set(slot, reel)
      follow(reel, footage, at, rate, quiet)
    })
    return found
  }

  function sync() {
    if (!open || !doc) return
    const { slides, animated } = doc
    const state = clock.get()
    const { slideId, at } = shownMoment(state)
    const index = slides.findIndex(({ id }) => id === slideId)
    inSight = animated && index >= 0 ? cue(slides[index], at, state.playing ? state.rate : 0, state.quiet) : new Map()
    // Those of the next slide wait for it on their first frame.
    const next = slides[(index + 1) % slides.length]
    const ready = animated && state.playing && next.id !== slideId ? cue(next, 0, 0) : new Map<number, Reel>()

    const used = new Set([...inSight.values(), ...ready.values()])
    let spare = reels.size - used.size - SPARE
    for (const [key, reel] of reels) {
      if (used.has(reel)) continue
      if (reel.video && !reel.video.paused) reel.video.pause()
      if (spare-- <= 0) continue
      reels.delete(key)
      discard(reel)
    }
    paint()
  }

  return {
    lend(slot: number, screen: HTMLCanvasElement) {
      screens.set(screen, slot)
      paint()
      return () => {
        screens.delete(screen)
      }
    },
    load(next: StudioDoc) {
      doc = next
      sync()
    },
    /** Goes after the film, until what it returns is called. */
    start() {
      open = true
      // The film stops with the window out of sight, and so must what is heard.
      const hush = () => {
        if (document.hidden) for (const { video } of reels.values()) video?.pause()
        else sync()
      }
      const unsubscribe = clock.subscribe(sync)
      document.addEventListener('visibilitychange', hush)
      sync()
      return () => {
        open = false
        unsubscribe()
        document.removeEventListener('visibilitychange', hush)
        for (const reel of reels.values()) discard(reel)
        reels.clear()
        inSight = new Map()
      }
    },
  }
}
