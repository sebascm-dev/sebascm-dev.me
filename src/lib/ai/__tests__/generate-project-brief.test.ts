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
const { generateProjectBrief, liveCopy } = await import('../generate-project-brief')

const draft = (extra = {}) => ({
  title: 'App Fisioterapia', description: 'Citas sin llamadas', highlights: ['Ana López reserva sola'], features: ['Agenda'], techStack: [{ name: 'Next.js', role: 'Web' }],
  status: 'En desarrollo', links: { demo: 'https://demo.es', repo: null }, period: { start: '2026-01', end: null }, story: story(), mockupIdeas: ['La agenda'], questions: ['¿Cómo se daban antes las citas?'], ...extra,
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
    const brief = await run()
    expect(brief.sources).toEqual(['src/page.tsx'])
    expect(brief.questions).toEqual(['¿Cómo se daban antes las citas?'])
    expect(create.mock.calls[2][0].input).toContain('<notas_del_autor>')
    expect(getFileContents.mock.calls[0][3]).toEqual(['src/page.tsx'])
    const sent = JSON.stringify(create.mock.calls)
    expect(sent).toContain('llama al [teléfono]')
    for (const secret of ['612 345', 'ana@clinica', 'seed.sql']) expect(sent).not.toContain(secret)
  })

  it('no propone una historia sin haber leído el repositorio',async()=>{
    create.mockResolvedValueOnce(answer(draft()))
    await expect(run()).rejects.toThrow('verificar')
  })

  it('aplica la revisión en todas partes y dice qué ha cambiado', async () => {
    create.mockResolvedValueOnce(reads('src/page.tsx')).mockResolvedValueOnce(answer(draft({ story: story({ challenge: 'La clínica de Ana López.' }) }))).mockResolvedValueOnce(answer({ changes: [{ quote: 'Ana López', replacement: 'la fisioterapeuta', reason: 'es un nombre' }, { quote: 'no está', replacement: 'x', reason: 'duda' }] }))
    const brief = await run()
    expect(JSON.stringify([brief.highlights, brief.content])).not.toContain('Ana López')
    expect(brief.content).toContain('La clínica de la fisioterapeuta.')
    expect(brief.notices).toEqual(['Cambiado «Ana López» por «la fisioterapeuta»: es un nombre', 'Revisa «no está»: duda'])
    expect(brief.links.demo).toBe('https://demo.es')
  })

  it('si la revisión falla, lo avisa, y tapa y señala lo que reconoce por su cuenta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const leaky = story({ challenge: 'Escribe a ana@clinica.es.', solution: 'Todo desde el panel de administración.', shots: [shot('la agenda', { avoid: 'el panel de control' })] })
    create.mockResolvedValueOnce(reads('src/page.tsx')).mockResolvedValueOnce(answer(draft({ story: leaky }))).mockRejectedValueOnce(new Error('caída'))
    const brief = await run()
    expect(brief.content).toContain('Escribe a [correo].')
    expect(brief.notices).toEqual([expect.stringContaining('No se ha podido hacer la revisión'), 'Revisa «ana@clinica.es»: contiene un correo', 'Revisa «panel de administración»: enseña la administración'])
  })
})

it('entrega el borrador mientras llegan palabras y conserva la revisión final',async()=>{
  const send=vi.fn()
  const signals={send,signal:new AbortController().signal}
  create.mockResolvedValueOnce([{type:'response.completed',response:reads('src/page.tsx')}])
    .mockResolvedValueOnce((async function* () {
      yield {type:'response.output_text.delta',delta:'{"title":"App Fis'}
      expect(send).toHaveBeenLastCalledWith({type:'writing',copy:{title:'App'}})
      yield {type:'response.output_text.delta',delta:'ioterapia","description":"Citas sin llamadas"'}
      expect(send).toHaveBeenLastCalledWith({type:'writing',copy:{title:'App Fisioterapia',description:'Citas sin llamadas'}})
      const content = [{type:'output_text',text:JSON.stringify(draft())}]
      yield {type:'response.completed',response:{output:[{type:'message',content}]}}
    })())
  create.mockResolvedValueOnce(answer({changes:[{quote:'sin llamadas',replacement:'desde el móvil',reason:'revisión'}]}))
  const result=await generateProjectBrief('https://github.com/yo/app','app','',signals)
  expect(create.mock.calls[1][0]).toMatchObject({stream:true,input:expect.arrayContaining([
    expect.objectContaining({type:'function_call_output',call_id:'1'})
  ])})
  expect(result.description).toBe('Citas desde el móvil')
  expect(send).toHaveBeenLastCalledWith({type:'reviewing'})
})

it('solo transmite texto público y acepta escapes partidos',()=>{
  expect(liveCopy('{"title":"Citas de \\u00')).toEqual({title:'Citas de'})
  expect(liveCopy('{"title":"Citas de \\u00e9xito","story":{"challenge":"Pulsa \\"Día\\" para reservar","solution":"Datos de ana@ejemplo.es","shots":[]}}')).toEqual({
    title:'Citas de éxito',challenge:'Pulsa "Día" para reservar',solution:''
  })
  expect(liveCopy('{"description":"Datos del panel de administración","sources":[".env"]}')).toEqual({description:''})
})
