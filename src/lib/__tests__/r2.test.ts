// @vitest-environment node
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubEnv('R2_ACCOUNT_ID', 'cuenta')
vi.stubEnv('R2_ACCESS_KEY_ID', 'clave')
vi.stubEnv('R2_SECRET_ACCESS_KEY', 'secreto')
vi.stubEnv('R2_BUCKET_NAME', 'cubo')
const { deleteFiles, purgeVideoParts, r2 } = await import('../r2')

type Sent = { method: string; query: Record<string, string>; body: string }
const sent: Sent[] = []
/** Lo que responde R2, en XML, a cada petición. */
const answers: (string | Error)[] = []

const ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
const OLD = '2026-12-01T00:00:00.000Z'
const list = (files: [key: string, date: string][], next?: string) =>
  `<ListBucketResult><IsTruncated>${Boolean(next)}</IsTruncated>${next ? `<NextContinuationToken>${next}</NextContinuationToken>` : ''}${files
    .map(([key, date]) => `<Contents><Key>${key}</Key><LastModified>${date}</LastModified></Contents>`)
    .join('')}</ListBucketResult>`
const DONE = '<DeleteResult></DeleteResult>'
const keysIn = (body: string) => [...body.matchAll(/<Key>(.*?)<\/Key>/g)].map((found) => found[1])

beforeEach(() => {
  sent.length = answers.length = 0
  vi.spyOn(console, 'error').mockImplementation(() => {})
  // Se responde al cliente de verdad, sin red: así también se prueba cómo lee las respuestas.
  vi.spyOn(r2.config.requestHandler, 'handle').mockImplementation(async (request) => {
    const { method, query, body } = request as unknown as Sent
    sent.push({ method, query, body: String(body ?? '') })
    const answer = answers.shift()
    if (answer === undefined || answer instanceof Error) throw answer ?? new Error('petición de más')
    return { response: { statusCode: 200, headers: {}, body: Readable.from([Buffer.from(answer)]) } } as never
  })
})
afterEach(() => vi.restoreAllMocks())

describe('deleteFiles', () => {
  it('no pide nada si no hay archivos', async () => {
    expect(await deleteFiles([])).toEqual([])
    expect(sent).toHaveLength(0)
  })
  it('devuelve los que R2 no ha borrado aunque responda bien', async () => {
    answers.push('<DeleteResult><Error><Key>b.webp</Key><Code>InternalError</Code></Error></DeleteResult>')
    expect(await deleteFiles(['a.webp', 'b.webp'])).toEqual(['b.webp'])
    expect(keysIn(sent[0].body)).toEqual(['a.webp', 'b.webp'])
  })
  it('si una tanda falla, sigue con las demás', async () => {
    const keys = Array.from({ length: 1001 }, (_, i) => `${i}.webp`)
    answers.push(new Error('sin conexión'), DONE)
    expect(await deleteFiles(keys)).toEqual(keys.slice(0, 1000))
    expect(keysIn(sent[1].body)).toEqual(['1000.webp'])
  })
})

describe('purgeVideoParts', () => {
  it('borra los trozos antiguos de todas las páginas y nada más', async () => {
    answers.push(
      list([[`demos/7/${ID}.mp4`, OLD], [`demos/7/${ID}.mp4.part-0`, OLD], ['demos/7/notas.part-1', OLD]], 'sigue'),
      list([[`demos/8/${ID}.webm.part-12`, OLD], [`demos/8/${ID}.webm.part-13`, new Date().toISOString()]]),
      DONE,
    )
    await purgeVideoParts()
    expect(sent[0].query.prefix).toBe('demos/')
    expect(sent[1].query['continuation-token']).toBe('sigue')
    expect(keysIn(sent[2].body)).toEqual([`demos/7/${ID}.mp4.part-0`, `demos/8/${ID}.webm.part-12`])
  })
  it('no borra nada si no hay restos', async () => {
    answers.push(list([[`demos/7/${ID}.mp4`, OLD]]))
    await purgeVideoParts()
    expect(sent).toHaveLength(1)
  })
})
