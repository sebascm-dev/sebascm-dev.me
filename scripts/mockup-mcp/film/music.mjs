// Música original compuesta para la duración exacta del vídeo. Sin licencias de terceros.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { reels, run } from './voice.mjs'

const MOODS = {
  calma: { bpm: 92, chords: ['Fmaj9', 'C/E', 'Dm9', 'Bbmaj7'], open: ['Fmaj9', 'G6/F'], kick: 'half', shaker: '8ths', bass: 'push' },
  ritmo: { bpm: 112, chords: ['Dm9', 'Bbmaj7', 'Fmaj9', 'C/E'], open: ['Dm9', 'Bbmaj7'], kick: 'four', shaker: '16ths', bass: 'bounce' },
}

/** `marks`: segundos en que empieza cada escena. La música cambia de cuerpo con ellas. */
export async function compose(film, marks, seconds, folder, signal) {
  const mood = MOODS[film.mood]
  const body = marks[1] ?? seconds * 0.2, close = marks.at(-1)
  const middle = marks.find((m) => m > body + (close - body) * 0.45) ?? (body + close) / 2
  const score = {
    title: film.title, durationSec: Number(seconds.toFixed(3)), baseBpm: mood.bpm, seed: 7, targetLufs: -20, palette: { pluck: 'marimba', keys: 'fm', kit: 'soft' },
    sections: [
      { name: 'apertura', start: 0, energy: 0.42, chords: mood.open, layers: { keys: 'sustain', pad: 'sustain', pluck: { pattern: 'arp8', vel: 0.7 } }, in: ['bell'], out: ['riser:2'] },
      { name: 'recorrido', start: Number(body.toFixed(3)), energy: 0.58, chords: mood.chords, layers: { keys: 'sustain', pluck: 'arp8', bass: mood.bass, kick: mood.kick, shaker: mood.shaker }, in: ['hit'], out: ['fill:1'] },
      { name: 'cuerpo', start: Number(middle.toFixed(3)), energy: 0.66, chords: mood.chords, layers: { keys: 'sustain', pad: { pattern: 'sustain', gain: -3 }, pluck: 'syncop', bass: mood.bass, kick: 'push', shaker: '16ths', hat: 'offbeat' }, in: ['bell'], out: ['breakdown:2'] },
      { name: 'cierre', start: Number(close.toFixed(3)), energy: 0.5, energyEnd: 0.3, chords: ['Bbmaj7', 'Fmaj9'], layers: { keys: 'sustain', pad: 'sustain', pluck: { pattern: 'arp8', vel: 0.6 } }, in: ['hit', 'bell'] },
    ],
  }
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'music.json'), JSON.stringify(score, null, 2))
  await run('python', ['-I', join(reels, 'scripts/music/compose_bed.py'), join(folder, 'music.json'), '--out', join(folder, 'music.wav')], { signal })
}
