import { getAdminUser } from '@/lib/auth'
import { asset, savedBatch } from '@/lib/remote-inbox'

// Serve the original bytes privately, without embedding a bearer token in an image URL.
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'Cross-Origin-Resource-Policy': 'same-origin' }
  const params = new URL(request.url).searchParams
  const id = Number(params.get('project'))
  const hash = params.get('hash') ?? ''
  if (!Number.isSafeInteger(id) || id < 1 || !/^[a-f0-9]{64}$/.test(hash) || !(await getAdminUser()))
    return new Response(null, { status: 404, headers })
  const batch = await savedBatch(id)
  const file = batch && (await asset(batch.token, hash).catch(() => null))
  if (!file) return new Response(null, { status: 404, headers })
  return new Response(new Uint8Array(file.bytes), {
    headers: { ...headers, 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff' },
  })
}
