// How a piece of music is written down: patterns of hits, chords and tunes that
// fall on the steps of its bars. Nothing sounds while it is being written: it is
// all left in a queue, for whoever plays it to go bar by bar. A score may be of
// some of the bars only, and then its times are counted from the first of them.

import { chance, type Chord, type Note } from './synth'

/** Steps in a bar: they are sixteenths. */
const STEPS = 16

type Bars = readonly [from: number, to: number]
type Hit = { at: number; loud: number; bar: number; step: number; /** How many there have been before it. */ index: number }

const LOUDNESS: Record<string, number> = { X: 1, x: 0.72, o: 0.42 }

export const cycle = <T,>(all: readonly T[], i: number): T => all[((i % all.length) + all.length) % all.length]

export class Score {
  readonly queue: { at: number; play: () => void }[] = []
  readonly beat: number
  private readonly bars: Bars
  /** How much of a step the even ones are late. */
  private readonly swing: number
  private readonly next = chance(3)

  constructor({ bpm, bars, swing = 0 }: { bpm: number; bars: Bars; swing?: number }) {
    this.beat = 60 / bpm
    this.bars = bars
    this.swing = swing
  }

  /** Plays something at a time of a bar. */
  private at(at: number, bar: number, play: (at: number) => void) {
    if (bar >= this.bars[0] && bar < this.bars[1]) this.queue.push({ at: Math.max(0, at), play: () => play(Math.max(0, at)) })
  }

  private time(bar: number, step: number): number {
    return ((bar - this.bars[0]) * 4 + (step + (step % 2 === 1 ? this.swing : 0)) / 4) * this.beat
  }

  /** Plays something once, on a step of a bar. */
  once(bar: number, step: number, play: (at: number) => void) {
    this.at(this.time(bar, step), bar, play)
  }

  /** What so many steps last. */
  steps(count: number): number {
    return (count / 4) * this.beat
  }

  /**
   * The hits of a pattern, over and over: `X` is loud, `x`, plain, and `o`, soft.
   * `loose` is how far from the beat a hand would go, in seconds. Gives back when they
   * are, those of the bars that are not of this score included.
   */
  hits(pattern: string, [from, to]: Bars, play: (hit: Hit) => void, loose = 0): number[] {
    const times: number[] = []
    for (let i = 0; i < (to - from) * STEPS; i++) {
      const loud = LOUDNESS[pattern[i % pattern.length]]
      if (!loud) continue
      const [bar, step] = [from + Math.floor(i / STEPS), i % STEPS]
      const at = this.time(bar, step) + (this.next() - 0.5) * 2 * loose
      const hit = { loud: loose > 0 ? loud * (0.88 + this.next() * 0.24) : loud, bar, step, index: times.length }
      times.push(at)
      this.at(at, bar, (at) => play({ at, ...hit }))
    }
    return times
  }

  /** The same, for what has no pitch. */
  strike(drum: (out: AudioNode, at: number, loud: number) => void, out: AudioNode, pattern: string, bars: Bars, loose = 0): number[] {
    return this.hits(pattern, bars, ({ at, loud }) => drum(out, at, loud), loose)
  }

  /** Chords that are held, one after the other, `each` so many bars. */
  chords(all: readonly (readonly number[])[], [from, to]: Bars, play: (chord: Chord, bar: number) => void, each = 1) {
    for (let bar = from; bar < to; bar += each) this.once(bar, 0, (at) => play({ at, length: this.steps(STEPS * each), pitches: cycle(all, bar / each) }, bar))
  }

  /** The same, for one note at a time. */
  roots(all: readonly number[], bars: Bars, play: (note: Note, bar: number) => void, each = 1) {
    this.chords(all.map((pitch) => [pitch]), bars, ({ pitches: [pitch], ...rest }, bar) => play({ ...rest, pitch }, bar), each)
  }

  /** A tune, bar by bar: each note with the step where it starts, its pitch and the steps it lasts. */
  tune(bars: readonly (readonly (readonly [step: number, pitch: number, steps: number])[])[], from: number, play: (note: Note) => void) {
    bars.forEach((notes, i) => {
      for (const [step, pitch, steps] of notes) this.once(from + i, step, (at) => play({ at, length: this.steps(steps), pitch }))
    })
  }
}
