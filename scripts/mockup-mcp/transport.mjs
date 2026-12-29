import * as local from '../../src/lib/mockup-inbox.mjs'

// The destination is configured on the operator's machine, never by the prompt or plan.
const remote = (token) => /^mcp1_[a-f0-9]{64}$/.test(token)
function endpoint() {
  const url = new URL(process.env.PORTFOLIO_ORIGIN || 'https://sebascm-dev.vercel.app')
  if (url.protocol !== 'https:') local.localOrigin(url.href)
  return new URL('/api/mockup-agent', url.origin)
}

let cache
async function request(token, bytes, meta) {
  const response = await fetch(endpoint(), {
    method: bytes ? 'POST' : 'GET',
    headers: {
      authorization: 'Bearer ' + token,
      ...(bytes && {
        'content-type': 'image/webp',
        'x-mockup-meta': Buffer.from(JSON.stringify(meta)).toString('base64url'),
      }),
    },
    redirect: 'error',
    signal: AbortSignal.timeout(25000),
    body: bytes,
  })
  if (!response.ok) {
    if (response.status === 401) throw Error('Sesión caducada o revocada. Vuelve a Galería.')
    if (response.status === 409) throw Error('Propuesta no admitida o punto del plan ocupado. Revisa get_gallery.')
    throw Error(
      'La bandeja rechazó la petición (' + response.status + '). Comprueba el plan y el dominio del portfolio.',
    )
  }
  return response.json()
}

async function snapshot(token, fresh = false) {
  if (!fresh && cache?.token === token && cache.until > Date.now()) return cache
  const { plan, pending } = await request(token)
  if (!plan?.repository || !plan.requireOrigin || !Array.isArray(pending) || !(plan.expires > Date.now()))
    throw Error('Plan remoto no disponible')
  cache = { token, plan, pending, until: Math.min(plan.expires, Date.now() + 12000) }
  return cache
}
export async function readJob(token) {
  return remote(token) ? (await snapshot(token)).plan : local.readJob(token)
}
export async function gallery(token, fresh = false) {
  return remote(token) ? (await snapshot(token, fresh)).pending : local.gallery(token)
}
export async function stage(token, bytes, meta) {
  if (!remote(token)) return local.stage(token, bytes, meta)
  const { projectId } = await readJob(token)
  const { hash } = await request(token, bytes, { ...meta, project: projectId })
  if (cache?.token === token && !cache.pending.some((row) => row.order === meta.order))
    cache.pending.push({ caption: meta.caption, order: meta.order, kind: meta.kind })
  return hash
}
