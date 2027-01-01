import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { deleteProjectImage, finishVideo, prepareProjectVideo, uploadVideoPart } from '@/app/actions/projects'
import { toast } from '@/lib/toast'
import { ProjectVideo } from './ProjectVideo'

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn() }),
}))
vi.mock('@/app/actions/projects', () => ({
  deleteProjectImage: vi.fn(),
  prepareProjectVideo: vi.fn(async () => ({ key: 'videos/demo' })),
  uploadVideoPart: vi.fn(),
  finishVideo: vi.fn(async () => ({ success: true })),
}))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:demo')
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function upload() {
  render(<ProjectVideo projectId={7} slug="demo" beats={[]} />)
  fireEvent.change(screen.getByLabelText('Elegir vídeo'), { target: { files: [new File(['demo'], 'promo.mp4', { type: 'video/mp4' })] } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Subir vídeo' }))
}
const notice = async () => {
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce())
  return vi.mocked(toast.error).mock.calls[0][0]
}

it('en una pestaña anterior al despliegue pide recargar en vez de enseñar el error de Next', async () => {
  vi.mocked(prepareProjectVideo).mockRejectedValueOnce(new UnrecognizedActionError('Server Action "705" was not found on the server.'))
  upload()
  expect(await notice()).toMatch(/versión nueva.*recarga la página/)
})

it('también si el despliegue llega a mitad de la subida', async () => {
  vi.mocked(uploadVideoPart).mockRejectedValueOnce(new UnrecognizedActionError('no encontrada'))
  vi.mocked(finishVideo).mockRejectedValueOnce(new UnrecognizedActionError('no encontrada'))
  upload()
  expect(await notice()).toMatch(/versión nueva.*recarga la página/)
})

it('un corte de conexión se sigue explicando como tal', async () => {
  vi.mocked(uploadVideoPart).mockRejectedValueOnce(new Error('Failed to fetch'))
  upload()
  expect(await notice()).toBe('Subida interrumpida. Comprueba el formato del archivo y la conexión.')
  expect(finishVideo).toHaveBeenCalledWith(7, 'videos/demo', 4, true)
})

it.each([
  ['una pestaña antigua', new UnrecognizedActionError('no encontrada'), /versión nueva.*recarga la página/],
  ['un corte de conexión', new Error('Failed to fetch'), /^Error de conexión/],
])('al quitar el vídeo distingue %s', async (_, error, text) => {
  vi.stubGlobal('confirm', () => true)
  vi.mocked(deleteProjectImage).mockRejectedValueOnce(error)
  render(<ProjectVideo projectId={7} slug="demo" videoId={3} beats={[]} />)
  fireEvent.click(screen.getByRole('button', { name: 'Quitar vídeo' }))
  expect(await notice()).toMatch(text)
})
