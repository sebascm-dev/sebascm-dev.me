import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabaseEnv } from './env'

export interface VerifiedProxyUser {
  id: string
  email?: string
}

/**
 * Refreshes the Supabase session when needed and validates the JWT locally
 * against the project's asymmetric JWKS (`getClaims()`).
 *
 * Supabase Cloud signs tokens with ES256 and serves `/.well-known/jwks.json`
 * (cached in memory for 10 min), avoiding a ~500 ms GoTrue roundtrip on every
 * admin navigation. If a symmetric HS256 token is ever seen, `getClaims()`
 * falls back to `getUser()` automatically.
 */
export async function updateSession(
  request: NextRequest
): Promise<{ response: NextResponse; user: VerifiedProxyUser | null }> {
  const { url, anonKey } = getSupabaseEnv()
  let response = NextResponse.next({ request })

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        // Update the request too, so Server Components rendered after the
        // proxy already see the refreshed session
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value)
        }
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options)
        }
        // Responses that set auth cookies must never be cached by a CDN or proxy
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value)
        }
      },
    },
  })

  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims) return { response, user: null }

  const email = typeof claims.email === 'string' ? claims.email : undefined
  return {
    response,
    user: { id: claims.sub, email },
  }
}
