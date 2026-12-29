// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'

const read = vi.fn()
const getObject = vi.fn()
vi.mock('@/lib/project-queries', () => ({ getPublishedProjectBySlug: read }))
vi.mock('@/lib/auth', () => ({ getAdminUser: async () => null }))
vi.mock('@/lib/db', () => ({ db: {} }))
vi.mock('@/lib/r2', () => ({ getObject }))

const { GET } = await import('./route')
const params = { params: Promise.resolve({ slug: 'proyecto', id: '1' }) }
beforeEach(() => {
  read.mockReset()
  getObject.mockReset()
})

it('sirve rangos de un vídeo publicado sin pedir el archivo entero', async () => {
  read.mockResolvedValue({ images: [{ id: 1, kind: 'video', key: 'demos/1/video.mp4' }] })
  getObject.mockResolvedValue({ body: new Response('ab').body, contentType: 'video/mp4', contentLength: 2, contentRange: 'bytes 0-1/40' })
  const response = await GET(new Request('https://example.test', { headers: { Range: 'bytes=0-1' } }), params)
  expect(getObject).toHaveBeenCalledWith('demos/1/video.mp4', 'bytes=0-1')
  expect(response.status).toBe(206)
  expect(response.headers.get('Content-Range')).toBe('bytes 0-1/40')
})

it('no revela archivos de proyectos sin publicar ni otros adjuntos', async () => {
  expect((await GET(new Request('https://example.test'), params)).status).toBe(404)
  read.mockResolvedValue({ images: [{ id: 1, kind: 'content', key: 'captura.webp' }] })
  expect((await GET(new Request('https://example.test'), params)).status).toBe(404)
  expect(getObject).not.toHaveBeenCalled()
})
