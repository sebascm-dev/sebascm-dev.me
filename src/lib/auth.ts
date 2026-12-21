// Server-side admin guard for Server Components, Server Actions and Route Handlers.
// The proxy already blocks /admin, but every entry point checks again on its own:
// a change to the proxy matcher must never leave the panel or its actions open.
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/auth-policy'

export interface AdminUser {
  id: string
  email: string
  user_metadata?: Record<string, unknown>
}

/**
 * The signed-in admin verified cryptographically from the JWT (`getClaims()`),
 * otherwise null. Uses the cached ES256 JWKS locally (and falls back to GoTrue
 * automatically for HS256), avoiding a GoTrue network hop on every render.
 */
// React shares this promise only within one render, never across sessions.
export const getAdminUser = cache(async (): Promise<AdminUser | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  const claims = data?.claims
  if (error || !claims) return null

  const email = typeof claims.email === 'string' ? claims.email : undefined
  if (!isAdminEmail(email, process.env.ADMIN_EMAIL)) return null

  const user_metadata =
    claims.user_metadata && typeof claims.user_metadata === 'object'
      ? (claims.user_metadata as Record<string, unknown>)
      : undefined

  return {
    id: claims.sub,
    email: email!,
    user_metadata,
  }
})

/** Returns the admin user, or redirects to /login when there is none */
export async function requireAdmin(): Promise<AdminUser> {
  const user = await getAdminUser()
  if (!user) redirect('/login')
  return user
}
