import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProjectMedia } from './ProjectMedia'
import { deleteLibraryImages, uploadReviewedImage } from '@/app/actions/projects'

vi.mock('@/app/actions/projects', () => ({
  deleteLibraryImages: vi.fn(async () => ({ success: true })),
  uploadReviewedImage: vi.fn(async () => ({ image: { id: 99 } })),
}))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

it('mantiene cada imagen local hasta que se ha revisado todo el lote', async () => {
  const refresh = vi.fn()
  const { container } = render(<ProjectMedia id={7} assets={[]} album={[]} refresh={refresh} change={vi.fn()} />)
  const files = ['uno', 'dos'].map((name) => new File(['ejemplo'], name + '.png', { type: 'image/png' }))
  fireEvent.change(container.querySelector('input[type=file]')!, { target: { files } })
  const upload = screen.getByRole('button', { name: /Subir a la biblioteca/ }) as HTMLButtonElement
  expect(upload.disabled).toBe(true)
  for (const dialog of container.querySelectorAll('dialog')) {
    expect(uploadReviewedImage).not.toHaveBeenCalled()
    expect(upload.disabled).toBe(true)
    dialog.close = vi.fn()
    const approve = dialog.querySelectorAll('button')[2]
    expect(approve.disabled).toBe(true)
    fireEvent.load(dialog.querySelector('img')!)
    fireEvent.click(approve)
  }
  fireEvent.click(upload)
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  expect(uploadReviewedImage).toHaveBeenCalledTimes(2)
  expect(vi.mocked(uploadReviewedImage).mock.calls[0][2].get('reviewed')).toBe('true')
})

afterEach(() => vi.restoreAllMocks())
function library(chooseCover?: (id: number) => void) {
  const change = vi.fn()
  const refresh = vi.fn()
  const assets = ['uno.webp', 'dos.webp', 'admin.webp', 'video.mp4'].map((key, i) => ({
    id: i + 1,
    key,
    url: '/' + key,
    kind: ['content', 'mockup', 'content', 'video'][i],
  }))
  render(
    <ProjectMedia
      id={7}
      assets={assets}
      chooseCover={chooseCover}
      coverUrl={chooseCover ? '/dos.webp' : undefined}
      album={[{ id: 1, caption: 'Inicio' }]}
      change={change}
      refresh={refresh}
    />,
  )
  return { change, refresh }
}
it('marca la portada actual y permite elegir otra sin alterar la selección', () => {
  const choose = vi.fn()
  library(choose)
  expect(screen.getByRole('button', { name: /imagen 2 como portada/, pressed: true })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /imagen 3 como portada/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /imagen 1 como portada/ }))
  expect(choose).toHaveBeenCalledWith(1)
  expect(screen.queryAllByRole('checkbox', { checked: true })).toHaveLength(0)
})
it('selecciona todas sin duplicar la portada de la galería ni incluir pantallas internas o vídeos', () => {
  const { change } = library()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  fireEvent.click(screen.getByText('Seleccionar todas'))
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(3)
  fireEvent.click(screen.getByText('Añadir a la ficha · 1'))
  expect(change).toHaveBeenCalledWith([
    { id: 1, caption: 'Inicio' },
    { id: 2, caption: '' },
  ])
  expect(screen.queryByText('Cancelar')).toBeNull()
})
it('permite quitar de la ficha sin borrar el archivo', () => {
  const { change } = library()
  fireEvent.click(screen.getByLabelText('Seleccionar imagen 1'))
  fireEvent.click(screen.getByText('Quitar de la ficha · 1'))
  expect(change).toHaveBeenCalledWith([])
  expect(deleteLibraryImages).not.toHaveBeenCalled()
})
it('conserva la selección al cancelar y borra todo en una sola acción al confirmar', async () => {
  const { change, refresh } = library()
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  fireEvent.click(screen.getByText('Seleccionar todas'))
  fireEvent.click(screen.getByText('Borrar · 3'))
  expect(deleteLibraryImages).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('Borrar · 3'))
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce())
  expect(deleteLibraryImages).toHaveBeenCalledExactlyOnceWith(7, [1, 2, 3])
  expect(change).toHaveBeenCalledWith([])
})
