import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error'
import { afterEach, expect, it, vi } from 'vitest'
import { saveProject } from '@/app/actions/projects'
import { toast } from '@/lib/toast'
import { ProjectForm } from './ProjectForm'

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }),
}))
vi.mock('@/app/actions/projects', () => ({ saveProject: vi.fn() }))
vi.mock('@/app/actions/mockup-agent', () => ({}))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('./ProjectPreview', () => ({ ProjectPreview: () => null }))
afterEach(() => vi.clearAllMocks())

it.each([
  ['una pestaña antigua', new UnrecognizedActionError('no encontrada'), /versión nueva.*recarga la página/],
  ['un corte de conexión', new Error('Failed to fetch'), /^Error al guardar. Comprueba la conexión/],
])('al guardar distingue %s y conserva lo escrito', async (_, error, text) => {
  vi.mocked(saveProject).mockRejectedValueOnce(error)
  render(<ProjectForm initialData={{ id: 7, slug: 'demo', title: 'Demo', published: false }} repositories={[]} recent={[]} />)
  const title = screen.getByDisplayValue('Demo') as HTMLInputElement
  fireEvent.change(title, { target: { value: 'Demo nueva' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
  expect(vi.mocked(toast.error).mock.calls[0][0]).toMatch(text)
  expect(title.value).toBe('Demo nueva')
})

it('la IA pregunta una sola vez y la respuesta viaja en la siguiente generación sin perderse al aplicarla', async () => {
  const requests: { notes: string }[] = []
  const propose = (questions: string[]) =>
    JSON.stringify({
      type: 'done',
      result: { success: true, title: 'Demo', guide: { shots: [], mockups: [], beats: [], sources: [], questions } },
    }) + '\n'
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)))
    return new Response(propose(requests.length === 1 ? ['¿Cómo era antes?', '¿Qué ha cambiado?'] : ['¿Quién lo usa?']))
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.mocked(saveProject).mockResolvedValueOnce({ success: true, id: 7 })
  render(
    <ProjectForm
      initialData={{ id: 7, slug: 'demo', title: 'Demo', published: false, repoUrl: 'https://github.com/yo/demo' }}
      initialTab="github"
      repositories={[]}
      recent={[]}
    />,
  )
  fireEvent.change(screen.getByLabelText('Lo que el código no cuenta'), { target: { value: 'Se llama Demo.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Generar propuesta' }))
  fireEvent.change(await screen.findByLabelText('¿Cómo era antes?'), { target: { value: 'Todo a mano.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Generar otra' }))

  await screen.findByText('Lo que ya has respondido')
  expect(requests[1].notes).toBe('Se llama Demo.\n\nPregunta: ¿Cómo era antes?\nRespuesta: Todo a mano.')
  // Ni insiste con la que se quedó sin responder ni añade otras; la respondida sigue ahí.
  expect(screen.queryByLabelText('¿Quién lo usa?')).toBeNull()
  expect(screen.queryByLabelText('¿Qué ha cambiado?')).toBeNull()
  expect(screen.getByLabelText('¿Cómo era antes?')).toHaveProperty('value', 'Todo a mano.')

  fireEvent.click(screen.getByRole('button', { name: 'Aplicar a campos sin candado' }))
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(saveProject).toHaveBeenCalledOnce())
  const { guide } = JSON.parse(String(vi.mocked(saveProject).mock.calls[0][1].get('content')))
  expect(guide).toMatchObject({
    notes: 'Se llama Demo.',
    questions: [],
    answers: [{ question: '¿Cómo era antes?', answer: 'Todo a mano.' }],
  })
  vi.unstubAllGlobals()
})
