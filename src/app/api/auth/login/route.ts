import { NextResponse } from 'next/server'
import { login } from '@/app/actions/auth'

const NO_STORE = { 'Cache-Control': 'private, no-store' }

/**
 * Autentica mediante Route Handler en lugar de Server Action directa desde /login:
 * una Server Action que escribe cookies re-renderiza automáticamente LoginPage,
 * lo que disparaba su `redirect('/admin')` y cortaba la animación de convergencia
 * y apertura radial antes de empezar.
 */
export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') ?? ''
  if (!contentType.toLowerCase().includes('application/json')) {
    return NextResponse.json(
      { success: false, error: 'Credenciales incorrectas' },
      { status: 400, headers: NO_STORE }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { success: false, error: 'Credenciales incorrectas' },
      { status: 400, headers: NO_STORE }
    )
  }

  const { email, password } = (body && typeof body === 'object' ? body : {}) as {
    email?: unknown
    password?: unknown
  }

  const result = await login(
    typeof email === 'string' ? email : '',
    typeof password === 'string' ? password : ''
  )

  return NextResponse.json(result, {
    status: result.success ? 200 : 401,
    headers: NO_STORE,
  })
}
