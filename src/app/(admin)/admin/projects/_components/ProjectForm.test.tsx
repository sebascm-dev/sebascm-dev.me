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
