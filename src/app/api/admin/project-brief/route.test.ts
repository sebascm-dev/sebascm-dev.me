// @vitest-environment node
import { it, expect, vi, afterEach } from 'vitest'
import { readProjectStream } from '@/lib/project-stream'
import { POST } from './route'
const { admin, generate } = vi.hoisted(() => ({ admin: vi.fn(), generate: vi.fn() }))
vi.mock('@/lib/auth', () => ({ getAdminUser: admin }))
vi.mock('@/lib/ai/generate-project-brief', () => ({ generateProjectBrief: generate }))
const request = () =>
  new Request('http://localhost/api/admin/project-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repoUrl: 'https://github.com/test/example' }),
  })
afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('requiere sesión antes de transmitir', async () => {
  admin.mockResolvedValue(null)
  expect((await POST(request())).status).toBe(401)
  expect(generate).not.toHaveBeenCalled()
})

it('entrega palabras antes de que termine la revisión', async () => {
  admin.mockResolvedValue({ id: 1 })
  vi.stubEnv('OPENAI_API_KEY', 'test')
  let finish!: () => void
  const pause = new Promise<void>((resolve) => {
    finish = resolve
  })
  generate.mockImplementation(async (_url, _name, _notes, { send }) => {
    send({ type: 'writing', copy: { title: 'Días libres' } })
    await pause
    return { title: 'Agenda', techStack: [], period: {}, links: {} }
  })
  const response = await POST(request())
  const notify = vi.fn()
  const reading = readProjectStream(response, notify)
  await vi.waitFor(() => expect(notify).toHaveBeenCalledWith({ type: 'writing', copy: { title: 'Días libres' } }))
  finish()
  await reading
  expect(notify).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'done', result: expect.objectContaining({ title: 'Agenda' }) }),
  )
})

it('identifica un rechazo de OpenAI sin reenviar detalles privados del error', async () => {
  admin.mockResolvedValue({ id: 1 })
  vi.stubEnv('OPENAI_API_KEY', 'test')
  generate.mockRejectedValueOnce(Object.assign(new Error('contenido privado'), { status: 400 }))
  const response = await POST(request())
  await expect(readProjectStream(response, vi.fn())).rejects.toThrow(
    /^OpenAI devolvió un error \(400\) al analizar el repositorio\.$/,
  )
})

it('conserva caracteres partidos y avisa si se corta la conexión', async () => {
  const text = new TextEncoder().encode('{"type":"writing","copy":{"title":"Día"}}\n')
  const response = new Response(
    new ReadableStream({
      start(c) {
        for (const byte of text) c.enqueue(Uint8Array.of(byte))
        c.close()
      },
    }),
  )
  const notify = vi.fn()
  await expect(readProjectStream(response, notify)).rejects.toThrow('interrumpió')
  expect(notify).toHaveBeenCalledWith({ type: 'writing', copy: { title: 'Día' } })
})
