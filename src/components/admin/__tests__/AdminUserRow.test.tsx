import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminUserRow } from '../AdminSidebarLinks'

const { logout } = vi.hoisted(() => ({ logout: vi.fn(async () => {}) }))
vi.mock('@/app/actions/auth', () => ({ logout }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin', useRouter: () => ({ push: vi.fn() }) }))

const user = { name: 'Alex Rivera', email: 'hola@example.com', avatar: '/avatar.webp' }

describe('AdminUserRow', () => {
  beforeEach(() => logout.mockClear())
  afterEach(() => vi.restoreAllMocks())

  it('opens the profile from the picture and the name', () => {
    render(<AdminUserRow user={user} />)
    expect(screen.getByRole('link', { name: /Alex Rivera/ }).getAttribute('href')).toBe('/admin/profile')
  })

  it('has nothing else but a way out, that asks first', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<AdminUserRow user={user} />)
    const [leave, ...others] = screen.getAllByRole('button')
    expect(others).toEqual([])
    expect(leave.getAttribute('aria-label')).toBe('Cerrar sesión')

    fireEvent.click(leave)
    expect(confirm).toHaveBeenCalledOnce()
    expect(logout).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(leave)
    expect(logout).toHaveBeenCalledOnce()
  })
})
