// De las tomas al vídeo final: plano de montaje, sonido, imagen, volumen de emisión y subtítulos.
import { bundle } from '@remotion/bundler'
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { compose } from './music.mjs'
import { FPS, LEAD, TAIL } from './record.mjs'
import { cues } from './script.mjs'
import { run } from './voice.mjs'

const OVERLAP = 0.6 // lo que se solapan dos escenas en la transición
const SOUNDS = { glide: ['whoosh-1', 0.22], dive: ['whoosh-big', 0.2], wipe: ['whoosh-2', 0.3], fade: ['whoosh-1', 0.12] }

/** Todo lo que ocurre, con su instante. Es lo único que lee el montaje. */
export function plan(film, lines, takes) {
  const frames = (s) => Math.round(s * FPS)
  let from = 0
  const scenes = film.scenes.map((scene, i) => {
    const line = lines[i], take = takes.find((t) => t.index === i)
    const seconds = LEAD + line.seconds + TAIL
    const moments = cues(scene.steps, line.words), entries = cues(scene.items, line.words)
    const result = {
      ...scene, first: i === 0, from, frames: frames(seconds), voice: line.seconds,
      audio: `voz-${i + 1}.wav`, video: take && `escena-${i + 1}.mp4`,
      events: take?.events ?? scene.steps.flatMap((s, n) => (s.do === 'camera' ? [{ type: 'camera', t: moments[n] }] : [])), start: take?.start,
      // El ratón solo aparece si hace algo.
      pointer: Boolean(take?.events.some((e) => e.type === 'move')),
      still: scene.transition === 'wipe' || scene.continues || film.scenes[i - 1]?.kind === 'title' && film.scenes[i - 1].steps.some((s) => s.do === 'camera'),
      items: scene.items.map((item, n) => ({ ...item, t: entries[n] })),
    }
    delete result.steps
    from += result.frames - frames(OVERLAP)
    return result
  })
  // La última respira antes de fundir a negro.
  const total = scenes.at(-1).from + scenes.at(-1).frames + frames(0.35)
  scenes.at(-1).frames = total - scenes.at(-1).from
  const sounds = []
  const sound = (file, seconds, volume) => sounds.push({ file: file + '.wav', from: Math.round(seconds * FPS), volume })
  scenes.forEach((s, i) => {
    const zero = s.from / FPS + LEAD
    if (i) sound(SOUNDS[s.transition][0], s.from / FPS, SOUNDS[s.transition][1])
    for (const e of s.events) {
      if (e.type === 'click') sound('brick-click-1', zero + e.t, 0.5)
      if (e.type === 'focus' || e.type === 'note') sound('pop-1', zero + e.t, 0.22)
    }
    for (const item of s.items) sound('pop-2', zero + item.t, 0.25)
    if (s.kind === 'end') sound('enchant-shimmer', zero - 0.5, 0.16)
  })
  return { ...film, scenes, sounds, lead: LEAD, overlap: OVERLAP, frames: total, lines: captions(scenes, lines) }
}

/** Subtítulos de una línea, cortados donde se respira. */
export function captions(scenes, lines) {
  return lines.flatMap((line, i) => {
    const zero = scenes[i].from / FPS + LEAD
    const groups = [[]]
    for (const [n, word] of line.words.entries()) {
      const left = line.words.slice(n).map((w) => w.text).join(' ').length
      const text = groups.at(-1).map((w) => w.text).join(' ')
      if (text.length + word.text.length > 58 || (/[.:;?!…]$/.test(text) && left > 8) || (/,$/.test(text) && text.length > 26 && left > 24)) groups.push([])
      groups.at(-1).push(word)
    }
    // Una palabra suelta al final se une a la línea anterior.
    if (groups.length > 1 && groups.at(-1).length === 1 && groups.at(-2).map((w) => w.text).join(' ').length < 52) groups.at(-2).push(...groups.pop())
    return groups.map((words, g) => ({
      start: zero + words[0].start,
      end: zero + (groups[g + 1] ? groups[g + 1][0].start - 0.02 : words.at(-1).end + 0.35),
      words: words.map((w) => ({ text: w.text, start: zero + w.start })),
    }))
  })
}
const stamp = (s) => new Date(Math.max(0, s) * 1000).toISOString().slice(11, 23).replace('.', ',')
export const srt = (list) => list.map((l, i) => `${i + 1}\n${stamp(l.start)} --> ${stamp(l.end)}\n${l.words.map((w) => w.text).join(' ')}\n`).join('\n')

/** Reúne tomas, voz, música y sonidos en la carpeta que sirve el montaje. */
export async function assemble({ film, lines, takes, voice, folder, music = true, signal }) {
  const props = plan(film, lines, takes)
  const assets = join(folder, 'montaje')
  await rm(assets, { recursive: true, force: true })
  await mkdir(assets, { recursive: true })
  const seconds = props.frames / FPS
  await Promise.all([
    ...takes.map((t) => copyFile(t.video, join(assets, `escena-${t.index + 1}.mp4`))),
    ...lines.map((_, i) => copyFile(join(voice, `L${i}.wav`), join(assets, `voz-${i + 1}.wav`))),
    ...[...new Set(props.sounds.map((s) => s.file))].map((f) => copyFile(join(import.meta.dirname, 'sounds', f), join(assets, f))),
    sharp({ create: { width: 512, height: 512, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 46 } } }).greyscale().png().toFile(join(assets, 'grain.png')),
    music && compose(film, props.scenes.map((s) => s.from / FPS), seconds, assets, signal),
  ])
  if (music) props.music = 'music.wav'
  return { props, assets, seconds }
}

async function open(assets, props) {
  await ensureBrowser()
  const serveUrl = await bundle({ entryPoint: join(import.meta.dirname, 'studio/index.jsx'), publicDir: assets, onProgress: () => {} })
  const composition = await selectComposition({ serveUrl, id: 'film', inputProps: { props } })
  return { serveUrl, composition, inputProps: { props }, chromiumOptions: { gl: 'angle' } }
}

export async function stills({ props, assets, times, folder }) {
  const studio = await open(assets, props)
  const files = []
  await mkdir(folder, { recursive: true })
  await Promise.all(times.map(async (t, i) => {
    const output = join(folder, `cuadro-${String(i + 1).padStart(2, '0')}.jpg`)
    await renderStill({ ...studio, frame: Math.min(props.frames - 1, Math.round(t * FPS)), output, imageFormat: 'jpeg', jpegQuality: 88, scale: 0.5, timeoutInMilliseconds: 90000 })
    files[i] = output
  }))
  await rm(studio.serveUrl, { recursive: true, force: true })
  return files
}

export async function render({ props, assets, output, progress = () => {}, signal }) {
  const studio = await open(assets, props)
  const raw = join(assets, '../sin-volumen.mp4')
  await mkdir(resolve(output, '..'), { recursive: true })
  let cancel
  await renderMedia({
    ...studio, codec: 'h264', crf: 17, x264Preset: 'medium', pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 95, audioCodec: 'aac', audioBitrate: '256k', outputLocation: raw,
    // La mitad del equipo: se puede seguir trabajando mientras monta.
    concurrency: Math.max(2, Math.floor(availableParallelism() / 2)), timeoutInMilliseconds: 90000, onProgress: ({ progress: p }) => progress(p),
    cancelSignal: (stop) => { cancel = stop; signal?.addEventListener('abort', stop) },
  }).finally(() => cancel && signal?.removeEventListener('abort', cancel))
  await rm(studio.serveUrl, { recursive: true, force: true })
  await loud(raw, output, signal)
  await writeFile(output.replace(/\.mp4$/, '.srt'), srt(props.lines))
  const { size } = await stat(output)
  if (size > 100 * 1024 * 1024) throw Error('El vídeo pasa de 100 MB y el panel no lo admite')
  return { output, megabytes: Math.round(size / 1048576 * 10) / 10 }
}

/** Volumen de emisión en internet (−16 LUFS), medido antes para no aplastar la voz. */
async function loud(input, output, signal) {
  const goal = 'I=-16:TP=-1.5:LRA=9'
  const report = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', input, '-af', `loudnorm=${goal}:print_format=json`, '-f', 'null', '-'], { signal, both: true })
  const m = JSON.parse(report.slice(report.lastIndexOf('{'), report.lastIndexOf('}') + 1))
  await run('ffmpeg', ['-v', 'error', '-y', '-i', input, '-c:v', 'copy', '-af', `loudnorm=${goal}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output], { signal })
}
