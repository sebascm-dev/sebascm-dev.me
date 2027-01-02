// Tras un despliegue, toda acción del panel tiene que pedir que se recargue, no culpar a la conexión ni romper la página.
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { getRedirectError } from 'next/dist/client/components/redirect'
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error'
import { Component, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { logout } from '@/app/actions/auth'
import { preparedBatch, startCapture } from '@/app/actions/mockup-agent'
import { updateCv, updateProfile } from '@/app/actions/profile'
import { deleteLibraryImages, deleteProject, setRepoVisible, uploadReviewedImage } from '@/app/actions/projects'
import { updateSettings } from '@/app/actions/settings'
import { useLogout } from '@/components/admin/useLogout'
import { toast } from '@/lib/toast'
import { refreshGithub } from './github/actions'
import { RefreshButton } from './github/_components/RefreshButton'
import { CvPanel } from './profile/_components/CvPanel'
import { ProfileLayout } from './profile/_components/ProfileLayout'
import type { Profile } from './profile/_components/ProfileForm'
import { AgentGallery } from './projects/_components/AgentGallery'
import { FilmPrompt } from './projects/_components/FilmPrompt'
import { ProjectMedia } from './projects/_components/ProjectMedia'
import { ProjectsList } from './projects/_components/ProjectsList'
import { VisibleSwitch } from './projects/_components/VisibleSwitch'
import { SettingsForm } from './settings/_components/SettingsForm'

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin',
}))
vi.mock('@/app/actions/auth', () => ({ logout: vi.fn() }))
vi.mock('@/app/actions/mockup-agent', () => ({ startCapture: vi.fn(), preparedBatch: vi.fn(async () => null), candidates: vi.fn(async () => []) }))
vi.mock('@/app/actions/profile', () => ({ updateCv: vi.fn(), updateProfile: vi.fn() }))
vi.mock('@/app/actions/projects', () => ({ deleteLibraryImages: vi.fn(), deleteProject: vi.fn(), setRepoVisible: vi.fn(), uploadReviewedImage: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ updateSettings: vi.fn() }))
vi.mock('./github/actions', () => ({ refreshGithub: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const old = new UnrecognizedActionError('Server Action "705" was not found on the server.')
const notice = /versión nueva del panel.*recarga la página/
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const guide = { shots: [{ device: 'móvil' as const, caption: 'Agenda', screen: 'Citas', prepare: 'Demo', avoid: 'Datos' }], mockups: [], beats: [], sources: [] }
const repoUrl = 'https://github.com/demo/app'
const library = (assets: number[]) => (
  <ProjectMedia id={7} assets={assets.map((id) => ({ id, key: `${id}.webp`, url: `/${id}.webp`, kind: 'content' }))} album={[]} change={vi.fn()} refresh={vi.fn()} />
)

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  // jsdom no trae la API Popover.
  HTMLElement.prototype.hidePopover = vi.fn()
})

describe('una pestaña anterior al despliegue pide recargar', () => {
  it.each<[string, () => unknown, () => void]>([
    ['al cambiar la visibilidad', () => vi.mocked(setRepoVisible).mockRejectedValueOnce(old), () => {
      render(<VisibleSwitch repoId="1" name="demo" visible />)
      fireEvent.click(screen.getByRole('switch'))
    }],
    ['al eliminar una ficha', () => vi.mocked(deleteProject).mockRejectedValueOnce(old), () => {
      const project = { id: 1, title: 'Demo', published: true, techStack: [], slug: 'demo', description: null, coverUrl: null, status: null }
      render(<ProjectsList entries={[{ key: 'a', project }]} githubFailed={false} />)
      fireEvent.click(screen.getByText('Eliminar ficha'))
    }],
    ['al borrar de la biblioteca', () => vi.mocked(deleteLibraryImages).mockRejectedValueOnce(old), () => {
      render(library([1]))
      fireEvent.click(screen.getByLabelText('Seleccionar imagen 1'))
      fireEvent.click(screen.getByText('Borrar · 1'))
    }],
    ['al subir a la biblioteca', () => vi.mocked(uploadReviewedImage).mockRejectedValueOnce(old), () => {
      const { container } = render(library([]))
      fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['demo'], 'uno.png', { type: 'image/png' })] } })
      const dialog = container.querySelector('dialog')!
      dialog.close = vi.fn()
      fireEvent.load(dialog.querySelector('img')!)
      fireEvent.click(dialog.querySelectorAll('button')[2])
      press(/Subir a la biblioteca/)
    }],
    ['al subir el CV', () => vi.mocked(updateCv).mockRejectedValueOnce(old), () => {
      const { container } = render(<CvPanel cvUrl={null} />)
      fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['%PDF-'], 'cv.pdf', { type: 'application/pdf' })] } })
    }],
    ['al guardar el perfil', () => vi.mocked(updateProfile).mockRejectedValueOnce(old), () => {
      render(<ProfileLayout initialData={{ firstName: 'Alex', available: true, cvUrl: null } as Profile} />)
      fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Álex' } })
      press('Guardar')
    }],
    ['al guardar los ajustes', () => vi.mocked(updateSettings).mockRejectedValueOnce(old), () => {
      render(<SettingsForm initialData={null} />)
      press('Guardar ajustes')
    }],
    ['al actualizar GitHub', () => vi.mocked(refreshGithub).mockRejectedValueOnce(old), () => {
      render(<RefreshButton />)
      press('Actualizar')
    }],
    ['al cerrar sesión', () => vi.mocked(logout).mockRejectedValueOnce(old), () => {
      const { result } = renderHook(() => useLogout())
      act(() => result.current[1]())
    }],
  ])('%s', async (_, fail, use) => {
    fail()
    use()
    await waitFor(() => expect(toast.error).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(notice)))
  })

  it('al pedir el prompt de vídeo', async () => {
    vi.mocked(startCapture).mockRejectedValueOnce(old)
    render(<FilmPrompt id={7} repoUrl={repoUrl} guide={guide} />)
    press(/Crear y copiar prompt de vídeo/)
    expect(await screen.findByRole('alert')).toHaveTextContent(notice)
  })

  it('al abrir la bandeja de mockups, en vez de darla por vacía', async () => {
    vi.mocked(preparedBatch).mockRejectedValueOnce(old)
    render(<AgentGallery id={7} repoUrl={repoUrl} guide={guide} append={vi.fn()} cover={vi.fn()} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(notice)
  })
})

it('al cerrar sesión deja pasar la redirección del servidor, que también llega como error', async () => {
  const seen = vi.fn()
  class Boundary extends Component<{ children: ReactNode }> {
    state = { failed: false }
    static getDerivedStateFromError = () => ({ failed: true })
    componentDidCatch = seen
    render = () => (this.state.failed ? null : this.props.children)
  }
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const redirect = getRedirectError('/', 'replace')
  vi.mocked(logout).mockRejectedValueOnce(redirect)
  const Exit = () => <button onClick={useLogout()[1]}>Salir</button>
  render(<Boundary><Exit /></Boundary>)
  press('Salir')
  await waitFor(() => expect(seen.mock.calls[0]?.[0]).toBe(redirect))
  expect(toast.error).not.toHaveBeenCalled()
})

it('ante un fallo de red en logout o actualizar GitHub muestra aviso en vez de romper el panel', async () => {
  vi.mocked(logout).mockRejectedValueOnce(new Error('Failed to fetch'))
  const { result } = renderHook(() => useLogout())
  act(() => result.current[1]())
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/No se pudo cerrar la sesión/)))

  vi.mocked(toast.error).mockClear()
  vi.mocked(refreshGithub).mockRejectedValueOnce(new Error('502'))
  render(<RefreshButton />)
  press('Actualizar')
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/No se pudo actualizar GitHub/)))
})
