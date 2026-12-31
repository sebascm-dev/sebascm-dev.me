import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteProject, setRepoVisible } from '@/app/actions/projects'
import { toast } from '@/lib/toast'
import { ProjectsList } from './ProjectsList'

const router = { refresh: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/actions/projects', () => ({ deleteProject: vi.fn(), setRepoVisible: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }))

const repo = (id: string, name: string) => ({ id, name, url: `https://github.com/demo/${name}`, isPrivate: false })
const project = (id: number, title: string, published: boolean, techStack: string[] = []) => ({
  id, title, published, techStack, slug: `p-${id}`, description: null, coverUrl: null, status: null,
})
const entries = [
  { key: 'a', repo: repo('10', 'tienda'), project: project(1, 'Tienda de Cerámica', true, ['Next.js']) },
  { key: 'b', repo: repo('11', 'citas'), project: project(2, 'Reservas', false, ['Supabase']) },
  { key: 'c', repo: repo('12', 'sin-ficha') },
]
const show = () => render(<ProjectsList entries={entries} githubFailed={false} />)
const titles = () => within(screen.getByRole('region', { name: 'Fichas' })).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent)

describe('ProjectsList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    // jsdom no trae la API Popover.
    HTMLElement.prototype.hidePopover = vi.fn()
  })

  it('busca sin tildes por nombre, tecnología o repositorio', () => {
    show()
    const search = screen.getByRole('searchbox', { name: 'Buscar una ficha' })
    fireEvent.change(search, { target: { value: 'ceramica' } })
    expect(titles()).toEqual(['Tienda de Cerámica'])
    fireEvent.change(search, { target: { value: 'supabase' } })
    expect(titles()).toEqual(['Reservas'])
    fireEvent.change(search, { target: { value: 'nada' } })
    expect(titles()).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Quitar los filtros' }))
    expect(titles()).toHaveLength(2)
  })

  it('separa publicadas y borradores', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /^Borradores/ }))
    expect(titles()).toEqual(['Reservas'])
    fireEvent.click(screen.getByRole('button', { name: /^Publicadas/ }))
    expect(titles()).toEqual(['Tienda de Cerámica'])
  })

  it('recuerda la vista en lista', () => {
    const { unmount } = show()
    fireEvent.click(screen.getByRole('button', { name: 'Ver en lista' }))
    unmount()
    show()
    expect(screen.getByRole('button', { name: 'Ver en lista' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('publica desde la propia tarjeta', async () => {
    vi.mocked(setRepoVisible).mockResolvedValue({ success: true })
    show()
    fireEvent.click(screen.getByRole('switch', { name: 'Mostrar Reservas en la web' }))
    await waitFor(() => expect(setRepoVisible).toHaveBeenCalledWith('11', true))
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
  })

  it('no elimina una ficha sin confirmarlo', async () => {
    vi.mocked(deleteProject).mockResolvedValue({ success: true })
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    show()
    const remove = () => fireEvent.click(screen.getAllByRole('menuitem', { name: 'Eliminar ficha', hidden: true })[0])
    remove()
    expect(confirm.mock.calls[0][0]).toContain('Tienda de Cerámica')
    expect(deleteProject).not.toHaveBeenCalled()
    remove()
    await waitFor(() => expect(deleteProject).toHaveBeenCalledWith(1))
    vi.unstubAllGlobals()
  })

  it('avisa de los archivos que siguen en R2 al eliminar una ficha', async () => {
    vi.mocked(deleteProject).mockResolvedValue({ success: true, warning: 'Un archivo sigue en R2.' })
    vi.stubGlobal('confirm', () => true)
    show()
    fireEvent.click(screen.getAllByRole('menuitem', { name: 'Eliminar ficha', hidden: true })[0])
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith('Un archivo sigue en R2.', { duration: Infinity }))
    expect(toast.success).not.toHaveBeenCalled()
    expect(router.refresh).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('ofrece los repositorios que aún no tienen ficha', () => {
    show()
    const link = screen.getByRole('link', { name: 'Crear la ficha de sin-ficha' })
    expect(link).toHaveAttribute('href', `/admin/projects/new?repo=${encodeURIComponent('https://github.com/demo/sin-ficha')}`)
  })
})
