// The music of the studio: ten pieces, each with the parts that play it. They
// get going from the first bar, for most films are over in ten seconds.

import type { MusicId } from '@/lib/mockup'
import { cycle, type Score } from './score'
import { bass, boom, burst, chance, clap, drum, glass, hat, keys, kick, lead, marimba, pad, pluck, rim, shaker, snap, snare, string, type Stage } from './synth'

type Piece = { swing?: number; room?: number; /** Beats between the answers of its echo. */ echo?: number; write: (stage: Stage, score: Score) => void }

const open = (out: AudioNode, at: number, loud: number) => hat(out, at, loud, true)
/** A drum of its own pitch, in Hz. */
const tuned = (low: number) => (out: AudioNode, at: number, loud: number) => drum(out, at, loud, low)
const slap = (body: number, seconds: number) => (out: AudioNode, at: number, loud: number) => snare(out, at, loud, { body, seconds })

export const PIECES: Record<MusicId, Piece> = {
  // C · G/B · Am · F: strings that go up and down, and a bell that sings over them.
  horizon: {
    room: 2.4,
    write(stage, score) {
      const chords = [[60, 67, 72, 76], [59, 67, 71, 74], [57, 64, 69, 76], [53, 65, 69, 72]]
      const roots = [36, 35, 33, 29]
      const drums = stage.bus({ gain: 0.9 })
      const kicks = [...score.strike(kick, drums, 'X......x..X.....', [0, 12]), ...score.strike(kick, drums, 'x.......x.......', [12, 16])]
      score.strike(clap, stage.bus({ gain: 0.42, room: 0.2 }), '....X.......X...', [2, 16])
      score.strike(shaker, stage.bus({ gain: 0.62, pan: 0.15 }), 'x.o.X.o.x.o.X.oo', [0, 16], 0.003)
      score.strike(hat, stage.bus({ gain: 0.42, pan: -0.2 }), '..X...X...X...X.', [4, 12])

      const bed = stage.bus({ gain: 0.6, room: 0.3 })
      score.chords(chords, [0, 16], (chord) => pad(bed, chord, { bright: 1_500, attack: 0.25, release: 0.9 }))
      stage.duck(bed, kicks, 0.55, 0.12)
      const low = stage.bus({ gain: 0.62 })
      score.hits('X..x..X...x.x...', [0, 16], ({ at, loud, bar }) => bass(low, { at, length: score.steps(2.6), pitch: cycle(roots, bar), loud }, { bright: 380 }))
      const picked = [-0.35, 0.35].map((pan) => stage.bus({ gain: 0.72, pan, room: 0.16, echo: 0.14 }))
      score.hits('X.x.x.x.X.x.x.x.', [0, 16], ({ at, loud, bar, step, index }) =>
        string(cycle(picked, Math.floor(index / 2)), { at, length: score.steps(5), pitch: cycle(chords, bar)[[0, 2, 1, 3, 2, 1, 3, 2][step / 2]] + (bar >= 8 && step === 14 ? 12 : 0), loud }, { soft: 0.42 }),
      )

      const sung = stage.bus({ gain: 0.6, room: 0.35, echo: 0.22, pan: 0.08 })
      score.tune(
        [
          [[0, 76, 6], [6, 79, 4], [10, 76, 2], [12, 74, 4]],
          [[0, 74, 8], [8, 71, 4], [12, 74, 4]],
          [[0, 72, 6], [6, 76, 4], [10, 72, 2], [12, 69, 4]],
          [[0, 72, 8], [8, 69, 4], [12, 67, 4]],
          [[0, 76, 6], [6, 79, 4], [10, 81, 2], [12, 79, 4]],
          [[0, 79, 8], [8, 74, 4], [12, 71, 4]],
          [[0, 72, 4], [4, 76, 4], [8, 81, 4], [12, 79, 4]],
          [[0, 77, 4], [4, 76, 4], [8, 74, 4], [12, 72, 4]],
        ],
        4,
        (note) => glass(sung, note, 0.8),
      )
    },
  },

  // Em · C · G · D, two bars each: a sequence that never stops, with its echo.
  pulse: {
    room: 1.8,
    write(stage, score) {
      const roots = [40, 36, 43, 38]
      const steps = [[64, 71, 67, 76, 71, 74], [64, 67, 72, 76, 67, 74], [62, 67, 71, 74, 67, 79], [62, 69, 66, 74, 69, 78]]
      const beds = [[52, 59, 67, 71], [48, 55, 64, 71], [55, 62, 66, 71], [50, 57, 66, 69]]
      const drums = stage.bus({ gain: 0.95 })
      const kicks = [...score.strike(kick, drums, 'X...X...X...X...', [1, 15]), ...score.strike(kick, drums, 'x.......x.......', [15, 16])]
      score.strike(clap, stage.bus({ gain: 0.46, room: 0.16 }), '....X.......X...', [4, 16])
      score.strike(hat, stage.bus({ gain: 0.85, pan: 0.18 }), '..X.o.X.o.X.o.Xo', [2, 16])
      score.strike(rim, stage.bus({ gain: 0.5, pan: -0.4, echo: 0.3 }), '.......x.....x..', [4, 16])

      const sides = [-0.28, 0.28].map((pan) => stage.bus({ gain: 0.85, pan, room: 0.12, echo: 0.32 }))
      // It opens little by little, and starts again.
      score.hits('X..x..X.x..x..x.', [0, 16], ({ at, loud, bar, index }) =>
        pluck(cycle(sides, index), { at, length: score.steps(2), pitch: cycle(steps, Math.floor(bar / 2))[index % 6], loud }, { bright: 2_200 + 3_600 * ((bar % 8) / 7), dark: 500, decay: 0.2, wave: 'square', Q: 4 }),
      )
      const low = stage.bus({ gain: 0.7 })
      score.hits('..x.x.x...x.x.x.', [1, 16], ({ at, loud, bar }) => bass(low, { at, length: score.steps(1.5), pitch: cycle(roots, Math.floor(bar / 2)), loud }, { bright: 520, edge: 0.45 }))
      const bed = stage.bus({ gain: 0.55, room: 0.3 })
      score.chords(beds, [0, 16], (chord) => pad(bed, chord, { bright: 1_150, attack: 0.4, release: 0.8 }), 2)
      stage.duck(low, kicks, 0.25, 0.08)
      stage.duck(bed, kicks, 0.3, 0.1)

      const far = stage.bus({ gain: 0.5, room: 0.5, echo: 0.4, pan: -0.15 })
      score.tune([[[0, 83, 4], [6, 86, 4]], [[4, 79, 4]], [[0, 88, 4], [6, 86, 4]], [[4, 83, 4]], [[0, 83, 4], [6, 81, 4]], [[4, 83, 4]], [[0, 81, 4], [6, 86, 4]], [[4, 78, 4], [10, 81, 4]]], 8, (note) => glass(far, note, 0.9))
    },
  },

  // Fm9 · Fm9 · Dbmaj9 · Eb6: chords that answer the kick.
  drive: {
    room: 1.4,
    write(stage, score) {
      const chords = [[56, 60, 63, 67], [56, 60, 63, 67], [56, 60, 63, 65], [55, 58, 60, 63]]
      const roots = [41, 41, 37, 39]
      const drums = stage.bus()
      const kicks = [...score.strike(kick, drums, 'X...X...X...X...', [0, 15]), ...score.strike(kick, drums, 'X...X...X.......', [15, 16])]
      score.strike(clap, stage.bus({ gain: 0.44, room: 0.14 }), '....X.......X...', [2, 16])
      score.strike(open, stage.bus({ gain: 0.6 }), '..X...X...X...X.', [1, 16])
      score.strike(shaker, stage.bus({ gain: 0.4, pan: -0.25 }), 'ooxoooxoooxoooxo', [4, 16], 0.002)
      const fill = stage.bus({ gain: 0.42, room: 0.15 })
      for (const bar of [7, 15]) score.strike(snare, fill, '............oxxX', [bar, bar + 1])

      const stabs = stage.bus({ gain: 0.85, room: 0.22, echo: 0.16 })
      score.hits('..X..x....X..x..', [0, 16], ({ at, loud, bar }) =>
        cycle(chords, bar).forEach((pitch, i) => pluck(stabs, { at: at + i * 0.002, length: score.steps(1.8), pitch: pitch + 12, loud }, { bright: 2_600 + 2_800 * ((bar % 8) / 7), dark: 600, decay: 0.26, Q: 1.5 })),
      )
      const low = stage.bus({ gain: 0.78 })
      score.hits('..X...x..xX...x.', [0, 16], ({ at, loud, bar, step }) => bass(low, { at, length: score.steps(1.6), pitch: cycle(roots, bar) + (step === 9 ? 12 : 0), loud }, { bright: 560, edge: 0.5 }))
      const bed = stage.bus({ gain: 0.56, room: 0.25 })
      score.chords(chords, [4, 16], (chord) => pad(bed, chord, { bright: 1_700, attack: 0.1, release: 0.5 }))
      stage.duck(low, kicks, 0.2, 0.07)
      stage.duck(bed, kicks, 0.15, 0.09)
      stage.duck(stabs, kicks, 0.6, 0.06)

      const voice = stage.bus({ gain: 0.6, room: 0.25, echo: 0.3 })
      score.tune(
        [
          [[0, 72, 3], [3, 75, 3], [6, 77, 6]],
          [[2, 75, 3], [6, 72, 4], [12, 70, 4]],
          [[0, 72, 3], [3, 75, 3], [6, 80, 6]],
          [[2, 79, 3], [6, 75, 6]],
          [[0, 72, 3], [3, 75, 3], [6, 77, 6]],
          [[2, 75, 3], [6, 72, 4], [12, 70, 4]],
          [[0, 68, 4], [6, 72, 4], [12, 75, 4]],
          [[0, 75, 4], [6, 70, 6]],
        ],
        8,
        (note) => pluck(voice, { ...note, loud: 0.9 }, { bright: 3_200, dark: 900, decay: 0.4, wave: 'square', Q: 1 }),
      )
    },
  },

  // Em7 · Cmaj7 · G · D: a marimba in the sun.
  summer: {
    room: 1.9,
    write(stage, score) {
      const chords = [[59, 64, 67, 74], [59, 64, 67, 72], [59, 62, 67, 71], [57, 62, 66, 69]]
      const roots = [40, 36, 43, 38]
      const drums = stage.bus({ gain: 0.95 })
      const kicks = [...score.strike(kick, drums, 'X.....X...X.....', [0, 4]), ...score.strike(kick, drums, 'X...X...X...X...', [4, 14]), ...score.strike(kick, drums, 'X.....X...X.....', [14, 16])]
      score.strike(snap, stage.bus({ gain: 0.7, room: 0.22 }), '....X.......X...', [0, 16])
      score.strike(clap, stage.bus({ gain: 0.28, room: 0.15 }), '....X.......X...', [4, 14])
      score.strike(shaker, stage.bus({ gain: 0.95, pan: 0.2 }), 'x.oox.oox.oox.oo', [0, 16], 0.003)
      score.strike(tuned(190), stage.bus({ gain: 0.4, pan: -0.3, room: 0.15 }), '...x......x.....', [4, 16])

      const riff = [-0.12, 0.22].map((pan) => stage.bus({ gain: 1.1, pan, room: 0.18, echo: 0.2 }))
      const tune = [[[0, 76], [3, 74], [6, 71], [8, 74], [10, 76], [13, 79]], [[0, 76], [3, 74], [6, 72], [10, 71], [12, 72]], [[0, 74], [3, 71], [6, 67], [8, 71], [10, 74], [13, 79]], [[0, 78], [3, 76], [6, 74], [10, 69], [12, 71]]]
      for (let bar = 0; bar < 16; bar++) {
        cycle(tune, bar).forEach(([step, pitch], i) =>
          score.once(bar, step, (at) => {
            marimba(cycle(riff, i), { at, pitch, loud: step % 4 === 0 ? 1 : 0.8 })
            if (bar % 8 >= 4) marimba(cycle(riff, i + 1), { at, pitch: pitch - 12, loud: 0.6 })
          }),
        )
      }
      const beds = stage.bus({ gain: 0.6, room: 0.25 })
      score.hits('X.....X...X...x.', [0, 16], ({ at, bar, step }) => pad(beds, { at, length: score.steps(step === 0 ? 5 : step === 14 ? 1.6 : 3), pitches: cycle(chords, bar) }, { bright: 2_100, attack: 0.02, release: 0.2 }))
      const low = stage.bus({ gain: 0.7 })
      score.hits('X.....X...X..x..', [0, 16], ({ at, loud, bar, step }) => bass(low, { at, length: score.steps(step === 0 ? 4.5 : 2.4), pitch: cycle(roots, bar), loud }, { bright: 340, wave: 'triangle', edge: 0.6 }))
      stage.duck(beds, kicks, 0.35, 0.1)

      const flute = stage.bus({ gain: 0.72, room: 0.3, echo: 0.24 })
      score.tune([[[0, 83, 6], [8, 79, 4], [12, 81, 4]], [[0, 79, 6], [8, 76, 6]], [[0, 74, 4], [4, 79, 4], [8, 83, 6]], [[0, 81, 10]], [[0, 83, 6], [8, 86, 4], [12, 83, 4]], [[0, 79, 6], [8, 76, 6]]], 8, (note) => lead(flute, note, { bright: 1_900, wave: 'triangle' }))
    },
  },

  // Am · F · C · G: a night drive.
  neon: {
    room: 2.6,
    write(stage, score) {
      const chords = [[57, 60, 64, 69], [57, 60, 65, 69], [55, 60, 64, 67], [55, 59, 62, 67]]
      const roots = [33, 29, 36, 31]
      const kicks = score.strike(kick, stage.bus(), 'X.......X.x.....', [0, 16])
      score.strike(slap(175, 0.26), stage.bus({ gain: 0.7, room: 0.42 }), '....X.......X...', [0, 16])
      score.strike(hat, stage.bus({ gain: 0.6, pan: 0.15 }), 'x.x.x.x.x.x.x.xo', [2, 16])
      const toms = [-0.4, 0, 0.4].map((pan) => stage.bus({ gain: 0.6, room: 0.3, pan }))
      for (const bar of [7, 15]) score.hits('..........xxoxXX', [bar, bar + 1], ({ at, loud, step }) => drum(toms[Math.floor((step - 10) / 2)], at, loud, 190 - (step - 10) * 17))

      const low = stage.bus({ gain: 0.66 })
      score.hits('x.x.x.x.x.x.x.x.', [0, 16], ({ at, loud, bar, step }) => bass(low, { at, length: score.steps(1.6), pitch: cycle(roots, bar) + (step % 8 === 6 ? 12 : 0), loud }, { bright: 640, edge: 0.6 }))
      const bed = stage.bus({ gain: 0.7, room: 0.35 })
      score.chords(chords, [0, 16], (chord) => pad(bed, chord, { bright: 1_600, attack: 0.08, release: 0.7 }))
      const sides = [-0.45, 0.45].map((pan) => stage.bus({ gain: 0.75, pan, room: 0.15, echo: 0.22 }))
      score.hits('xoxoxoxoxoxoxoxo', [2, 16], ({ at, loud, bar, step, index }) => pluck(cycle(sides, index), { at, length: score.steps(1.2), pitch: cycle(chords, bar)[[0, 1, 2, 3, 2, 1, 2, 3][step % 8]] + 12, loud }, { bright: 3_800, dark: 800, decay: 0.16, Q: 2 }))
      stage.duck(low, kicks, 0.35, 0.09)
      stage.duck(bed, kicks, 0.4, 0.12)

      const voice = stage.bus({ gain: 0.75, room: 0.35, echo: 0.3 })
      score.tune(
        [
          [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
          [[0, 72, 10], [12, 74, 4]],
          [[0, 76, 6], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
          [[0, 74, 12]],
          [[0, 81, 6], [6, 79, 2], [8, 76, 4], [12, 72, 4]],
          [[0, 77, 6], [6, 76, 2], [8, 72, 8]],
          [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 67, 4]],
          [[0, 71, 6], [6, 72, 2], [8, 74, 6]],
        ],
        4,
        (note) => lead(voice, note),
      )
    },
  },

  // F · Dm · Bb · C: a ukulele that goes for a walk.
  stroll: {
    swing: 0.12,
    room: 1.3,
    echo: 0.5,
    write(stage, score) {
      const chords = [[69, 60, 65, 69], [69, 62, 65, 69], [70, 62, 65, 70], [67, 60, 64, 72]]
      const roots = [[41, 48], [38, 45], [46, 41], [36, 43]]
      const [down, up] = [-0.24, 0.24].map((pan) => stage.bus({ gain: 0.95, pan, room: 0.14, low: 3_600 }))
      // Down on the beat, and up, softer, from the other side.
      const strum = (out: AudioNode, chord: number[], late: number, { at, loud }: { at: number; loud: number }, length: number) =>
        chord.forEach((pitch, i) => string(out, { at: at + i * late, length: score.steps(length), pitch, loud }, { ring: 0.988, soft: 0.5 }))
      score.hits('X...x...x...x...', [0, 8], ({ at, loud, bar }) => strum(down, cycle(chords, bar), 0.013, { at, loud: loud * 0.9 }, 2.6), 0.004)
      score.hits('......x...x...x.', [0, 8], ({ at, loud, bar }) => strum(up, [...cycle(chords, bar)].reverse().slice(0, 3), 0.009, { at, loud: loud * 0.7 }, 1.7), 0.004)
      score.strike(snap, stage.bus({ gain: 0.6, room: 0.2 }), '....X.......X...', [0, 8], 0.003)
      score.strike(kick, stage.bus({ gain: 0.6 }), 'X.......X.......', [0, 8])
      score.strike(shaker, stage.bus({ gain: 0.6, pan: 0.3 }), 'o.x.o.x.o.x.o.x.', [0, 8], 0.004)
      score.strike(rim, stage.bus({ gain: 0.4, pan: -0.35, room: 0.1 }), '..X..x....X..x..', [4, 8], 0.003)
      const low = stage.bus({ gain: 0.6 })
      score.hits('X.......x.....o.', [0, 8], ({ at, loud, bar, step }) => bass(low, { at, length: score.steps(step === 14 ? 1.6 : 5), pitch: cycle(roots, bar)[step === 8 ? 1 : 0], loud }, { bright: 300, wave: 'triangle', edge: 0.5 }))

      const tin = stage.bus({ gain: 0.55, room: 0.25, echo: 0.12, pan: 0.1 })
      score.tune(
        [
          [[0, 81, 2], [2, 84, 2], [6, 81, 2], [8, 79, 2], [10, 77, 4]],
          [[0, 81, 2], [2, 77, 2], [6, 74, 4], [12, 77, 2], [14, 79, 2]],
          [[0, 82, 2], [2, 81, 2], [6, 77, 2], [8, 79, 2], [10, 82, 4]],
          [[0, 79, 4], [6, 76, 2], [8, 79, 4]],
          [[0, 84, 2], [2, 81, 2], [6, 84, 2], [8, 86, 2], [10, 84, 4]],
          [[0, 81, 2], [2, 77, 2], [6, 81, 4], [12, 79, 2], [14, 77, 2]],
          [[0, 82, 2], [2, 81, 2], [6, 79, 2], [8, 77, 2], [10, 74, 4]],
          [[0, 76, 4], [6, 79, 2], [8, 84, 4]],
        ],
        0,
        (note) => glass(tin, { ...note, loud: 0.8 }, 0.45),
      )
    },
  },

  // Fmaj7 · Em7 · Dm9 · Cmaj7: an electric piano and an old record.
  studio: {
    swing: 0.32,
    room: 1.5,
    write(stage, score) {
      const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 57, 60, 64], [48, 55, 59, 64]]
      const roots = [41, 40, 38, 36]
      const next = chance(9)
      const kicks = score.strike(kick, stage.bus({ gain: 0.8, low: 5_500 }), 'X......o..X.....', [0, 8], 0.003)
      score.strike(slap(205, 0.15), stage.bus({ gain: 0.55, room: 0.14, low: 6_000 }), '....X.......X..o', [0, 8], 0.005)
      score.strike(hat, stage.bus({ gain: 0.65, pan: 0.2, low: 9_500 }), 'x.x.x.xox.x.x.x.', [0, 8], 0.005)

      const piano = stage.bus({ gain: 1, room: 0.2, echo: 0.06, low: 5_200 })
      // Played by a hand: the notes of a chord never start together.
      score.hits('X.........o.....', [0, 8], ({ at, loud, bar, step }) => cycle(chords, bar).forEach((pitch, i) => keys(piano, { at: at + i * 0.012, length: score.steps(step === 0 ? 9 : 5), pitch: pitch + (i > 0 ? 12 : 0), loud: loud * (0.8 + next() * 0.2) }, { ring: 2 })), 0.004)
      stage.duck(piano, kicks, 0.72, 0.14)
      const low = stage.bus({ gain: 0.66 })
      score.hits('X.....o...x..o..', [0, 8], ({ at, loud, bar, step }) => bass(low, { at, length: score.steps(step === 0 ? 5 : 2.6), pitch: cycle(roots, bar) + (step === 13 ? 7 : 0), loud }, { bright: 240, wave: 'triangle', edge: 0.45 }))

      const soft = stage.bus({ gain: 0.7, room: 0.32, echo: 0.24, pan: -0.12, low: 5_200 })
      score.tune(
        [
          [[4, 76, 3], [7, 79, 3], [10, 81, 5]],
          [[2, 79, 3], [6, 76, 4], [12, 74, 4]],
          [[4, 81, 3], [7, 79, 3], [10, 76, 5]],
          [[2, 71, 3], [6, 74, 6]],
          [[4, 76, 3], [7, 79, 3], [10, 84, 5]],
          [[2, 83, 3], [6, 79, 4], [12, 76, 4]],
          [[4, 81, 3], [7, 79, 3], [10, 72, 5]],
          [[2, 74, 3], [6, 71, 6]],
        ],
        0,
        (note) => keys(soft, { ...note, loud: 0.8 }, { ring: 1.2 }),
      )

      const dust = stage.bus({ gain: 0.6, high: 900 })
      for (let step = 0; step < 8 * 16; step += 0.16 + next() ** 2 * 1.5) {
        const [loud, frequency] = [0.02 + next() ** 4 * 0.16, 1_800 + next() * 3_600]
        score.once(Math.floor(step / 16), step % 16, (at) => burst(dust, { at, loud, seconds: 0.004, type: 'bandpass', frequency, Q: 1 }))
      }
    },
  },

  // C#m7 · Amaj7 · F#m7 · G#m7: long and low, with a bell far away.
  night: {
    room: 2.8,
    write(stage, score) {
      const chords = [[49, 52, 56, 59], [49, 52, 56, 61], [45, 49, 52, 56], [47, 51, 54, 59]]
      const roots = [37, 33, 30, 32]
      const low = stage.bus({ gain: 0.8 })
      const beats = 'X.....x...x.....'
      const kicks = score.strike(kick, stage.bus({ gain: 0.55 }), beats, [0, 8])
      score.hits(beats, [0, 8], ({ at, loud, bar, step }) => boom(low, { at, length: score.steps(step === 0 ? 5.6 : step === 6 ? 3.4 : 5), pitch: cycle(roots, bar) + (step === 10 && bar % 4 === 3 ? 12 : 0), loud }))
      score.strike(clap, stage.bus({ gain: 0.5, room: 0.28 }), '........X.......', [0, 8])
      score.strike(slap(210, 0.19), stage.bus({ gain: 0.36, room: 0.2 }), '........X.......', [0, 8])
      const air = stage.bus({ gain: 0.95, pan: 0.16 })
      score.hits('x.o.x.o.x.o.x.o.', [0, 8], ({ at, loud, bar, step }) => {
        hat(air, at, loud)
        // Now and then it rolls.
        if ((bar % 2 === 1 && step === 14) || (bar % 4 === 2 && step === 6)) for (let i = 1; i < 6; i++) hat(air, at + (score.steps(2) * i) / 6, loud * (0.5 + i * 0.09))
      })
      score.strike(rim, stage.bus({ gain: 0.6, pan: -0.4, room: 0.2 }), '...........o....', [0, 8])

      const bed = stage.bus({ gain: 0.62, room: 0.4 })
      score.chords(chords, [0, 8], (chord) => pad(bed, chord, { bright: 1_250, attack: 0.35, release: 1.2 }))
      stage.duck(bed, kicks, 0.5, 0.16)

      const far = stage.bus({ gain: 0.95, room: 0.45, echo: 0.36, pan: -0.1 })
      score.tune(
        [
          [[0, 80, 3], [3, 76, 3], [6, 75, 2], [10, 73, 4]],
          [[0, 76, 3], [3, 73, 3], [6, 71, 2], [10, 73, 4]],
          [[0, 73, 3], [3, 76, 3], [6, 80, 2], [10, 78, 4]],
          [[0, 75, 3], [3, 71, 3], [6, 73, 2], [10, 75, 4]],
          [[0, 80, 3], [3, 76, 3], [6, 83, 2], [10, 80, 4]],
          [[0, 76, 3], [3, 73, 3], [6, 80, 2], [10, 76, 4]],
          [[0, 73, 3], [3, 76, 3], [6, 80, 2], [10, 85, 4]],
          [[0, 83, 3], [3, 78, 3], [6, 75, 6]],
        ],
        0,
        (note) => glass(far, note, 0.7),
      )
    },
  },

  // Cm · Ab · Eb · Bb: strings that insist, and drums from the other side of the hill.
  orbit: {
    room: 3.4,
    write(stage, score) {
      const chords = [[48, 55, 60, 63], [44, 56, 60, 63], [51, 55, 58, 63], [46, 53, 58, 62]]
      const roots = [36, 32, 39, 34]
      const figure = [0, 2, 1, 2, 3, 2, 1, 2]
      const sides = [-0.38, 0.38].map((pan) => stage.bus({ gain: 0.9, pan, room: 0.22 }))
      score.hits('XoxoXoxoXoxoXoxo', [0, 16], ({ at, loud, bar, step, index }) => {
        const note = { at, length: score.steps(0.9), pitch: cycle(chords, bar)[figure[step % 8]], loud }
        pluck(cycle(sides, Math.floor(index / 2)), { ...note, pitch: note.pitch + 12, loud: loud * (0.62 + 0.38 * Math.min(1, bar / 8)) }, { bright: 2_300 + 200 * bar, dark: 700, decay: 0.15, Q: 0.7 })
        if (bar >= 8) pluck(cycle(sides, Math.floor(index / 2) + 1), { ...note, loud: loud * 0.8 }, { bright: 1_700, dark: 420, decay: 0.16, Q: 0.7 })
      }, 0.003)
      const low = stage.bus({ gain: 0.56, room: 0.06 })
      score.roots(roots, [0, 16], (note) => bass(low, { ...note, length: note.length * 0.96, loud: 0.85 }, { bright: 260, edge: 0.4 }))
      const bed = stage.bus({ gain: 0.85, room: 0.5 })
      score.chords(chords, [0, 16], (chord, bar) => pad(bed, { ...chord, pitches: chord.pitches.map((pitch) => pitch + (bar >= 8 ? 12 : 0)), loud: 0.8 + 0.2 * Math.min(1, bar / 8) }, { bright: 900 + 70 * bar, attack: 0.5, release: 1.6 }))
      const horns = stage.bus({ gain: 0.52, room: 0.45 })
      for (const voice of [0, 1]) score.roots(chords.map((chord) => chord[voice]), [8, 16], (note) => lead(horns, { ...note, length: note.length * 0.92 }, { bright: 760 }))

      const hill = stage.bus({ room: 0.32 })
      score.strike(tuned(52), hill, 'X...............', [0, 8])
      score.strike(tuned(74), hill, '......o...x...o.', [2, 8])
      score.strike(tuned(52), hill, 'X.....x...x.....', [8, 16])
      score.strike(tuned(82), hill, '....x.......x.xx', [8, 16])
      score.strike(slap(150, 0.3), stage.bus({ gain: 0.3, room: 0.6 }), '....X.......X...', [8, 16])
      // What opens each half: everything at once, after a breath.
      const wash = stage.bus({ gain: 0.24, room: 0.5 })
      for (const [bar, loud] of [[0, 0.5], [8, 1]]) {
        score.once(bar, 0, (at) => {
          burst(hill, { at, loud: 0.6 * loud, seconds: 1.6, type: 'lowpass', frequency: 340 })
          burst(wash, { at, loud, seconds: 2.2, type: 'highpass', frequency: 5_200 })
        })
      }
      score.once(7, 0, (at) => burst(wash, { at, loud: 0.75, seconds: 0.1, type: 'highpass', frequency: 3_600, attack: score.steps(15.4) }))

      const voice = stage.bus({ gain: 0.5, room: 0.5, echo: 0.2 })
      score.tune([[[0, 75, 8], [8, 79, 4], [12, 75, 4]], [[0, 72, 12], [12, 75, 4]], [[0, 79, 8], [8, 77, 4], [12, 75, 4]], [[0, 74, 14]], [[0, 75, 8], [8, 79, 8]], [[0, 80, 8], [8, 79, 4], [12, 75, 4]], [[0, 77, 8], [8, 75, 8]], [[0, 74, 8], [8, 70, 6]]], 8, (note) => lead(voice, note, { bright: 1_700 }))
    },
  },

  // Dmaj9 · Bm9 · Gmaj9 · A6, two bars each: light on water.
  crystal: {
    room: 4,
    echo: 1.5,
    write(stage, score) {
      const chords = [[50, 57, 61, 66, 69], [47, 57, 62, 66, 73], [43, 57, 62, 66, 71], [45, 57, 61, 64, 71]]
      const bed = stage.bus({ room: 0.6 })
      score.chords(chords, [0, 8], (chord) => pad(bed, chord, { bright: 1_250, attack: 1.1, release: 2.2 }), 2)
      score.chords(chords.map((chord) => chord.slice(2).map((pitch) => pitch + 12)), [0, 8], ({ at, length, pitches }) => pad(bed, { at: at + 0.4, length: length - 0.4, pitches, loud: 0.42 }, { bright: 2_300, attack: 1.8, release: 2.4, wave: 'triangle' }), 2)
      const deep = stage.bus({ gain: 0.55, room: 0.1 })
      score.roots([38, 35, 43, 33], [0, 8], (note) => bass(deep, { ...note, length: note.length * 0.96, loud: 0.6 }, { bright: 190, wave: 'triangle', edge: 0.3 }), 2)

      const next = chance(18)
      const drops = [78, 81, 83, 86, 88, 90, 93]
      const places = [-0.5, 0.35, -0.1, 0.55].map((pan) => stage.bus({ gain: 0.6, room: 0.6, echo: 0.4, pan }))
      let height = 5
      score.hits('X..x..x...x..x..', [0, 8], ({ at, loud, index }) => {
        if (next() < 0.2) return
        // It wanders to a note that is near.
        height = Math.min(drops.length - 1, Math.max(0, height + Math.round((next() - 0.5) * 4)))
        glass(cycle(places, index), { at: at + next() * 0.02, pitch: drops[height], loud: loud * (0.55 + next() * 0.35) }, 1.3)
      })
      const slow = stage.bus({ gain: 0.7, room: 0.5, echo: 0.3 })
      score.tune([[[0, 73, 12]], [[0, 69, 8], [8, 66, 8]], [[0, 78, 12]], [[0, 73, 8], [8, 69, 8]], [[0, 71, 12]], [[0, 74, 8], [8, 78, 8]], [[0, 76, 12]], [[0, 73, 8], [8, 71, 8]]], 0, (note) => keys(slow, { ...note, loud: 0.7 }, { ring: 2.6 }))
    },
  },
}
