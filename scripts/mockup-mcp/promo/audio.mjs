// Reúne lo que suena, lo mezcla fuera de la imagen y lo deja al volumen de internet.
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { python, run } from '../film/voice.mjs'

export async function mix(cut, voice, folder, signal) {
  const { music, beat, seconds, drop, land, hits, shots, sounds } = cut
  const voices = cut.voices.map((v) => ({ f: v.f, file: join(voice, `L${v.line}.wav`) }))
  await writeFile(join(folder, 'sonido.json'), JSON.stringify({ music, beat, seconds, drop, land, hits, shots, sounds, voices }))
  await run(python, ['-I', join(import.meta.dirname, 'score.py'), folder], { signal })
  await Promise.all(['mezcla', 'mezcla-sin-voz'].map((n) => level(join(folder, n + '.wav'), join(folder, n + '-final.wav'), signal)))
}

/** −14 LUFS, lo que pide YouTube: se mide, se aplica una ganancia fija y un limitador recoge los picos. */
async function level(input, output, signal) {
  const report = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', input, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { signal, both: true })
  const now = Number(/Integrated loudness:\s+I:\s+(-?[\d.]+)/.exec(report)?.[1] ?? -14)
  await run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', `volume=${(-14 - now).toFixed(2)}dB,aresample=192000,alimiter=limit=0.84:attack=4:release=60:level=false,aresample=48000`, '-c:a', 'pcm_s24le', output], { signal })
}

export const marry = (picture, sound, output, signal) =>
  run('ffmpeg', ['-v', 'error', '-y', '-i', picture, '-i', sound, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', output], { signal })
