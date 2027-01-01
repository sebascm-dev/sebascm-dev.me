// Promo de una app: reconocer → guion → voz → rodaje cuadro a cuadro → montaje mudo → sonido.
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { recipeFolder, workFolder } from '../sandbox/demo.mjs'
import { srt } from '../film/render.mjs'
import { narrate } from '../film/voice.mjs'
import { clock, readPromo, taste } from './script.mjs'

const results = resolve(import.meta.dirname, '../../../out/video')
const round = (n) => Math.round(n * 10) / 10

export class PromoStudio {
  constructor(repository, root = workFolder(repository), notify = () => {}) {
    this.script = join(recipeFolder(repository), 'promo.json')
    this.folder = join(root, 'promo')
    this.stock = join(this.folder, 'rodaje')
    this.output = join(results, basename(recipeFolder(repository)) + '-promo.mp4')
    this.tell = notify
    this.aborter = new AbortController()
  }
  notify = (text) => { this.step = text; this.tell(text) }
  stop() { this.aborter.abort() }
  saved = async (name, empty) => JSON.parse(await readFile(join(this.stock, name), 'utf8').catch(() => JSON.stringify(empty)))

  async scout(demo, options = {}) {
    const { scout } = await import('./scout.mjs')
    this.notify('Recorriendo la app')
    return scout({ demo, folder: this.folder, ...options })
  }

  /** La voz se reparte entre las escenas que hablan. Las demás van solo con música. */
  async prepare() {
    const film = await readPromo(this.script), said = film.shots.flatMap((s, i) => (s.say ? [i] : []))
    if (film.voice === 'no' || !said.length) return { film, lines: [] }
    this.notify('Generando la voz en la gráfica')
    const voice = await narrate({ scenes: said.map((i) => ({ say: film.shots[i].say })), voice: film.voice, pace: film.pace }, this.folder, this.aborter.signal)
    const lines = []
    said.forEach((shot, n) => { lines[shot] = { ...voice.lines[n], take: n } })
    return { film, lines, voice: voice.folder }
  }
  async narrate() {
    const { film, lines } = await this.prepare(), time = clock(film), beat = time.beat / 60
    const notes = taste(film)
    lines.forEach((l, i) => {
      const s = time.shots[i], start = s.from / 60 + beat * 0.25, next = lines.findIndex((n, k) => k > i && n), limit = next > 0 ? time.shots[next].from / 60 + beat * 0.25 - 0.12 : time.seconds + beat - 0.3
      if (start + l.seconds > limit) notes.unshift(`Escena ${i + 1}: la voz dura ${round(l.seconds)} s y pisa a la siguiente. Acorta «say» o dale ${Math.ceil((start + l.seconds - limit) / beat)} golpes más.`)
      else if (l.seconds > s.frames / 60 + 0.6) notes.push(`Escena ${i + 1}: la voz sigue ${round(l.seconds - s.frames / 60)} s sobre la escena siguiente.`)
    })
    return {
      seconds: round(time.seconds + beat), bpm: film.bpm, notes: notes.length ? notes : undefined,
      shots: time.shots.map((s, i) => ({ shot: i + 1, kind: s.kind, from: round(s.from / 60), beats: s.beats, seconds: round(s.frames / 60), voice: lines[i] && round(lines[i].seconds) })),
    }
  }

  /** Rueda todo de una vez: las pantallas quietas y, en orden, las escenas `use`. Son unos segundos por toma. */
  async record(demo) {
    const { icon, screens, Set, shoot } = await import('./capture.mjs')
    const film = await readPromo(this.script), failures = [], takes = []
    await mkdir(this.stock, { recursive: true })
    const still = new Set(demo, film), live = new Set(demo, film)
    try {
      this.notify('Rodando la web')
      const [stock] = await Promise.all([
        screens(still, this.stock).then(async (r) => ({ ...r, icon: await icon(still, this.stock).catch((e) => void failures.push('Icono: ' + e.message.split('\n')[0])) })),
        (async () => {
          for (const shot of clock(film).shots.filter((s) => s.kind === 'use')) {
            if (this.aborter.signal.aborted) throw Error('Rodaje detenido')
            try { takes.push({ index: shot.index, ...(await shoot(live, shot, this.stock, 'toma-' + (shot.index + 1))) }) }
            catch (error) { failures.push(`Escena ${shot.index + 1}: ${error.message.split('\n')[0]}`); break }
          }
        })(),
      ])
      failures.unshift(...stock.failures)
      await writeFile(join(this.stock, 'screens.json'), JSON.stringify(stock))
      await writeFile(join(this.stock, 'takes.json'), JSON.stringify(takes))
    } finally {
      await still.close()
      await live.close()
    }
    return { takes: takes.map((t) => ({ shot: t.index + 1, frames: t.frames, saved: Object.keys(t.saved), pieces: Object.keys(t.pieces) })), failures: failures.length ? failures : undefined, next: failures.length ? 'Corrige los selectores y repite.' : 'film_stills' }
  }

  async cut() {
    const { plan } = await import('./plan.mjs')
    const { film, lines, voice } = await this.prepare()
    const takes = await this.saved('takes.json', []), stock = await this.saved('screens.json', { screens: {}, pieces: {} })
    // Si cambian los golpes o los gestos, la toma ya no casa con la música.
    for (const s of clock(film).shots.filter((s) => s.kind === 'use')) if (takes.find((t) => t.index === s.index)?.frames !== s.frames) throw Error(`La escena ${s.index + 1} no está rodada con este guion. Usa record_film.`)
    return { cut: plan(film, { lines, takes, stock }), voice }
  }
  /** Ocho cuadros por segundo de película serían demasiados: por defecto, uno cada medio segundo. */
  async stills(times) {
    const { open, sheet } = await import('./render.mjs')
    const { cut } = await this.cut()
    this.notify('Sacando los cuadros')
    times ??= Array.from({ length: Math.min(80, Math.floor(cut.seconds / 0.5)) }, (_, i) => (i * cut.seconds) / Math.min(80, Math.floor(cut.seconds / 0.5)) + 0.2)
    const studio = await open(cut, this.stock), large = times.length <= 6
    try {
      const file = await sheet(studio, cut, times, join(this.folder, 'hoja.jpg'), large ? { columns: 2, width: 1280 } : { columns: 5, width: 400 })
      return { sheet: file, times: times.map((t) => Math.round(t * 100) / 100), shots: cut.shots.map((s, i) => `${i + 1} ${s.kind} ${round(s.from / 60)} s`) }
    } finally { await studio.close() }
  }
  async render() {
    const { open, picture } = await import('./render.mjs'), { marry, mix } = await import('./audio.mjs')
    const { cut, voice } = await this.cut()
    const mute = join(this.folder, 'mudo.mp4'), sound = join(this.folder, 'sonido')
    await mkdir(sound, { recursive: true })
    await mkdir(results, { recursive: true })
    this.notify('Montando la imagen y la música')
    const studio = await open(cut, this.stock)
    let last = -1
    try {
      await Promise.all([
        picture(studio, mute, { signal: this.aborter.signal, progress: (p) => { const n = Math.floor(p * 20) * 5; if (n !== last) this.notify(`Montando el vídeo, ${(last = n)} %`) } }),
        mix(cut, voice, sound, this.aborter.signal),
      ])
    } finally { await studio.close() }
    return this.deliver(cut, mute, sound, marry)
  }
  /** Solo el sonido, sobre la imagen ya montada. */
  async remix() {
    const { marry, mix } = await import('./audio.mjs')
    const { cut, voice } = await this.cut(), mute = join(this.folder, 'mudo.mp4'), sound = join(this.folder, 'sonido')
    if (!existsSync(mute)) throw Error('Antes hay que montar el vídeo entero.')
    await mkdir(sound, { recursive: true })
    await mix(cut, voice, sound, this.aborter.signal)
    return this.deliver(cut, mute, sound, marry)
  }
  async deliver(cut, mute, sound, marry) {
    const silent = this.output.replace(/\.mp4$/, '-sin-voz.mp4'), spoken = cut.voices.length > 0
    await marry(mute, join(sound, spoken ? 'mezcla-final.wav' : 'mezcla-sin-voz-final.wav'), this.output, this.aborter.signal)
    if (spoken) await marry(mute, join(sound, 'mezcla-sin-voz-final.wav'), silent, this.aborter.signal)
    else await rm(silent, { force: true })
    const { lines } = await this.prepare(), { captions } = await import('./plan.mjs')
    const subtitles = this.output.replace(/mp4$/, 'srt')
    await writeFile(subtitles, srt(captions(cut, lines)))
    const { size } = await stat(this.output)
    if (size > 100 * 1024 * 1024) throw Error('El vídeo pasa de 100 MB y el panel no lo admite')
    return { output: this.output, withoutVoice: spoken ? silent : undefined, subtitles, seconds: round(cut.seconds), megabytes: round(size / 1048576), next: 'Sebastián lo revisa y lo sube con «Subir vídeo». No se publica solo.' }
  }
}
