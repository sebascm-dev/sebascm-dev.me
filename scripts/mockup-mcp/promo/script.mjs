// El guion del promo (promo.json). Todo se mide en golpes de música, y se valida antes de rodar.
import { readFile } from 'node:fs/promises'
import { z } from 'zod'

const name = z.string().regex(/^[a-z0-9-]{2,24}$/, 'usa minúsculas, números y guiones')
const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
const selector = z.string().min(1).max(300)
const target = z.union([selector, point, z.array(selector).min(1).max(4)])
const text = z.string().max(64).describe('Entre 2 y 6 palabras. Con *asteriscos* va en el color de la marca')
const device = z.enum(['móvil', 'ordenador']).default('móvil')
const beats = (min, max, usual) => z.number().min(min).max(max).default(usual)
export const ANGLES = { frente: [3, -7, 0], izquierda: [14, 27, -7], derecha: [14, -27, 7], picado: [40, 0, -18], mesa: [46, 0, 30], contrapicado: [-16, 22, 6] }
export const GROUNDS = ['claro', 'suave', 'vivo', 'oscuro']

const ready = z.strictObject({ do: z.enum(['tap', 'type', 'press', 'scroll', 'open']), target: target.optional(), value: z.string().max(200).optional() })
const step = z.strictObject({
  do: z.enum(['look', 'tap', 'drag', 'type', 'press', 'scroll', 'lift']).default('look'),
  target: target.optional(),
  to: target.optional().describe('Dónde acaba drag'),
  value: z.string().max(200).optional().describe('Texto de type, tecla de press o píxeles de scroll'),
  beats: beats(1, 12, 3),
  act: z.number().min(0).max(8).optional().describe('Golpe del paso en el que ocurre el gesto'),
  text: text.optional(),
  focus: target.optional().describe('Lo que encuadra la cámara, si no es target'),
  then: target.optional().describe('Lo que encuadra la cámara después del gesto: el resultado'),
  angle: z.enum(Object.keys(ANGLES)).optional(),
  zoom: z.number().min(0.6).max(3.4).optional(),
  keep: z.number().min(0.2).max(1).optional().describe('En lift, parte de la pieza que se enseña, contada desde arriba'),
  save: name.optional().describe('Guarda esta pantalla, o la pieza de lift, para usarla en otra escena'),
})
const base = {
  say: z.string().min(4).max(220).optional(),
  ground: z.enum(GROUNDS).optional(),
}
const shot = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('hook'), ...base, beats: beats(4, 16, 8), lines: z.array(text).min(1).max(4), pieces: z.array(name).max(8).default([]) }),
  z.strictObject({ kind: z.literal('pains'), ...base, beats: beats(4, 12, 6), text: text.optional(), items: z.array(z.strictObject({ icon: z.string().regex(/^[A-Z]\w+$/), text: z.string().max(20) })).min(2).max(4) }),
  z.strictObject({ kind: z.literal('reveal'), ...base, device, beats: beats(6, 14, 8), screen: name, text: text.optional() }),
  z.strictObject({ kind: z.literal('use'), ...base, device, path: z.string().startsWith('/').max(200).optional(), start: z.array(ready).max(12).default([]), side: z.enum(['izquierda', 'derecha', 'centro']).optional().describe('Lado del texto'), steps: z.array(step).min(1).max(8) }),
  z.strictObject({ kind: z.literal('word'), ...base, device, each: beats(2, 8, 4), words: z.array(z.strictObject({ word: z.string().min(2).max(12), screen: name })).min(1).max(4) }),
  z.strictObject({ kind: z.literal('trio'), ...base, device, beats: beats(4, 12, 6), screens: z.array(name).length(3), text: text.optional() }),
  z.strictObject({ kind: z.literal('wall'), ...base, device, beats: beats(4, 12, 8), screens: z.array(name).min(3).max(10), text: text.optional() }),
  z.strictObject({ kind: z.literal('cloud'), ...base, beats: beats(4, 12, 6), pieces: z.array(name).min(3).max(10), lines: z.array(text).min(1).max(3) }),
  z.strictObject({ kind: z.literal('beats'), ...base, each: beats(1, 4, 2), words: z.array(z.string().min(2).max(16)).min(2).max(5) }),
  z.strictObject({ kind: z.literal('end'), ...base, device, screens: z.array(name).max(2).default([]), beats: beats(6, 16, 8), text, call: z.string().max(40).optional() }),
])
const hex = z.string().regex(/^#[\da-f]{6}$/i)
export const Promo = z.strictObject({
  title: z.string().min(2).max(60),
  // Obliga a pensar qué se vende antes de mover una cámara. No sale en pantalla.
  idea: z.strictObject({
    para: z.string().min(8).max(160).describe('Quién la usa y en qué momento'),
    dolor: z.string().min(8).max(160).describe('Qué le fastidia hoy, sin la app'),
    promesa: z.string().min(8).max(120).describe('Qué cambia, en una frase'),
    momento: z.string().min(8).max(160).describe('La pantalla que nadie más tiene y por qué se recuerda'),
    acciones: z.array(z.string().min(4).max(90)).min(2).max(4),
    fuera: z.string().min(4).max(240).describe('Qué no se enseña y por qué'),
  }),
  bpm: z.number().min(96).max(140).default(120),
  music: z.enum(['impulso', 'brillo', 'noche']).default('impulso'),
  voice: z.enum(['canal', 'libre', 'no']).default('canal'),
  pace: z.number().min(130).max(200).default(185),
  theme: z.strictObject({ accent: hex, deep: hex, soft: hex, paper: hex.default('#f5f8fb'), ink: hex.default('#0b1220') }),
  brand: z.strictObject({ name: z.string().min(2).max(32), icon: z.strictObject({ path: z.string().startsWith('/'), target: selector, device }).optional(), tile: hex.optional().describe('Color de la ficha que lleva el icono'), url: z.string().max(60).optional() }),
  hide: z.array(z.string().max(120)).max(12).default([]),
  screens: z.record(name, z.strictObject({ device, path: z.string().startsWith('/').max(200), start: z.array(ready).max(12).default([]), pieces: z.record(name, target).default({}) })).default({}),
  shots: z.array(shot).min(4).max(18),
})

export const PHONED = ['reveal', 'use', 'word', 'trio', 'wall', 'end']
/** Golpes que dura cada escena y cuándo empieza. */
export function clock(film) {
  const beat = 3600 / film.bpm
  const frame = (beats) => Math.round(beats * beat)
  let at = 0
  const shots = film.shots.map((shot, index) => {
    const length = shot.kind === 'use' ? shot.steps.reduce((n, s) => n + s.beats, 0) : shot.each ? shot.each * shot.words.length : shot.beats
    const begin = at
    at += length
    const made = { ...shot, index, beats: length, begin, from: frame(begin), frames: frame(at) - frame(begin) }
    if (shot.kind === 'use') {
      let b = begin
      made.steps = shot.steps.map((s) => {
        const from = frame(b), act = s.act ?? { tap: Math.min(1.25, s.beats / 2), type: 1, press: 1, drag: 1, scroll: 0.5 }[s.do] ?? 0
        b += s.beats
        return { ...s, from: from - made.from, act: Math.min(frame(act), frame(b) - from - 4), frames: frame(b) - from }
      })
    }
    return made
  })
  return { beat, frame, shots, frames: frame(at), seconds: frame(at) / 60 }
}

/** Lo que distingue un promo de una demo. No bloquea: se devuelve para que quien monta lo corrija. */
export function taste(film) {
  const { shots, seconds } = clock(film), notes = []
  const say = (n) => notes.push(n)
  if (seconds < 20 || seconds > 52) say(`Dura ${seconds.toFixed(0)} s. Lo suyo son entre 22 y 50.`)
  const reveal = shots.find((s) => s.kind === 'reveal')
  if (!reveal) say('Falta reveal: la app no se presenta.')
  else if (reveal.from / 60 > 10) say(`La app tarda ${(reveal.from / 60).toFixed(0)} s en salir. Antes de 8 s.`)
  if (!['hook', 'pains'].includes(shots[0].kind)) say('Empieza por hook: la primera frase decide si se sigue mirando.')
  if (shots.at(-1).kind !== 'end') say('Cierra con end.')
  const uses = shots.filter((s) => s.kind === 'use')
  if (!uses.length) say('Sin ninguna escena use no se ve la app funcionando.')
  if (!uses.some((s) => s.steps.some((p) => p.do === 'lift'))) say('Saca al menos una pieza con lift: es lo que hace grande a la interfaz.')
  if (!shots.some((s) => ['wall', 'trio', 'cloud', 'word'].includes(s.kind))) say('Falta una escena de conjunto: wall, trio, cloud o word.')
  if (new Set(shots.map((s) => s.ground ?? 'claro')).size < 3) say('Cambia más de fondo: al menos tres distintos.')
  const long = shots.flatMap((s) => (s.steps ?? []).filter((p) => p.frames / 60 > 3).map(() => s.index + 1))
  if (long.length) say(`Hay pasos de más de 3 s en las escenas ${[...new Set(long)].join(', ')}: pártelos o acórtalos.`)
  for (const s of shots) for (const t of [s.text, ...(s.lines ?? []), ...(s.steps ?? []).map((p) => p.text)].filter(Boolean)) if (t.split(' ').length > 6) say(`«${t}» es largo para leerlo de un golpe.`)
  return notes
}

export async function readPromo(path) {
  const raw = await readFile(path, 'utf8').catch(() => { throw Error('No hay guion todavía. Escribe ' + path + ' siguiendo film_guide.') })
  const parsed = Promo.safeParse(JSON.parse(raw))
  if (!parsed.success) throw Error('Guion no válido: ' + parsed.error.issues.slice(0, 8).map((i) => i.path.join('.') + ' · ' + i.message).join(' | '))
  const film = parsed.data
  const screens = new Map(Object.entries(film.screens).map(([k, v]) => [k, v.device])), pieces = new Set(Object.values(film.screens).flatMap((s) => Object.keys(s.pieces)))
  for (const s of film.shots) for (const p of s.steps ?? []) {
    if (!p.save) continue
    if (p.do === 'lift') pieces.add(p.save)
    else screens.set(p.save, s.device)
  }
  let open
  film.shots.forEach((s, i) => {
    const place = `Escena ${i + 1} (${s.kind}): `
    for (const n of [s.screen, ...(s.screens ?? []), ...(s.kind === 'word' ? s.words.map((w) => w.screen) : [])].filter(Boolean)) {
      if (!screens.has(n)) throw Error(`${place}no existe la pantalla «${n}». Hay: ${[...screens.keys()].join(', ')}.`)
      if (screens.get(n) !== s.device) throw Error(`${place}«${n}» es de ${screens.get(n)}.`)
    }
    for (const n of s.pieces ?? []) if (!pieces.has(n)) throw Error(`${place}no existe la pieza «${n}». Hay: ${[...pieces].join(', ')}.`)
    if (s.kind !== 'use') return
    if (!s.path && open !== s.device) throw Error(place + 'indica path: no hay ninguna pantalla abierta antes.')
    open = s.device
    s.steps.forEach((p, n) => {
      if (['tap', 'lift'].includes(p.do) && !p.target) throw Error(`${place}el paso ${n + 1} (${p.do}) necesita target.`)
      if (p.do === 'drag' && !(p.target && p.to)) throw Error(`${place}el paso ${n + 1} (drag) necesita target y to.`)
      if (['type', 'press'].includes(p.do) && !p.value) throw Error(`${place}el paso ${n + 1} (${p.do}) necesita value.`)
    })
  })
  return film
}
