import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateCv, updateProfile } from '@/app/actions/profile'
import { toast } from '@/lib/toast'
import { ProfileLayout } from './ProfileLayout'
import type { Profile } from './ProfileForm'

const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/admin/profile' }))
vi.mock('@/app/actions/profile', () => ({ updateProfile: vi.fn(), updateCv: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const data = { firstName: 'Alex', dni: '00000000T', available: true, cvUrl: null } as Profile
const show = (over: Partial<Profile> = {}) => render(<ProfileLayout initialData={{ ...data, ...over }} />)
const name = () => screen.getByLabelText('Nombre') as HTMLInputElement
const write = (value: string) => fireEvent.change(name(), { target: { value } })

describe('ProfileLayout', () => {
  beforeEach(() => vi.clearAllMocks())

  it('avisa de lo que no está guardado y lo descarta', () => {
    show()
    expect(screen.queryByText('Cambios sin guardar')).toBeNull()
    write('Álex')
    expect(screen.getByText('Cambios sin guardar')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(name().value).toBe('Alex')
    expect(screen.queryByText('Cambios sin guardar')).toBeNull()
  })

  it('volver a lo que había no cuenta como cambio', () => {
    show()
    write('Álex')
    write('Alex')
    expect(screen.queryByText('Cambios sin guardar')).toBeNull()
  })

  it('guarda con Ctrl S y deja de haber cambios', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ success: true })
    show()
    write('Álex')
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Perfil guardado'))
    const sent = vi.mocked(updateProfile).mock.calls[0][0]
    expect([sent.get('firstName'), sent.get('dni'), sent.get('available')]).toEqual(['Álex', '00000000T', 'true'])
    expect(screen.queryByText('Cambios sin guardar')).toBeNull()
  })

  it('si falla lo dice y conserva lo escrito', async () => {
    vi.mocked(updateProfile).mockResolvedValue({ success: false, error: 'Sin conexión' })
    show()
    write('Álex')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Sin conexión'))
    expect(name().value).toBe('Álex')
    expect(screen.getByText('Cambios sin guardar')).toBeInTheDocument()
  })

  it('sube el CV por su cuenta, sin tocar el resto del perfil', async () => {
    vi.mocked(updateCv).mockResolvedValue({ success: true })
    show()
    const input = screen.getByLabelText(/Subir el CV/)
    fireEvent.change(input, { target: { files: [new File(['x'], 'foto.png', { type: 'image/png' })] } })
    expect(updateCv).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalled()
    fireEvent.change(input, { target: { files: [new File(['x'], 'cv.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(router.refresh).toHaveBeenCalled())
    expect([...vi.mocked(updateCv).mock.calls[0][0].keys()]).toEqual(['cv'])
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('con el CV puesto deja verlo, cambiarlo y descargarlo', () => {
    show({ cvUrl: '/cv.pdf' })
    expect(screen.getByTitle('Vista previa del CV')).toHaveAttribute('src', expect.stringContaining('/cv.pdf#'))
    expect(screen.getByLabelText(/Reemplazar CV/)).toHaveAttribute('type', 'file')
    expect(screen.getByRole('link', { name: 'Descargar' })).toHaveAttribute('href', '/api/cv')
  })
})
