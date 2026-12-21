// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockLogin = vi.hoisted(() => vi.fn())
vi.mock('@/app/actions/auth', () => ({ login: mockLogin }))

import { POST } from '../route'

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('delegates credentials to login() and returns 200 with no-store on success', async () => {
    mockLogin.mockResolvedValue({ success: true })

    const response = await POST(
      new Request('https://sebascm-dev.vercel.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@gmail.com', password: 'secret' }),
      })
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    await expect(response.json()).resolves.toEqual({ success: true })
    expect(mockLogin).toHaveBeenCalledExactlyOnceWith('admin@gmail.com', 'secret')
  })

  it('returns 401 with the error message on invalid credentials', async () => {
    mockLogin.mockResolvedValue({ success: false, error: 'Credenciales incorrectas' })

    const response = await POST(
      new Request('https://sebascm-dev.vercel.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin@gmail.com', password: 'wrong' }),
      })
    )

    expect(response.status).toBe(401)
    await expect(response.json()).resolves.toEqual({
      success: false,
      error: 'Credenciales incorrectas',
    })
  })

  it('rejects non-JSON requests without calling login()', async () => {
    const response = await POST(
      new Request('https://sebascm-dev.vercel.app/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: 'email=a&password=b',
      })
    )

    expect(response.status).toBe(400)
    expect(mockLogin).not.toHaveBeenCalled()
  })
})
