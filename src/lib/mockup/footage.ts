// A video on the screen of a device: which part of it is played, when and how
// fast. Before it starts it stands on its first frame, and once it is over, on
// the last one. Times are in ms, some of the slide and some of the file.

import { TIMES, toCentiseconds, type Span } from './animation'

export type Footage = {
  /** The file, by its id in the library. */
  file: string
  /** Of the whole file. */
  duration: number
  width: number
  height: number
  /** Whether it is heard, or null when there is nothing in it to hear. */
  sound: boolean | null
  /** Time of the slide in which it starts. */
  start: number
  /** Stretch of the file that is played. */
  from: number
  to: number
  /** Times as fast as it was recorded. */
  speed: number
}

/** What a file tells about itself. */
export type Recording = Pick<Footage, 'duration' | 'width' | 'height' | 'sound'>

export const SPEEDS = [0.5, 1, 1.5, 2]
export const speedName = (speed: number): string => `${String(speed).replace('.', ',')}×`

/** A file as it is when it comes: all of it, from the start of the slide. */
export const createFootage = (file: string, { duration, width, height, sound }: Recording): Footage => ({ file, duration, width, height, sound, start: 0, from: 0, to: duration, speed: 1 })

/** When it is playing, in time of the slide. */
export const playedSpan = ({ start, from, to, speed }: Footage): Span => ({ start, end: start + (to - from) / speed })

export function isPlaying(footage: Footage, at: number): boolean {
  const { start, end } = playedSpan(footage)
  return at >= start && at < end
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** The moment of the file that is seen at a time of the slide. */
export const frameAt = ({ start, from, to, speed }: Footage, at: number): number => clamp(from + (at - start) * speed, from, Math.max(from, to - 1))

/** Moves it along a slide that lasts `total`, no further than its end while it fits. */
export function moveFootage(footage: Footage, to: number, total: number): Footage {
  const { start, end } = playedSpan(footage)
  const length = end - start
  const next = clamp(toCentiseconds(to), 0, Math.max(0, total - (length > total ? TIMES.clip.min : length)))
  return next === start ? footage : { ...footage, start: next }
}

/** Takes one of its ends to another time of the slide: what is left of it stays where it was. */
export function trimFootage(footage: Footage, edge: 'start' | 'end', to: number): Footage {
  const { start, from, speed, duration } = footage
  const { end } = playedSpan(footage)
  if (edge === 'end') {
    const last = start + (duration - from) / speed
    const until = clamp(toCentiseconds(to), Math.min(start + TIMES.clip.min, last), last)
    return until === end ? footage : { ...footage, to: Math.min(duration, from + (until - start) * speed) }
  }
  const since = clamp(toCentiseconds(to), Math.max(0, start - from / speed), Math.max(start, end - TIMES.clip.min))
  return since === start ? footage : { ...footage, start: since, from: from + (since - start) * speed }
}
