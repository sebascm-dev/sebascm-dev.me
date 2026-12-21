import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { LOGIN_PORTAL_KEY } from '@/components/admin/AdminPortalReveal'
import LoginForm from '../LoginForm'

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), reduced: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => mocks }))
vi.mock('@/lib/use-reduced-motion', () => ({ useReducedMotion: mocks.reduced }))

const email = () => screen.getByRole('textbox', { name: 'Correo electrónico' })
const password = () => screen.getByRole('textbox', { name: 'Contraseña' })

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

async function start() {
  const user = userEvent.setup()
  render(<LoginForm />)
  await user.keyboard('prueba@gmail.com{Enter}')
  return user
}

describe('LoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mocks.reduced.mockReturnValue(true)
    vi.stubGlobal('fetch', mocks.fetch)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('uses contentEditable instead of native inputs so browser autofill never triggers', () => {
    const { container } = render(<LoginForm />)
    expect(container.querySelector('input')).toBeNull()
    expect(email()).toHaveAttribute('contenteditable', 'true')
  })

  it('starts blank and only gathers the letters when a full Gmail address is present', async () => {
    const user = userEvent.setup()
    const { container } = render(<LoginForm />)
    expect(email()).toHaveFocus()
    expect(screen.queryByRole('textbox', { name: 'Contraseña' })).not.toBeInTheDocument()
    expect(container.querySelector('[data-kind]')).toBeNull()
    await user.keyboard('prueba@gmail.co')
    expect(container.querySelector('[data-mode="loose"]')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await user.keyboard('m')
    expect(container.querySelector('[data-mode="line"]')).toHaveTextContent('prueba@gmail.com')
    await user.keyboard('{Enter}')
    expect(password()).toHaveFocus()
    expect(screen.queryByRole('textbox', { name: 'Correo electrónico' })).not.toBeInTheDocument()
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it('draws every star when typing a long password rapidly right after Enter', async () => {
    const user = userEvent.setup({ delay: null })
    render(<LoginForm />)
    await user.keyboard('prueba@gmail.com{Enter}MiClaveRapida1234!')
    expect(document.querySelectorAll('[data-kind="stars"] span')).toHaveLength(18)
  })

  it('masks and deletes stars, and clears the password on Escape', async () => {
    const user = await start()
    await user.keyboard('abcde{Backspace}')
    expect(document.querySelector('[data-kind="stars"]')).toHaveTextContent('****')
    expect(document.querySelector('[data-kind="stars"]')?.textContent).not.toContain('a')
    await user.keyboard('{Escape}')
    expect(email()).toHaveFocus()
    expect(email()).toHaveTextContent('prueba@gmail.com')
    expect(screen.queryByRole('textbox', { name: 'Contraseña' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-kind="stars"]')).toBeNull()
    await user.keyboard('{Enter}')
    expect(password()).toHaveTextContent('')
  })

  it('posts once to /api/auth/login on second Enter and only opens the panel on success', async () => {
    mocks.fetch.mockResolvedValue(jsonResponse({ success: true }))
    const user = await start()
    await user.keyboard('test1234{Enter}')
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/admin'))
    expect(mocks.fetch).toHaveBeenCalledExactlyOnceWith(
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ email: 'prueba@gmail.com', password: 'test1234' }),
      })
    )
    expect(screen.queryByRole('textbox', { name: 'Contraseña' })).not.toBeInTheDocument()
    expect(sessionStorage.getItem(LOGIN_PORTAL_KEY)).toBeNull()
  })

  it('keeps stars orbiting until /admin mounts, then hands off the orbit state for compression and reveal', async () => {
    mocks.reduced.mockReturnValue(false)
    let finish!: () => void
    mocks.fetch.mockReturnValue(new Promise(resolve => { finish = () => resolve(jsonResponse({ success: true })) }))
    const user = await start()
    await user.keyboard('example{Enter}')
    const form = screen.getByRole('form')
    expect(form).toHaveAttribute('data-phase', 'gather')
    await waitFor(() => expect(form).toHaveAttribute('data-phase', 'orbit'))
    expect(mocks.replace).not.toHaveBeenCalled()
    finish()
    await waitFor(() => expect(mocks.prefetch).toHaveBeenCalledWith('/admin'))
    await waitFor(() => expect(form).toHaveAttribute('data-phase', 'opening'))
    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/admin'))
    const raw = sessionStorage.getItem(LOGIN_PORTAL_KEY)
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw!)).toMatchObject({ count: 7 })
  })

  it('allows a retry after invalid credentials, preserving the address only', async () => {
    mocks.fetch.mockResolvedValue(jsonResponse({ success: false, error: 'Credenciales incorrectas' }, 401))
    const user = await start()
    await user.keyboard('wrong{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas')
    expect(password()).toHaveTextContent('')
    expect(document.querySelector('[data-kind="email"]')).toHaveTextContent('prueba@gmail.com')
    expect(password()).toHaveFocus()
    expect(mocks.replace).not.toHaveBeenCalled()
    expect(mocks.prefetch).not.toHaveBeenCalled()
  })

  it('handles rejected requests without opening the panel', async () => {
    mocks.fetch.mockRejectedValue(new Error('offline'))
    const user = await start()
    await user.keyboard('demo{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar')
    expect(mocks.replace).not.toHaveBeenCalled()
  })
})
