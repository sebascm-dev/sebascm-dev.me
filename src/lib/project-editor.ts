import { projectGallery, projectSummary, publicCopy, publicProjectLink, type GalleryItem } from './public-project'
import { findLeaks } from './ai/privacy'
import type { Shot } from './ai/project-story'

export type Feature = { text: string; imageId?: number }
export type Asset = { id: number; kind: string; key: string; url: string }
export type Guide = {
  shots: Shot[]
  mockups: string[]
  beats: string[]
  sources: string[]
  generatedAt?: string
  category?: string
}
export interface Edition {
  version: 2
  challenge: string
  solution: string
  features: Feature[]
  // Solo aparecen en la ficha los ID revisados, en este orden.
  album: { id: number; caption: string }[]
  showRepo: boolean
  guide: Guide
  locks: string[]
  original?: string
}
export type ProjectInput = {
  slug: string
  title: string
  description?: string | null
  content?: string | null
  status?: string | null
  periodStart?: string | null
  periodEnd?: string | null
  techStack?: string[] | null
  highlights?: string[] | null
  features?: string[] | null
  liveUrl?: string | null
  repoUrl?: string | null
  coverUrl?: string | null
  images?: Asset[]
}

export const emptyGuide = (): Guide => ({ shots: [], mockups: [], beats: [], sources: [] })
export const badMedia = (text: string) =>
  /(?:^|[\s/_(-])(?:admin\w*|back[ -]?office|dashboard|panel interno|intranet|staff|gestión de usuarios|historia clínica)(?:$|[\s/_.?)-])/i.test(
    text,
  ) || !!findLeaks(text).length
export const safeLabel = (text: string) => (badMedia(text) ? '' : publicCopy(text, 80))
export function safeShot(shot: Shot) {
  return !badMedia([shot.caption, shot.screen, shot.prepare].join(' '))
}

// Los planes antiguos pedían aislar el formulario y eliminaban media portada.
export function frameGuide(guide: Guide): Guide {
  return {
    ...guide,
    shots: guide.shots.map((shot) => {
      if (shot.device !== 'ordenador') return shot
      if (!safeShot(shot) ||
        !/\b(login|sign[- ]?in|iniciar? sesi[oó]n|inicio de sesi[oó]n|acceso al portal)\b/i.test(shot.caption + ' ' + shot.screen)) {
        const normalize = (text: string) => text.replace(/\b(?:1440\s*[x×]\s*900|1024\s*[x×]\s*660)\b/gi, '1600 × 900')
        return { ...shot, screen: normalize(shot.screen), prepare: normalize(shot.prepare) }
      }
      return {
        ...shot,
        screen: 'Abre la pantalla de acceso sin iniciar sesión. Conserva la foto, el logotipo público y el formulario en su posición original.',
        prepare: 'Captura toda la ventana de 1600 × 900 (16:9) con los campos vacíos, sin recortes ni ampliaciones.',
        avoid: 'correos, credenciales, cuentas personales, autocompletado, URL y pestañas del navegador.',
      }
    }),
  }
}

export function parseEdition(value?: string | null): Edition | null {
  if (!value?.startsWith('{')) return null
  try {
    const data: Edition = JSON.parse(value)
    if (
      data.version !== 2 ||
      typeof data.challenge !== 'string' ||
      typeof data.solution !== 'string' ||
      typeof data.showRepo !== 'boolean' ||
      !Array.isArray(data.album) ||
      !Array.isArray(data.features) ||
      !data.album.every((a) => Number.isSafeInteger(a.id) && typeof a.caption === 'string') ||
      !data.features.every(
        (f) => typeof f.text === 'string' && (f.imageId == null || Number.isSafeInteger(f.imageId)),
      ) ||
      ![data.guide.mockups, data.guide.beats, data.guide.sources, data.locks].every(
        (list) => Array.isArray(list) && list.every((v) => typeof v === 'string'),
      ) ||
      !Array.isArray(data.guide.shots) ||
      !data.guide.shots.every((s) =>
        [s.caption, s.screen, s.prepare, s.avoid, s.device].every((v) => typeof v === 'string'),
      )
    )
      return null
    return data
  } catch {
    return null
  }
}

// Material antiguo comprobado visualmente. El editor sustituye esta selección al guardar.
const reviewed = new Set([
  'proyectos/portal-de-fisioterapia/content-1798248559896-mockup-2026-12-26-022912.webp',
  'proyectos/portal-de-fisioterapia/content-1798248635706-mockup-2026-12-26-023028.webp',
])
export function introduction(p: ProjectInput) {
  const full = p.description ?? ''
  if (!p.content || p.content.startsWith('{') || !p.content.includes('###')) return full
  const first = full.split(/(?<=[.!?])\s+/)[0]
  return first.length >= 65 ? first : full
}

export function editionFor(p: ProjectInput): Edition {
  const saved = parseEdition(p.content)
  if (saved) return { ...saved, guide: frameGuide(saved.guide) }
  const images = (p.images ?? []).filter((i) => reviewed.has(i.key))
  const captions = projectGallery(
    null,
    null,
    images.map((i) => i.url),
    p.content,
  )
  const album = images.map((i, index) => ({ id: i.id, caption: captions[index]?.label ?? '' }))
  const features = (p.highlights?.length ? p.highlights : (p.features ?? []))
    .slice(0, 5)
    .map((text) => ({ text, imageId: suggestImage(text, album) }))
  return {
    version: 2,
    ...projectSummary(p.content),
    features,
    album,
    showRepo: true,
    guide: emptyGuide(),
    locks: [],
    original: p.content ?? undefined,
  }
}

export function suggestImage(text: string, album: Edition['album']) {
  const words = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/\W+/)
      .filter(
        (w) =>
          w.length >= 5 &&
          !['desde', 'sobre', 'entre', 'segun', 'cuando', 'tiene', 'puede', 'todos', 'todas', 'antes'].includes(w),
      )
      .map((w) => w.slice(0, 5))
  const keys = new Set(words(text))
  const best = album
    .map((a) => ({ id: a.id, n: words(a.caption).filter((w) => keys.has(w)).length }))
    .sort((a, b) => b.n - a.n)[0]
  if (best?.n) return best.id
  if (/disponibilidad|reserva/i.test(text))
    return album.find((a) => /horas? libres|días disponibles|disponibilidad/i.test(a.caption))?.id
}

export function monthLabel(value?: string | null) {
  const normal = value?.replace(/^(\d{2})-(\d{4})$/, '$2-$1')
  if (!normal || !/^\d{4}-(0[1-9]|1[012])$/.test(normal)) return ''
  return new Intl.DateTimeFormat('es-ES', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(normal + '-01T00:00:00Z'),
  )
}

export function projectView(p: ProjectInput, edition: Edition, verifiedRepo: boolean, videoUrl?: string) {
  const media: GalleryItem[] = []
  if (p.coverUrl) media.push({ kind: 'image', src: p.coverUrl, label: 'Portada' })
  const video = p.images?.find((i) => i.kind === 'video')
  if (video)
    media.push({
      kind: 'video',
      src: videoUrl || '/api/project-video/' + p.slug + '/' + video.id,
      label: 'Vídeo de presentación',
    })
  const indexes = new Map<number, number>()
  for (const { id, caption } of edition.album) {
    const asset = p.images?.find((i) => i.id === id && ['mockup', 'content'].includes(i.kind))
    if (
      !asset ||
      badMedia(asset.key.replace(/\d{6,}/g, '')) ||
      indexes.has(id) ||
      badMedia(caption)
    )
      continue
    const existing = media.findIndex((m) => m.src === asset.url)
    if (existing >= 0) {
      indexes.set(id, existing)
      continue
    }
    indexes.set(id, media.length)
    media.push({ kind: 'image', src: asset.url, label: safeLabel(caption) || 'Captura ' + indexes.size })
  }
  const features = edition.features
    .map((f) => ({ text: safeLabel(f.text), index: f.imageId ? indexes.get(f.imageId) : undefined }))
    .filter((f) => f.text)
    .slice(0, 5)
  const start = monthLabel(p.periodStart)
  const end = p.status === 'En desarrollo' ? 'Actualidad' : monthLabel(p.periodEnd)
  return {
    title: publicCopy(p.title, 80) || 'Proyecto',
    media,
    features,
    description: publicCopy(introduction(p), 210),
    status: publicCopy(p.status, 32),
    period: start ? [start, end].filter(Boolean).join(' – ') : '',
    challenge: publicCopy(edition.challenge, 215),
    solution: publicCopy(edition.solution, 275),
    stack: (p.techStack ?? []).map(safeLabel).filter(Boolean).slice(0, 6),
    live: publicProjectLink(p.liveUrl),
    repo: verifiedRepo && edition.showRepo ? publicProjectLink(p.repoUrl) : undefined,
  }
}
export type ProjectView = ReturnType<typeof projectView>

function instructionShot(beat: string | undefined, shots: Guide['shots']) {
  if (!beat) return
  const match = suggestImage(
    beat,
    shots.map((s, i) => ({ id: i, caption: s.caption + ' ' + s.screen })),
  )
  if (match !== undefined) return shots[match]
}

export function filmPrompt(title: string, description: string, guide: Guide) {
  const shots = guide.shots.filter(safeShot)
  const beats = guide.beats.filter((b) => !badMedia(b))
  const count = Math.max(3, Math.min(6, beats.length || shots.length))
  const seconds = 45 / count
  const scenes = Array.from({ length: count }, (_, i) => {
    const shot = instructionShot(beats[i], shots) ?? shots[i]
    const [instruction, voice] = (beats[i] ?? '').split('|').map((value) => value.trim())
    const action =
      instruction ||
      shot?.screen ||
      (i === count - 1
        ? 'Cierra con el resultado visible y el nombre del producto.'
        : 'Muestra un detalle de la vista anterior sin inventar interacciones.')
    return [
      i * seconds +
        '–' +
        (i + 1) * seconds +
        ' s · ' +
        (shot ? shot.caption + ' (' + shot.device + ')' : 'Plano ' + (i + 1)),
      'Acción y montaje · ' + action,
      shot && 'Material · ' + shot.screen + '. ' + shot.prepare,
      shot && !findLeaks(shot.avoid).length && 'Antes de grabar, oculta ' + shot.avoid,
      'Locución · ' + (voice || (i === 0 ? publicCopy(description, 195) : shot?.caption || publicCopy(title, 80))),
    ]
      .filter(Boolean)
      .join('\n')
  })
  return [
    'Crea y entrega el vídeo final de «' +
      publicCopy(title, 80) +
      '» a partir de las capturas y grabaciones aprobadas que adjunto. Duración ' +
      count * seconds +
      ' segundos. Si falta material, enuméralo antes de editar. No inventes pantallas, funciones ni resultados.',
    'Usa únicamente vistas públicas con datos ficticios. Excluye administración, perfiles reales, datos clínicos, dominios internos, credenciales, correos, notificaciones y pestañas. Si aparece algo sensible en imagen o audio, descarta el plano y pide reemplazo.',
    ...scenes,
    'Graba o sintetiza voz en off natural en español de España. Adapta la locución propuesta a frases habladas, sin leer instrucciones. Sincroniza subtítulos, pausas, clics y acciones. En escritorio anima el cursor con aceleración suave hasta el centro del control real y un pulso discreto al pulsar. En móvil usa un toque. No pulses controles que no aparezcan en el material.',
    'Mantén la interfaz legible. Usa zoom suave, cortes por continuidad y gráficos en movimiento solo para subrayar una decisión. Sin transiciones de plantilla. Música instrumental con licencia a bajo volumen, voz clara y sin saturación.',
    'Entrega MP4 H.264, audio AAC, 1920 × 1080 a 30 fps, menos de 100 MB, optimizado para web, subtítulos SRT y fuentes editables. Comprueba el render completo. Si no puedes renderizar o generar audio en tu entorno, indica qué falta y entrega el proyecto y los comandos para exportar.',
  ].join('\n\n')
}
