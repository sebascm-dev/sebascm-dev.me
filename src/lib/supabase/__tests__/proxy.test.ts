// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetClaims = vi.hoisted(() => vi.fn())
const mockCreateServerClient = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => { auth: { getClaims: typeof mockGetClaims } }>(() => ({
    auth: { getClaims: mockGetClaims },
  }))
)

vi.mock('@supabase/ssr', () => ({ createServerClient: mockCreateServerClient }))

import { updateSession } from '../proxy'

type CookieMethods = {
  getAll: () => { name: string; value: string }[]
  setAll: (
    cookies: { name: string; value: string; options: object }[],
    headers: Record<string, string>
  ) => void
}

/** Cookie adapter that updateSession() handed to @supabase/ssr */
function cookieMethods(): CookieMethods {
  const options = mockCreateServerClient.mock.calls[0][2] as { cookies: CookieMethods }
  return options.cookies
}

const ADMIN_URL = 'https://sebascm.me/admin'

describe('updateSession', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.SUPABASE_URL = 'https://supabase.test'
    process.env.SUPABASE_ANON_KEY = 'anon-test-key'
    mockGetClaims.mockResolvedValue({ data: null, error: null })
  })

  afterEach(() => {
    delete process.env.SUPABASE_URL
    delete process.env.SUPABASE_ANON_KEY
  })

  it('validates the JWT claims locally and returns the verified user', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'u1', email: 'admin@test.com' } },
      error: null,
    })

    const result = await updateSession(new NextRequest(ADMIN_URL))

    expect(mockGetClaims).toHaveBeenCalledTimes(1)
    expect(result.user).toEqual({ id: 'u1', email: 'admin@test.com' })
  })

  it('returns no user when Supabase rejects the session', async () => {
    mockGetClaims.mockResolvedValue({ data: null, error: { message: 'invalid JWT' } })

    const result = await updateSession(new NextRequest(ADMIN_URL))

    expect(result.user).toBeNull()
  })

  it('exposes the incoming request cookies to Supabase', async () => {
    const request = new NextRequest(ADMIN_URL, {
      headers: { cookie: 'sb-test-auth-token=abc' },
    })

    await updateSession(request)

    expect(cookieMethods().getAll()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'sb-test-auth-token', value: 'abc' }),
      ])
    )
  })

  it('writes refreshed session cookies and no-cache headers to the response', async () => {
    mockGetClaims.mockImplementation(async () => {
      // Simulates @supabase/ssr refreshing an expired access token mid-request
      cookieMethods().setAll(
        [{ name: 'sb-test-auth-token', value: 'refreshed', options: { path: '/' } }],
        { 'Cache-Control': 'private, no-store' }
      )
      return { data: { claims: { sub: 'u1', email: 'admin@test.com' } }, error: null }
    })

    const { response } = await updateSession(new NextRequest(ADMIN_URL))

    expect(response.cookies.get('sb-test-auth-token')?.value).toBe('refreshed')
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })
})
