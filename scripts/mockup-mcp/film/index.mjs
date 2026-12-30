// Vídeo narrado de un proyecto: guion → voz → grabación de la web real → montaje.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import { recipeFolder, workFolder } from '../sandbox/demo.mjs'
import { readFilm, recorded } from './script.mjs'
import { narrate } from './voice.mjs'

const results = resolve(import.meta.dirname, '../../../out/video')

export class Studio {
  constructor(repository, root = workFolder(repository), notify = () => {}) {
    this.script = join(recipeFolder(repository), 'film.json')
    this.folder = join(root, 'video')
    this.output = join(results, basename(recipeFolder(repository)) + '.mp4')
    this.tell = notify
    this.aborter = new AbortController()
  }
  notify = (text) => { this.step = text; this.tell(text) }
  stop() { this.aborter.abort() }

  async prepare() {
    const film = await readFilm(this.script)
    this.notify('Generando la voz en la gráfica')
    const voice = await narrate(film, this.folder, this.aborter.signal)
    return { film, ...voice, voice: voice.folder }
  }
  async narrate() {
    const { film, lines } = await this.prepare()
    return {
      seconds: Math.round(lines.reduce((n, l) => n + l.seconds + 0.65, 0.95)),
      scenes: lines.map((l, i) => ({ scene: i + 1, kind: film.scenes[i].kind, seconds: l.seconds, words: l.words.map((w) => `${w.text}@${w.start.toFixed(1)}`).join(' ') })),
    }
  }
  async record(demo, only) {
    const { record } = await import('./record.mjs')
    const { film, lines } = await this.prepare()
    const saved = await this.takes()
    const { scenes: takes, failures } = await record({ film, demo, lines, only, folder: join(this.folder, 'tomas'), step: this.notify, stopped: () => this.aborter.signal.aborted })
    const all = [...saved.filter((s) => !takes.some((t) => t.index === s.index)), ...takes].sort((a, b) => a.index - b.index)
    await writeFile(join(this.folder, 'takes.json'), JSON.stringify(all, null, 1))
    return { scenes: takes.map((t) => ({ scene: t.index + 1, imagesPerSecond: t.rate, late: t.late.length ? t.late : undefined })), failures: failures.length ? failures : undefined }
  }
  async takes() {
    return JSON.parse(await readFile(join(this.folder, 'takes.json'), 'utf8').catch(() => '[]'))
  }
  async assemble(music) {
    const { assemble } = await import('./render.mjs')
    const { film, lines, voice } = await this.prepare()
    const takes = (await this.takes()).filter((t) => film.scenes[t.index] && recorded(film.scenes[t.index]) && existsSync(t.video))
    const missing = film.scenes.flatMap((s, i) => (recorded(s) && !takes.some((t) => t.index === i) ? [i + 1] : []))
    if (missing.length) throw Error('Faltan por grabar las escenas ' + missing.join(', '))
    this.notify(music ? 'Componiendo la música' : 'Preparando los cuadros')
    return assemble({ film, lines, takes, voice, folder: this.folder, music, signal: this.aborter.signal })
  }
  /** Tres cuadros por escena (entrada, mitad y final) o los segundos que se pidan, en una sola hoja. */
  async stills(times) {
    const { stills } = await import('./render.mjs')
    const { props, assets } = await this.assemble(false)
    times ??= props.scenes.flatMap((s) => [0.28, 0.6, 0.86].map((k) => (s.from + s.frames * k) / 60))
    const files = await stills({ props, assets, times, folder: join(this.folder, 'cuadros') })
    const width = 640, height = 360, columns = 3
    const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(width, height).toBuffer(), left: (i % columns) * (width + 6), top: Math.floor(i / columns) * (height + 6) })))
    const sheet = join(this.folder, 'hoja.jpg')
    await sharp({ create: { width: columns * (width + 6) - 6, height: Math.ceil(files.length / columns) * (height + 6) - 6, channels: 3, background: '#555' } }).composite(tiles).jpeg({ quality: 86 }).toFile(sheet)
    return { sheet, files, times: times.map((t) => Math.round(t * 10) / 10) }
  }
  async render() {
    const { render } = await import('./render.mjs')
    const { props, assets, seconds } = await this.assemble(true)
    await mkdir(results, { recursive: true })
    let last = -1
    const progress = (p) => { const n = Math.floor(p * 20) * 5; if (n !== last) this.notify(`Montando el vídeo, ${(last = n)} %`) }
    const done = await render({ props, assets, output: this.output, progress, signal: this.aborter.signal })
    return { ...done, seconds: Math.round(seconds * 10) / 10, subtitles: this.output.replace(/mp4$/, 'srt'), next: 'Sebastián lo revisa y lo sube con «Subir vídeo». No se publica solo.' }
  }
}

let studio
export const stop = () => { studio?.stop(); studio = undefined }

export function register({ tool, json, work, demo, alive }) {
  const open = async () => {
    const job = await alive()
    if (!job.repository) throw Error('Sesión sin repositorio')
    return (studio ??= new Studio(job.repository))
  }
  const ready = () => {
    if (demo()?.step !== 'Lista') throw Error('Usa prepare_demo')
    return demo()
  }
  tool('film_guide', 'Cómo se escribe el guion del vídeo narrado (film.json), con el formato, el ritmo y los criterios de montaje. Empieza por aquí.', {}, async () => {
    const s = await open()
    return [{ type: 'text', text: await readFile(join(import.meta.dirname, 'GUIA.md'), 'utf8') }, json({ write: s.script, exists: existsSync(s.script) })]
  })
  tool('narrate_film', 'Valida film.json y genera la locución en local. Devuelve el segundo exacto de cada palabra. Repite la llamada mientras devuelva pending.', {}, async () => {
    const s = await open()
    return [json(await work('voz', () => s.narrate(), () => s.step))]
  })
  tool('record_film', 'Graba la web clonada en directo, con cada gesto en su palabra. Con scenes repite solo esas. Repite la llamada mientras devuelva pending.', { scenes: z.array(z.number().int().min(1).max(16)).optional() }, async ({ scenes }) => {
    const s = await open(), d = ready()
    return [json(await work('toma', () => s.record(d, scenes), () => s.step))]
  })
  tool('film_stills', 'Hoja con cuadros del montaje para revisarlo antes de renderizar. Con seconds elige los instantes.', { seconds: z.array(z.number().min(0).max(300)).max(24).optional() }, async ({ seconds }) => {
    const s = await open()
    const r = await work('cuadros', () => s.stills(seconds), () => s.step)
    if (r.pending) return [json(r)]
    return [json({ times: r.times }), { type: 'image', mimeType: 'image/jpeg', data: (await readFile(r.sheet)).toString('base64') }]
  })
  tool('render_film', 'Monta el vídeo final con música, efectos y subtítulos: MP4 1080p a 60 fps y SRT en out/video. No lo publica. Repite la llamada mientras devuelva pending.', {}, async () => {
    const s = await open()
    return [json(await work('montaje', () => s.render(), () => s.step))]
  })
}
