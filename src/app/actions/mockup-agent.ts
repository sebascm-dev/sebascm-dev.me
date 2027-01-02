'use server'

import { getProjectWithImages, uploadReviewedImage } from './projects'
import * as local from '@/lib/mockup-inbox.mjs'
import * as remote from '@/lib/remote-inbox'
import { badMedia, frameGuide, safeShot, safeLabel, type Guide } from '@/lib/project-editor'

const production = process.env.NODE_ENV === 'production'
const { asset, closeJob, discard, gallery, readJob, savedBatch } = production ? remote : local

export type Candidate = {
  accessory?: 'correo' | 'calendario'
  origins?: { commit: string; path: string }[]
  hash: string
  order: number
  caption: string
  kind: 'mockup' | 'content'
}

async function project(id: number) {
  const p = await getProjectWithImages(id)
  if (!p) throw Error('Proyecto no disponible')
  return p
}

export async function startCapture(
  id: number,
  studio: string,
  expectedRepo: string,
  guide: Pick<Guide, 'shots' | 'mockups' | 'beats'>,
) {
  const p = await project(id)
  const match = /^https:\/\/(?:www\.)?github\.com\/([\w-]+\/[\w.-]+?)\/?$/i.exec(p.repoUrl ?? '')
  if (!match || p.repoUrl !== expectedRepo) throw Error('Guarda el repositorio de GitHub en la ficha.')
  const repository = match[1].replace(/\.git$/i, '')
  const shots = frameGuide({ ...guide, beats: [], sources: [] })
    .shots.filter(safeShot)
    .slice(0, 20)
    .map(({ caption, device, screen, prepare, avoid }) => ({
      caption: safeLabel(caption),
      device,
      screen,
      prepare,
      avoid: badMedia(avoid) ? 'Oculta información privada y controles internos' : avoid,
    }))
  const plan = {
    projectId: id,
    repository,
    requireOrigin: true,
    interactive: true,
    title: safeLabel(p.title),
    shots,
    mockups: guide.mockups.filter((m) => !badMedia(m)).slice(0, 12),
    beats: guide.beats.filter((b) => !badMedia(b)).slice(0, 8),
    existing: p.images.filter((i) => i.kind !== 'video').length,
  }
  if (!shots.length) throw Error('El plan necesita al menos una captura segura.')
  if (production) return remote.beginJob(plan, expectedRepo)
  await local.purgeExpired()
  return local.beginJob({ ...plan, studio })
}

async function check(id: number, token: string) {
  await project(id)
  const job = await readJob(token)
  if (job.projectId !== id) throw Error('Sesión de otro proyecto')
  return job
}

export async function candidates(id: number, token: string): Promise<Candidate[]> {
  const job = await check(id, token)
  const rows = await gallery(token)
  if (job.requireOrigin) return rows.filter((row) => row.origins?.length)
  return rows
}
export async function inspectCandidate(id: number, token: string, hash: string) {
  await check(id, token)
  if (production) return '/api/admin/mockup-preview?project=' + id + '&hash=' + encodeURIComponent(hash)
  return 'data:image/webp;base64,' + (await asset(token, hash)).bytes.toString('base64')
}
export async function acceptCandidate(id: number, token: string, hash: string) {
  const job = await check(id, token)
  const { item, bytes } = await asset(token, hash)
  if (job.requireOrigin && !item.origins?.length) throw Error('Propuesta sin origen verificado')
  const data = new FormData()
  data.set('file', new File([new Uint8Array(bytes)], 'gallery.webp', { type: 'image/webp' }))
  data.set('reviewed', 'true')
  const result = await uploadReviewedImage(id, item.kind, data)
  if (!result.image) throw Error('No se pudo incorporar la imagen')
  await discard(token, hash)
  return { id: result.image.id, caption: safeLabel(item.caption) }
}
export async function rejectCandidate(id: number, token: string, hash: string) {
  await check(id, token)
  await discard(token, hash)
}
export async function endCapture(id: number, token: string) {
  await check(id, token)
  await closeJob(token)
}

export async function preparedBatch(id: number) {
  await project(id)
  return savedBatch(id)
}
