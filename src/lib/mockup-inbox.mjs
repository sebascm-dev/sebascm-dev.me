import { randomBytes, createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile, unlink, rmdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const root = () => join(homedir(), '.portfolio-mockups', 'inbox')
const valid = (id) => typeof id === 'string' && /^[a-f0-9]{48}$/.test(id)
function folder(id) {
  if (!valid(id)) throw Error('Código de sesión inválido')
  return join(root(), id)
}
export function localOrigin(value) {
  const u = new URL(value)
  if (
    u.protocol !== 'http:' ||
    !['localhost', '127.0.0.1'].includes(u.hostname) ||
    !u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== '/'
  )
    throw Error('Usa http://localhost:puerto')
  return u.origin
}
export async function beginJob(plan) {
  const id = randomBytes(24).toString('hex')
  const target = plan.repository ? undefined : localOrigin(plan.target),
    studio = localOrigin(plan.studio)
  if (target && new URL(target).port === new URL(studio).port) throw Error('Usa un puerto de prueba distinto')
  await mkdir(folder(id), { recursive: true, mode: 0o700 })
  const job = { ...plan, target, studio, expires: Date.now() + (plan.reviewOnly ? 7 * 86400000 : 7200000) }
  await writeFile(join(folder(id), 'plan.json'), JSON.stringify(job), { mode: 0o600, flag: 'wx' })
  return id
}
export async function readJob(id) {
  const job = JSON.parse(await readFile(join(folder(id), 'plan.json'), 'utf8'))
  if (job.expires <= Date.now()) throw Error('Sesión caducada')
  return job
}
const entry = /^[0-9a-f]{64}\.json$/
export async function gallery(id) {
  await readJob(id)
  const files = (await readdir(folder(id))).filter((f) => entry.test(f))
  const items = await Promise.all(files.map(async (f) => JSON.parse(await readFile(join(folder(id), f), 'utf8'))))
  return items.sort((a, b) => a.order - b.order)
}
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
export async function stage(id, bytes, meta) {
  const plan = await readJob(id)
  if (
    plan.requireOrigin &&
    (!Array.isArray(meta.origins) ||
      !meta.origins.length ||
      meta.origins.some(
        (o) =>
          !/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(o.commit) ||
          !o.path?.startsWith('/') ||
          !/^(?:src\/)?app\/(?:[\w()[\].-]+\/)*page\.[jt]sx?$/.test(o.entry),
      ))
  )
    throw Error('Falta el origen de la captura')
  const items = await gallery(id)
  const hash = digest(bytes)
  const duplicate = items.find((item) => item.hash === hash)
  if (duplicate && duplicate.order === meta.order) return hash
  if (duplicate) throw Error('Esta propuesta ya cubre otro punto del plan')
  if (items.some((item) => item.order === meta.order))
    throw Error('Ya hay una propuesta para este punto. Revísala antes de reemplazarla.')
  if (items.length >= 32 || bytes.length > 4000000) throw Error('Límite de 32 archivos de hasta 4 MB')
  const path = join(folder(id), hash)
  await writeFile(path + '.webp', bytes, { mode: 0o600 })
  await writeFile(path + '.json', JSON.stringify({ ...meta, hash }), { mode: 0o600 })
  return hash
}
export async function asset(id, hash) {
  const item = (await gallery(id)).find((i) => i.hash === hash)
  if (!item || !entry.test(hash + '.json')) throw Error('Imagen desconocida')
  const bytes = await readFile(join(folder(id), hash + '.webp'))
  if (digest(bytes) !== hash) throw Error('Imagen modificada')
  return { item, bytes }
}
export async function discard(id, hash) {
  await asset(id, hash)
  await unlink(join(folder(id), hash + '.json'))
  await unlink(join(folder(id), hash + '.webp'))
}
export async function closeJob(id) {
  const dir = folder(id)
  for (const name of await readdir(dir)) {
    if (name === 'plan.json' || /^[0-9a-f]{64}\.(webp|json)$/.test(name)) await unlink(join(dir, name))
  }
  await rmdir(dir)
}
export async function purgeExpired() {
  for (const id of (await readdir(root()).catch(() => [])).filter(valid)) {
    const plan = await readFile(join(folder(id), 'plan.json'), 'utf8').catch(() => null)
    if (plan && JSON.parse(plan).expires <= Date.now()) await closeJob(id).catch(() => {})
  }
}

export async function savedBatch(projectId) {
  for (const token of (await readdir(root()).catch(() => [])).filter(valid)) {
    const plan = await readJob(token).catch(() => null)
    if (!plan?.reviewOnly || plan.projectId !== projectId) continue
    const count = (await gallery(token)).length
    if (count)
      return {
        token,
        count,
        expires: plan.expires,
        target: 'Lote local de demostración',
        interactive: false,
        reviewOnly: true,
      }
  }
  return null
}
