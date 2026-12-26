import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shot, story } from './story-fixture'

const create = vi.fn()
const getFileContents = vi.fn()
vi.mock('@/lib/openai', () => ({ getOpenAI: () => ({ responses: { create } }) }))
vi.mock('@/lib/github/repo-context', () => ({
  getDefaultBranch: async () => 'main',
  getFilteredTree: async () => ['src/page.tsx', '.env.production', 'supabase/seed.sql'].map((path) => ({ path })),
  getCommitDateRange: async () => ({ start: '2026-01', end: '2026-03' }),
  getFileContents,
}))
const { generateProjectBrief } = await import('../generate-project-brief')

const draft = (extra = {}) => ({
  title: 'App Fisioterapia', description: 'Citas sin llamadas', highlights: ['Ana López reserva sola'], features: ['Agenda'], techStack: [{ name: 'Next.js', role: 'Web' }],
  status: 'En desarrollo', links: { demo: 'https://demo.es', repo: null }, period: { start: '2026-01', end: null }, story: story(), mockupIdeas: ['La agenda'], ...extra,
})
const answer = (value: unknown) => ({ output: [], output_text: JSON.stringify(value) })
const reads = (...paths: string[]) => ({ output: [{ type: 'function_call', call_id: '1', name: 'read_files', arguments: JSON.stringify({ paths }) }], output_text: '' })
const run = () => generateProjectBrief('https://github.com/yo/app', 'app', 'La clienta es ana@clinica.es')

beforeEach(() => {
  create.mockReset()
  getFileContents.mockReset().mockResolvedValue(new Map([['src/page.tsx', 'llama al 612 345 678']]))
})

describe('generar la ficha de un proyecto', () => {
  it('a la IA no le llegan archivos ni datos privados, aunque los pida', async () => {
    create.mockResolvedValueOnce(reads('src/page.tsx', '.env.production')).mockResolvedValueOnce(answer(draft())).mockResolvedValueOnce(answer({ changes: [] }))
    await run()
    expect(getFileContents.mock.calls[0][3]).toEqual(['src/page.tsx'])
    const sent = JSON.stringify(create.mock.calls)
    expect(sent).toContain('llama al [teléfono]')
    for (const secret of ['612 345', 'ana@clinica', 'seed.sql']) expect(sent).not.toContain(secret)
  })

  it('aplica la revisión en todas partes y dice qué ha cambiado', async () => {
    create.mockResolvedValueOnce(answer(draft({ story: story({ client: 'La clínica de Ana López.' }) }))).mockResolvedValueOnce(answer({ changes: [{ quote: 'Ana López', replacement: 'la fisioterapeuta', reason: 'es un nombre' }, { quote: 'no está', replacement: 'x', reason: 'duda' }] }))
    const brief = await run()
    expect(JSON.stringify([brief.highlights, brief.content])).not.toContain('Ana López')
    expect(brief.content).toContain('La clínica de la fisioterapeuta.')
    expect(brief.notices).toEqual(['Cambiado «Ana López» por «la fisioterapeuta»: es un nombre', 'Revisa «no está»: duda'])
    expect(brief.links.demo).toBe('https://demo.es')
  })

  it('si la revisión falla, lo avisa, y tapa y señala lo que reconoce por su cuenta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const leaky = story({ client: 'Escribe a ana@clinica.es.', scenes: [{ title: 'Agenda', text: 'Todo desde el panel de administración.', shots: [shot('la agenda', { avoid: 'el panel de control' })] }] })
    create.mockResolvedValueOnce(answer(draft({ story: leaky }))).mockRejectedValueOnce(new Error('caída'))
    const brief = await run()
    expect(brief.content).toContain('Escribe a [correo].')
    expect(brief.notices).toEqual([expect.stringContaining('No se ha podido hacer la revisión'), 'Revisa «ana@clinica.es»: contiene un correo', 'Revisa «panel de administración»: enseña la administración'])
  })
})
