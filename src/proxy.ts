// Next.js 16 proxy (formerly middleware.ts)
// Named export `proxy` is required (not `middleware`, not default export)
import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'
import { isAdminEmail } from '@/lib/auth-policy'

function hasSupabaseCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => cookie.name.startsWith('sb-'))
}

function redirectWithCookies(request: NextRequest, pathname: string, source: NextResponse) {
  const target = request.nextUrl.clone()
  target.pathname = pathname
  target.search = ''

  const redirectResponse = NextResponse.redirect(target)
  // Keep cookies written while refreshing or clearing the session, otherwise
  // the browser would hold on to stale tokens
  for (const cookie of source.cookies.getAll()) {
    redirectResponse.cookies.set(cookie)
  }
  redirectResponse.headers.set('Cache-Control', 'private, no-store')
  return redirectResponse
}

export async function proxy(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === '/login'

  // En /login, si no hay cookie de Supabase dejamos pasar al instante hacia la página estática
  // prerrenderizada en CDN (permite precarga completa desde / sin coste de servidor).
  if (isLogin && !hasSupabaseCookie(request)) {
    return NextResponse.next()
  }

  const { response, user } = await updateSession(request)
  const admin = isAdminEmail(user?.email, process.env.ADMIN_EMAIL)

  if (isLogin) {
    // Solo redirige al admin: redirigir cualquier otra sesión crearía un bucle con /admin.
    return admin ? redirectWithCookies(request, '/admin', response) : response
  }

  if (admin) return response

  return redirectWithCookies(request, '/login', response)
}

export const config = {
  matcher: ['/admin/:path*', '/login'],
}
