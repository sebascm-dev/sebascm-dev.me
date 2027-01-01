// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest'
import sharp from 'sharp'
import { Pool } from 'pg'
import { GET, POST } from '@/app/api/mockup-agent/route'
import * as inbox from '../remote-inbox'
import { gallery, readJob, stage } from '../../../scripts/mockup-mcp/transport.mjs'

const state = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('../db', () => ({ db: { $client: state } }))
afterEach(() => vi.unstubAllGlobals())

it('rechaza peticiones anónimas y códigos de revisión en la API del agente', async () => {
  for (const method of [GET, POST]) {
    for (const authorization of ['', 'Bearer review_' + 'a'.repeat(64)]) {
      expect((await method(new Request('https://example.test', { headers: { authorization } }))).status).toBe(401)
    }
  }
})

it('admite la pantalla de acceso como origen de una captura y rechaza las demás rutas internas', async () => {
  const shot = { device: 'ordenador', caption: 'Acceso', prepare: '', avoid: '', screen: 'Acceso' }
  const plan = { repository: 'test/demo', title: 'Demo', existing: 0, mockups: [], beats: [], shots: [shot] }
  state.query.mockImplementation(async (sql: string) =>
    sql.includes('INSERT') ? { rowCount: 1 } : { rows: [{ plan, project: 7, deadline: new Date(Date.now() + 60000) }] },
  )
  const bytes = await sharp({ create: { width: 2560, height: 1440, channels: 3, background: '#125588' } })
    .webp()
    .toBuffer()
  const send = async (path: string) => {
    const entry = 'src/app' + path + '/page.tsx'
    const origins = [{ entry, path, device: 'ordenador', commit: 'a'.repeat(40) }]
    const meta = { project: 7, caption: 'Acceso', kind: 'mockup', order: 1, origins }
    const headers = {
      authorization: 'Bearer mcp1_' + 'a'.repeat(64),
      'content-type': 'image/webp',
      'content-length': String(bytes.length),
      'x-mockup-meta': Buffer.from(JSON.stringify(meta)).toString('base64url'),
    }
    const body = new Uint8Array(bytes)
    return (await POST(new Request('https://example.test', { method: 'POST', headers, body }))).status
  }
  for (const path of ['/login', '/auth/login', '/auth/sign-in']) expect([path, await send(path)]).toEqual([path, 200])
  for (const path of ['/auth/callback', '/auth/login/users', '/admin/login', '/admin/auth/login', '/api/auth/login', '/panel'])
    expect([path, await send(path)]).toEqual([path, 409])
})

it.runIf(process.env.MOCKUP_TEST_DATABASE)(
  'sube a una bandeja privada aislada y respeta caducidad y revocación',
  async () => {
    const url = new URL(process.env.MOCKUP_TEST_DATABASE!)
    if (url.hostname !== '127.0.0.1' || url.pathname !== '/mockup_test')
      throw Error('Usa una base local vacía mockup_test')
    const pool = new Pool({ connectionString: url.href })
    const client = await pool.connect()
    state.query.mockImplementation(client.query.bind(client))
    try {
      await client.query('BEGIN')
      await client.query('CREATE TABLE public.projects(id integer PRIMARY KEY,repo_url text)')
      const repo = 'https://github.com/test/demo'
      await client.query('INSERT INTO public.projects VALUES (7,$1)', [repo])
      const token = await inbox.beginJob(
        {
          projectId: 7,
          repository: 'test/demo',
          title: 'Demo',
          existing: 0,
          mockups: [],
          beats: [],
          shots: [{ device: 'ordenador', caption: 'Inicio', prepare: '', avoid: '', screen: 'Inicio' }],
        },
        repo,
      )
      const send = async (input: URL, init: RequestInit) => {
        expect(input.pathname).toBe('/api/mockup-agent')
        expect(init.redirect).toBe('error')
        const headers = new Headers(init.headers)
        if (init.body) headers.set('content-length', String((init.body as Buffer).length))
        const request = new Request(input, { ...init, headers })
        return init.method === 'POST' ? POST(request) : GET(request)
      }
      vi.stubGlobal('fetch', send)
      expect((await readJob(token)).repository).toBe('test/demo')
      const bytes = await sharp({ create: { width: 2560, height: 1440, channels: 3, background: '#125588' } })
        .webp()
        .toBuffer()
      const meta = {
        caption: 'Inicio',
        kind: 'mockup',
        order: 1,
        origins: [{ entry: 'src/app/page.tsx', path: '/', device: 'ordenador', commit: 'a'.repeat(40) }],
      }
      await expect(stage(token, bytes, { ...meta, origins: [] })).rejects.toThrow()
      await expect(stage(token, bytes, { ...meta, order: 2 })).rejects.toThrow()
      await expect(
        stage(token, bytes, { ...meta, origins: [{ ...meta.origins[0], path: '/admin' }] }),
      ).rejects.toThrow()
      await expect(stage(token, Buffer.alloc(60), meta)).rejects.toThrow()
      const hash = await stage(token, bytes, meta)
      expect(await stage(token, bytes, meta)).toBe(hash)
      expect(await gallery(token, true)).toEqual([{ order: 1, caption: 'Inicio', kind: 'mockup' }])
      expect(await inbox.savedBatch(8)).toBeNull()
      const batch = await inbox.savedBatch(7)
      expect(batch?.token).not.toBe(token)
      await client.query("UPDATE portfolio_private.sessions SET deadline=now()-interval '1 minute'")
      await expect(gallery(token, true)).rejects.toThrow(/caducada/)
      expect((await inbox.asset(batch!.token, hash)).bytes.equals(bytes)).toBe(true)
      await inbox.closeJob(batch!.token)
      expect(await inbox.gallery(token)).toEqual([])
      await expect(inbox.readJob(token)).rejects.toThrow()
    } finally {
      await client.query('ROLLBACK')
      client.release()
      await pool.end()
    }
  },
)
