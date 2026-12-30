// El guion del vídeo (film.json): lo escribe el agente y se valida aquí antes de gastar tiempo en grabar.
import { readFile } from 'node:fs/promises'
import { z } from 'zod'

const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
const selector = z.string().min(1).max(300)
const target = z.union([selector, point, z.array(selector).min(1).max(5)])

const step = z.strictObject({
  at: z.union([z.string().min(1).max(40), z.number().min(0).max(60)]).default(0)
    .describe('Palabra de la locución en la que ocurre, o segundos desde que empieza a hablar'),
  do: z.enum(['move', 'click', 'type', 'press', 'scroll', 'open', 'wait', 'camera', 'focus', 'note']),
  target: target.optional(),
  value: z.string().max(300).optional().describe('Texto de type, tecla de press, ruta de open o píxeles de scroll'),
  text: z.string().max(90).optional().describe('Etiqueta de focus o segunda línea de note'),
  title: z.string().max(42).optional(),
  zoom: z.number().min(1).max(2.6).optional(),
  seconds: z.number().min(0.05).max(12).optional(),
  before: z.number().min(0).max(2).optional().describe('Adelanto sobre la palabra. 0.35 s si no se indica'),
})

const scene = z.strictObject({
  kind: z.enum(['title', 'screen', 'cards', 'end']).default('screen'),
  say: z.string().min(8).max(320),
  device: z.enum(['ordenador', 'móvil']).default('ordenador'),
  path: z.string().startsWith('/').max(200).optional(),
  continues: z.boolean().default(false).describe('Sigue donde acabó la escena anterior, sin recargar'),
  start: z.array(step).max(12).default([]).describe('Preparación que no se graba'),
  steps: z.array(step).max(24).default([]),
  heading: z.string().max(60).optional(),
  text: z.string().max(140).optional(),
  chips: z.array(z.string().max(24)).max(8).default([]),
  items: z.array(z.strictObject({ at: z.union([z.string(), z.number()]), title: z.string().max(40), text: z.string().max(90).optional() })).max(5).default([]),
  transition: z.enum(['glide', 'dive', 'wipe', 'fade']).default('glide'),
})

const hex = z.string().regex(/^#[\da-f]{6}$/i)
export const Film = z.strictObject({
  title: z.string().min(2).max(60),
  voice: z.enum(['libre', 'canal']).default('libre'),
  pace: z.number().min(130).max(190).default(168).describe('Palabras por minuto como mucho'),
  mood: z.enum(['calma', 'ritmo']).default('calma'),
  captions: z.boolean().default(true),
  theme: z.strictObject({ dark: hex, deep: hex, accent: hex, soft: hex }),
  hide: z.array(z.string().max(120)).max(12).default([]).describe('Selectores que no se graban, como un cursor propio'),
  scenes: z.array(scene).min(3).max(16),
})

export async function readFilm(path) {
  const raw = await readFile(path, 'utf8').catch(() => {
    throw Error('No hay guion todavía. Escribe ' + path + ' siguiendo film_guide.')
  })
  const parsed = Film.safeParse(JSON.parse(raw))
  if (!parsed.success)
    throw Error('Guion no válido: ' + parsed.error.issues.slice(0, 8).map((i) => i.path.join('.') + ' · ' + i.message).join(' | '))
  const film = parsed.data
  film.scenes.forEach((s, i) => {
    const place = 'Escena ' + (i + 1) + ': '
    if (s.kind === 'screen' && !s.path && !s.continues) throw Error(place + 'indica path o continues.')
    if (s.continues && film.scenes[i - 1]?.device !== s.device) throw Error(place + 'continues exige el mismo dispositivo que la anterior.')
    if (s.continues && !recorded(film.scenes[i - 1])) throw Error(place + 'la anterior no graba ninguna pantalla.')
    const words = s.say.split(/\s+/).map((text) => ({ text }))
    cues(s.steps, words, place)
    cues(s.items, words, place)
  })
  return film
}
export const recorded = (scene) => Boolean(scene?.path || scene?.continues)

const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
/** Segundo de cada paso. Si una palabra se repite, vale la siguiente a la del paso anterior; «río#2» pide la segunda. */
export function cues(steps, words, place = '') {
  let from = 0
  return steps.map((step) => {
    if (typeof step.at !== 'string') return step.at
    from = wordAt(words, step.at, from, place)
    return Math.max(-0.2, (words[from].start ?? 0) - (step.before ?? 0.35))
  })
}
function wordAt(words, at, from, place) {
  const [word, turn] = at.split('#')
  const hits = words.flatMap((w, i) => (plain(w.text).startsWith(plain(word)) ? [i] : []))
  const index = turn ? hits[Number(turn) - 1] : hits.find((i) => i >= from)
  if (index === undefined) throw Error(`${place}la locución no dice «${at}» en ese punto.`)
  return index
}
