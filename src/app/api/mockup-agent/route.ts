import sharp from 'sharp'
import { gallery, isAgentToken, readJob, stage } from '@/lib/remote-inbox'
import { badMedia } from '@/lib/project-editor'
import { accessoryFor } from '@/lib/mockup-accessory.mjs'

// La pantalla de acceso es pública aunque viva en /auth, que en un texto sí delata una ruta interna.
const withoutLogin = (path: string) =>
  path.replace(/^\/auth(?=\/(?:login|sign-?in|iniciar-sesion|acceso)\/?$)/i, '')

const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function authorize(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (mcp1_[a-f0-9]{64})$/)?.[1]
  if (!token || !isAgentToken(token)) return null
  const plan = await readJob(token, true)
  return { token, plan }
}

export async function GET(request: Request) {
  const access = await authorize(request).catch(() => null)
  if (!access) return reply(null, 401)
  const pending = (await gallery(access.token)).map(({ order, caption, kind }) => ({ order, caption, kind }))
  return reply({ plan: access.plan, pending })
}

export async function POST(request: Request) {
  const access = await authorize(request).catch(() => null)
  if (!access) return reply(null, 401)
  const { plan, token } = access
  const length = Number(request.headers.get('content-length'))
  if (
    request.headers.get('content-type') !== 'image/webp' ||
    !Number.isInteger(length) ||
    length < 20 ||
    length > 4000000
  )
    return reply(null, 413)
  try {
    const header = request.headers.get('x-mockup-meta')
    if (!header || header.length > 6000) return reply(null, 400)
    const { project, caption, kind, order, origins, accessory } = JSON.parse(
      Buffer.from(header, 'base64url').toString(),
    )
    if (
      project !== plan.projectId ||
      kind !== 'mockup' ||
      !Number.isInteger(order) ||
      order < 1 ||
      order > plan.shots.length + plan.mockups.length ||
      typeof caption !== 'string' ||
      !caption.trim() ||
      caption.length > 80 ||
      badMedia(caption) ||
      /@|https?:|\d{7}/i.test(caption) ||
      !Array.isArray(origins) ||
      !origins.length ||
      origins.length > 4
    )
      return reply(null, 400)
    const source = origins.map(({ commit, entry, path, device }) => {
      if (
        typeof commit !== 'string' ||
        !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(commit) ||
        commit !== origins[0].commit ||
        typeof path !== 'string' ||
        !/^\/[\w/-]{0,250}$/.test(path) ||
        typeof entry !== 'string' ||
        !/^(?:src\/)?app\/(?:[\w()[\].-]+\/)*page\.[jt]sx?$/.test(entry) ||
        badMedia(withoutLogin(path)) ||
        badMedia(entry) ||
        !['ordenador', 'móvil'].includes(device)
      )
        throw Error()
      return { commit, entry, path, device }
    })
    const shot = plan.shots[order - 1]
    if (shot && (source.length !== 1 || source[0].device !== shot.device)) return reply(null, 400)
    if (accessory !== accessoryFor(plan, order)) return reply(null, 400)
    if (
      accessory &&
      (source.length !== 1 || source[0].device !== (accessory === 'correo' ? 'móvil' : 'ordenador'))
    )
      return reply(null, 400)
    const bytes = Buffer.from(await request.arrayBuffer())
    if (bytes.length !== length) return reply(null, 400)
    const image = sharp(bytes, { limitInputPixels: 2560 * 1440 })
    const info = await image.metadata()
    if (
      info.format !== 'webp' ||
      info.width !== 2560 ||
      info.height !== 1440 ||
      (info.pages ?? 1) !== 1 ||
      info.exif ||
      info.xmp ||
      info.icc
    )
      return reply(null, 400)
    await image.raw().toBuffer()
    const hash = await stage(token, bytes, { order, caption, origins: source, kind, accessory })
    return reply({ hash })
  } catch {
    return reply(null, 409)
  }
}
