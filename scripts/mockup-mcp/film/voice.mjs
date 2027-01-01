// La locución: cada escena es una frase, y de cada palabra se guarda el instante en que suena.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
export const reels = resolve(process.env.REELS_HOME || join(here, '../../../../reels-motion-ai'))
export const python = join(reels, '.venvs/qwen-tts', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python')

export function run(command, args, { signal, cwd, both } = {}) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, { cwd, signal, windowsHide: true, env: { ...process.env, PYTHONUTF8: '1' } })
    let out = '', err = ''
    child.stdout.on('data', (d) => (out += d))
    child.stderr.on('data', (d) => (err = (err + d).slice(-6000)))
    child.on('error', fail)
    child.on('close', (code) => (code ? fail(Error(`${command} terminó con ${code}: ${err.trim().slice(-1200)}`)) : done(both ? out + err : out)))
  })
}

/** La voz de KUVO vive en reels-motion-ai: si allí cambia, aquí también. */
const samples = { canal: join(reels, 'videos/_voice/kuvo-own-ref'), libre: join(here, 'voice/narrador') }

/** Solo se vuelve a narrar si cambian el texto o la voz. El ritmo se ajusta sobre lo ya narrado. */
export async function narrate(film, folder, signal) {
  if (!existsSync(python)) throw Error('Falta el narrador local de reels-motion-ai. Indica su carpeta en REELS_HOME.')
  const says = film.scenes.map((s) => s.say.replace(/\s+/g, ' ').trim())
  const sample = samples[film.voice]
  const clip = await readFile(sample + '.wav').catch(() => {
    throw Error('Falta la muestra de la voz: ' + sample + '.wav')
  })
  const print = createHash('sha256').update(JSON.stringify([says, film.voice])).update(clip).digest('hex').slice(0, 12)
  const target = join(folder, 'voz-' + print)
  if (!existsSync(join(target, 'voice/takes/local.words.json'))) {
    await mkdir(target, { recursive: true })
    await writeFile(join(target, 'script.md'), `<!-- narration:start -->\n${says.join('\n')}\n<!-- narration:end -->\n`)
    await run(python, ['-I', join(here, 'voice/narrate.py'), reels, target, sample + '.wav', sample + '.txt'], { signal })
  }
  const paced = join(target, 'ritmo.txt')
  if ((await readFile(paced, 'utf8').catch(() => '')) !== String(film.pace)) {
    await run(python, ['-I', join(here, 'voice/prepare.py'), target, String(film.pace)], { signal })
    await writeFile(paced, String(film.pace))
  }
  const lines = JSON.parse(await readFile(join(target, 'lines.json'), 'utf8'))
  if (lines.length !== says.length) throw Error('El narrador partió una frase: usa una sola línea por escena.')
  return { folder: target, lines }
}
