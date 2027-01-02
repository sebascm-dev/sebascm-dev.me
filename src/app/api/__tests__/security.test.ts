import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { photoProblem } from '@/lib/profile-files'

const { getObject, execute, purgeInbox, purgeVideoParts, refreshGithubSnapshots, revalidateTag } = vi.hoisted(() => ({
  getObject: vi.fn(),
  execute: vi.fn(async () => ({})),
  purgeInbox: vi.fn(async () => {}),
  purgeVideoParts: vi.fn(async () => {}),
  refreshGithubSnapshots: vi.fn(async () => {}),
  revalidateTag: vi.fn(),
}))

vi.mock('@/lib/r2', () => ({ getObject, purgeVideoParts }))
vi.mock('@/lib/db', () => ({ db: { execute } }))
vi.mock('@/lib/remote-inbox', () => ({ purgeInbox }))
vi.mock('@/lib/github/snapshot', () => ({ refreshGithubSnapshots }))
vi.mock('next/cache', () => ({ revalidateTag }))

import { GET as getImage } from '../images/[...path]/route'
import { GET as getKeepalive } from '../cron/keepalive/route'

describe('seguridad de subida de avatar y /api/images', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getObject.mockResolvedValue({
      body: new Uint8Array([1, 2, 3]),
      contentType: 'image/webp',
      contentLength: 3,
    })
  })

  it('rechaza SVG en photoProblem y acepta formatos raster seguros', () => {
    expect(photoProblem({ type: 'image/svg+xml', size: 512 })).toBeTruthy()
    expect(photoProblem({ type: 'image/webp', size: 512 })).toBe('')
    expect(photoProblem({ type: 'image/png', size: 512 })).toBe('')
    expect(photoProblem({ type: 'image/jpeg', size: 512 })).toBe('')
    expect(photoProblem({ type: 'image/avif', size: 512 })).toBe('')
  })

  it('bloquea rutas sensibles (cv/, demos/, ..) y añade cabeceras seguras en /api/images', async () => {
    for (const segments of [['cv', '123-cv.pdf'], ['demos', '1', 'video.mp4'], ['proyectos', '..', 'secret']]) {
      const res = await getImage(new Request('https://example.com'), { params: Promise.resolve({ path: segments }) })
      expect(res.status).toBe(404)
    }

    const ok = await getImage(new Request('https://example.com'), {
      params: Promise.resolve({ path: ['proyectos', 'demo', 'cover.webp'] }),
    })
    expect(ok.status).toBe(200)
    expect(ok.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(ok.headers.get('Content-Security-Policy')).toContain('sandbox')
  })
})

describe('autenticación fail-closed e invalidación de caché en /api/cron/keepalive', () => {
  const prevSecret = process.env.CRON_SECRET

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.CRON_SECRET
    else process.env.CRON_SECRET = prevSecret
  })

  it('rechaza peticiones si CRON_SECRET no está configurado', async () => {
    delete process.env.CRON_SECRET
    const res = await getKeepalive(new Request('https://example.com/api/cron/keepalive'))
    expect(res.status).toBe(500)
    expect(execute).not.toHaveBeenCalled()
  })

  it('rechaza credenciales incorrectas con 401 y revalida la etiqueta github al completarse', async () => {
    process.env.CRON_SECRET = 'secreto-cron'
    const bad = await getKeepalive(new Request('https://example.com/api/cron/keepalive'))
    expect(bad.status).toBe(401)

    const ok = await getKeepalive(
      new Request('https://example.com/api/cron/keepalive', {
        headers: { authorization: 'Bearer secreto-cron' },
      })
    )
    expect(ok.status).toBe(200)
    expect(refreshGithubSnapshots).toHaveBeenCalledOnce()
    expect(revalidateTag).toHaveBeenCalledWith('github', 'max')
  })
})
