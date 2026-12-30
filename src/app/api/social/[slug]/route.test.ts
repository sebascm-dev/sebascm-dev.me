// @vitest-environment node
import { expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { GET } from './route'
import { projectMetadata } from '@/lib/project-metadata'

const { query, read } = vi.hoisted(() => ({ query: vi.fn(), read: vi.fn() }))
vi.mock('@/lib/project-queries', () => ({ getPublishedProjectBySlug: query }))
vi.mock('@/lib/r2', () => ({ getObject: read }))

const params = Promise.resolve({ slug: 'agenda' })
const request = new Request('https://example.com/api/social/agenda')
const project = { title: 'Agenda', description: 'Reservas online', coverKey: 'portada.webp' }

it('no sirve portadas de proyectos sin publicar', async () => {
  query.mockResolvedValueOnce(null)
  expect((await GET(request, { params })).status).toBe(404)
  expect(read).not.toHaveBeenCalled()
})

it('usa la tarjeta general cuando falta la portada', async () => {
  query.mockResolvedValue({ ...project, coverKey: null })
  const metadata = await projectMetadata({ params })
  expect(metadata.openGraph?.images).toMatchObject([{ url: new URL('/portfolio-social.jpg?v=3', String(metadata.openGraph?.url)) }])
  const fallback = await GET(request, { params })
  expect(await sharp(await fallback.arrayBuffer()).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
})

it('convierte la portada a JPEG y cambia la URL social al sustituirla', async () => {
  query.mockResolvedValue(project)
  const cover = sharp({ create: { width: 640, height: 360, channels: 3, background: 'white' } })
  read.mockResolvedValueOnce({ body: await cover.webp().toBuffer() })
  const metadata = await projectMetadata({ params })
  expect(metadata.description).toBe(project.description)
  expect(String(metadata.openGraph?.url)).toMatch(/\/proyectos\/agenda$/)
  const response = await GET(request, { params })
  expect(response.headers.get('content-type')).toBe('image/jpeg')
  const image = sharp(await response.arrayBuffer())
  expect(await image.metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
  // Una portada 16:9 blanca debe llegar hasta ambos bordes sin bandas.
  expect((await image.stats()).channels.every(channel => channel.min > 250)).toBe(true)
  query.mockResolvedValueOnce({ ...project, coverKey: 'nueva.webp' })
  const next = await projectMetadata({ params })
  expect(next.openGraph?.images).not.toEqual(metadata.openGraph?.images)
})
