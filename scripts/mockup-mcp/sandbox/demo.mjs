// Copia local y desechable de un proyecto: clon de GitHub, base de datos en memoria y datos inventados.
// Nada de aquí conoce producción: el entorno se crea vacío, los .env no viajan y la app no tiene internet.
import { spawn, execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createServer } from 'node:net'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { pageRoutes } from './routes.mjs'

const run = promisify(execFile)
const windows = process.platform === 'win32'
export const home = () =>
  process.env.DEMO_HOME || join(process.env.LOCALAPPDATA || join(homedir(), '.cache'), 'portfolio-demos')
const slug = (repository) => repository.toLowerCase().replace('/', '--')
export const recipeFolder = (repository) =>
  join(process.env.DEMO_RECIPES || fileURLToPath(new URL('../demos/', import.meta.url)), slug(repository))
export const workFolder = (repository) => join(home(), slug(repository))

const freePort = () =>
  new Promise((done, fail) => {
    const server = createServer().once('error', fail)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => done(port))
    })
  })

// Solo lo imprescindible para arrancar un proceso. Ninguna clave de este ordenador llega a la app.
function bareEnv(extra) {
  const keep = ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'windir', 'ComSpec', 'PATHEXT', 'TEMP', 'TMP', 'NUMBER_OF_PROCESSORS', 'LANG']
  return { ...Object.fromEntries(keep.filter((k) => process.env[k]).map((k) => [k, process.env[k]])), ...extra }
}

export async function killTree(child) {
  if (!child?.pid || child.exitCode !== null) return
  if (windows) await run('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }).catch(() => {})
  else
    try {
      process.kill(-child.pid)
    } catch {}
}

async function gitFetch(repository, app) {
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository) || /^\.{1,2}$/.test(repository.split('/')[1]))
    throw Error('Repositorio no válido')
  const git = (...args) =>
    run('git', ['-c', 'core.hooksPath=' + join(app, '..', 'no-hooks'), '-c', 'core.symlinks=false', '-c', 'core.longpaths=true', ...args], {
      cwd: app,
      windowsHide: true,
      timeout: 180000,
      maxBuffer: 16000000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_LFS_SKIP_SMUDGE: '1' },
    })
  await mkdir(app, { recursive: true })
  try {
    if (!existsSync(join(app, '.git'))) await git('init', '--quiet')
    await git('fetch', '--quiet', '--depth=1', '--no-tags', 'https://github.com/' + repository + '.git', 'HEAD')
    await git('checkout', '--quiet', '--force', '--detach', 'FETCH_HEAD')
    // Vuelve al commit exacto. Se conservan las dependencias y la compilación, que tienen su propia huella.
    await git('clean', '-ffdxq', '-e', 'node_modules', '-e', '.next')
  } catch {
    throw Error('No se pudo clonar. Comprueba el acceso de Git local al repositorio de GitHub.')
  }
  const commit = (await git('rev-parse', 'HEAD')).stdout.trim()
  const files = (await git('ls-files', '-z')).stdout.split('\0').filter(Boolean)
  for (const name of files.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !/example|sample|template/i.test(f)))
    await rm(join(app, name), { force: true })
  return { commit, files }
}

function installer(app) {
  if (existsSync(join(app, 'pnpm-lock.yaml'))) return ['pnpm-lock.yaml', 'pnpm install --frozen-lockfile --ignore-scripts']
  if (existsSync(join(app, 'yarn.lock'))) return ['yarn.lock', 'yarn install --frozen-lockfile --ignore-scripts']
  if (existsSync(join(app, 'bun.lock'))) return ['bun.lock', 'bun install --frozen-lockfile --ignore-scripts']
  if (existsSync(join(app, 'package-lock.json')))
    return ['package-lock.json', 'npm ci --ignore-scripts --no-audit --no-fund --prefer-offline']
  throw Error('El repositorio necesita un archivo de bloqueo de dependencias')
}

// Variables que la app lee y la receta no define. Se rellenan con valores falsos para que arranque.
async function readVariables(app, files) {
  const names = new Set()
  for (const file of files.filter((f) => /\.(?:[jt]sx?|mjs)$/.test(f) && !/test|spec|^scripts\//.test(f)))
    for (const [, name] of (await readFile(join(app, file), 'utf8')).matchAll(/process\.env\.([A-Z][A-Z0-9_]+)/g)) names.add(name)
  for (const known of ['NODE_ENV', 'CI', 'PORT']) names.delete(known)
  return [...names].filter((n) => !n.startsWith('VERCEL')).sort()
}
const placeholder = (name, database) =>
  /DATABASE_URL|POSTGRES.*URL|DIRECT_URL/.test(name)
    ? database
    : /EMAIL/.test(name)
      ? 'demo@example.com'
      : /URL|HOST|ENDPOINT/.test(name)
        ? 'https://servicio-demo.invalid'
        : 'demo'

async function schemaSql(demo, choice, env) {
  const { app } = demo
  if (typeof choice === 'string' && /\bcreate\b/i.test(choice)) return choice
  const folders = choice && choice !== 'drizzle' ? [choice].flat() : choice ? [] : ['supabase/migrations', 'drizzle', 'db/migrations', 'prisma/migrations']
  for (const folder of folders) {
    const names = (await readdir(join(app, folder), { recursive: true }).catch(() => [])).filter((f) => f.endsWith('.sql')).sort()
    if (names.length) return (await Promise.all(names.map((n) => readFile(join(app, folder, n), 'utf8')))).join('\n;\n')
  }
  const cli = join(app, 'node_modules/drizzle-kit/bin.cjs')
  if (!existsSync(cli)) return ''
  const { stdout } = await run(process.execPath, [cli, 'export'], { cwd: app, env, windowsHide: true, timeout: 60000, maxBuffer: 16000000 })
  return stdout.slice(Math.max(0, stdout.search(/^(CREATE|DO)\b/m)))
}

const SUPABASE = `do $$ begin create role anon; create role authenticated; create role service_role; exception when duplicate_object then null; end $$;
create schema if not exists extensions; create schema if not exists auth; create schema if not exists storage;
create table if not exists auth.users(id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb, created_at timestamptz default now());
create or replace function auth.uid() returns uuid language sql as 'select null::uuid';
create or replace function auth.role() returns text language sql as 'select null::text';
create or replace function auth.jwt() returns jsonb language sql as $f$select '{}'::jsonb$f$;
create table if not exists storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table if not exists storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
`

export class Demo {
  constructor(repository) {
    this.repository = repository
    this.root = workFolder(repository)
    this.app = join(this.root, 'app')
    this.recipePath = recipeFolder(repository)
    this.step = 'En cola'
    this.closed = false
  }

  async command(line, { env, log = 'preparacion.log', timeout = 420000 }) {
    const child = spawn(line, { cwd: this.app, env, shell: true, windowsHide: true, detached: !windows })
    this.child = child
    let output = ''
    const keep = (d) => (output = (output + d).slice(-20000))
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    const timer = setTimeout(() => killTree(child), timeout)
    const code = await new Promise((done) => child.once('close', done).once('error', () => done(-1)))
    clearTimeout(timer)
    await writeFile(join(this.root, log), output)
    if (this.closed) throw Error('Demo cerrada')
    if (code) {
      const lines = output.replace(/\x1b\[[\d;]*m/g, '').split('\n').filter((l) => l.trim())
      const from = lines.findIndex((l) => /error/i.test(l))
      throw Error(this.step + ' ha fallado. ' + lines.slice(from < 0 ? -12 : from).slice(0, 14).join('\n'))
    }
    return output
  }

  async start() {
    const { app, root, repository } = this
    this.step = 'Clonando de GitHub'
    Object.assign(this, await gitFetch(repository, app))
    this.routes = pageRoutes(this.files)

    this.step = 'Leyendo la receta'
    const recipeFile = join(this.recipePath, 'demo.mjs')
    this.hasRecipe = existsSync(recipeFile)
    this.recipe = this.hasRecipe ? (await import(pathToFileURL(recipeFile).href + '?v=' + Date.now())).default : {}
    this.variables = await readVariables(app, this.files)

    const digest = async (paths) => {
      const hash = createHash('sha256')
      for (const path of paths) if (existsSync(path)) hash.update(await readFile(path))
      return hash.digest('hex')
    }
    const [lock, install] = installer(app)
    const deps = await digest([join(app, lock)])
    const stamps = join(root, 'huellas.json')
    const saved = JSON.parse(await readFile(stamps, 'utf8').catch(() => '{}'))
    if (saved.deps !== deps || !existsSync(join(app, 'node_modules'))) {
      this.step = 'Instalando dependencias'
      // Sin el .npmrc personal, que puede llevar credenciales.
      await this.command(install, { env: bareEnv({ USERPROFILE: homedir(), HOME: homedir(), LOCALAPPDATA: process.env.LOCALAPPDATA ?? '', APPDATA: process.env.APPDATA ?? '', npm_config_userconfig: join(root, 'npmrc-vacio') }) })
      await writeFile(stamps, JSON.stringify({ deps }))
      saved.build = undefined
    }

    this.step = 'Creando la base de datos de ejemplo'
    const port = await freePort()
    const database = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`
    this.web = await freePort()
    this.origin = 'http://127.0.0.1:' + this.web
    const blocked = join(root, 'bloqueados.log')
    const mocks = join(this.recipePath, 'mocks.mjs')
    const guard = new URL('./guard.mjs', import.meta.url).href
    await mkdir(join(root, 'home'), { recursive: true })
    this.env = bareEnv({
      ...Object.fromEntries(this.variables.map((name) => [name, placeholder(name, database)])),
      ...this.recipe.env,
      DATABASE_URL: database,
      USERPROFILE: join(root, 'home'),
      HOME: join(root, 'home'),
      TZ: 'Europe/Madrid',
      NEXT_TELEMETRY_DISABLED: '1',
      PORT: String(this.web),
      DEMO_BLOCKED: blocked,
      ...(existsSync(mocks) && { DEMO_MOCKS: pathToFileURL(mocks).href }),
      NODE_OPTIONS: '--import ' + guard,
    })
    this.db = await PGlite.create()
    await this.db.exec(SUPABASE)
    await this.db.exec(await schemaSql(this, this.recipe.schema, this.env))
    const seed = await this.recipe.seed?.({ now: new Date() })
    if (seed) await this.db.exec(seed)
    this.sockets = new PGLiteSocketServer({ db: this.db, port, host: '127.0.0.1', maxConnections: 50 })
    await this.sockets.start()

    const assets = join(this.recipePath, 'public')
    if (existsSync(assets)) await cp(assets, join(app, 'public'), { recursive: true, force: true })

    // La compilación guarda páginas con los datos dentro, así que caduca con la receta y con el día.
    const names = (await readdir(this.recipePath, { recursive: true }).catch(() => [])).filter((n) => /demo\.mjs|mocks\.mjs|^public/.test(n) && /\.\w+$/.test(n)).sort()
    const build = [this.commit, new Date().toDateString(), await digest([...names.map((n) => join(this.recipePath, n)), fileURLToPath(guard)])].join()
    if (saved.build !== build || !existsSync(join(app, '.next/BUILD_ID'))) {
      this.step = 'Compilando la web'
      await writeFile(blocked, '')
      await rm(join(app, '.next/cache/fetch-cache'), { recursive: true, force: true })
      await this.command(this.recipe.build ?? 'node node_modules/next/dist/bin/next build', { env: this.env })
      await writeFile(stamps, JSON.stringify({ deps, build }))
    }
    if (this.closed) throw Error('Demo cerrada')

    this.step = 'Arrancando la web'
    this.child = spawn(this.recipe.start ?? `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${this.web}`, {
      cwd: app,
      env: this.env,
      shell: true,
      windowsHide: true,
      detached: !windows,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let log = ''
    for (const stream of [this.child.stdout, this.child.stderr]) stream.on('data', (d) => (log = (log + d).slice(-8000)))
    this.log = () => log
    for (let i = 0; ; i++) {
      if (this.child.exitCode !== null || i > 240) throw Error('La web no arranca. ' + log.slice(-600))
      if (await fetch(this.origin, { redirect: 'manual', signal: AbortSignal.timeout(20000) }).then(() => true, () => false)) break
      await new Promise((r) => setTimeout(r, 250))
    }
    this.blocked = async () => [...new Set((await readFile(blocked, 'utf8').catch(() => '')).split('\n').filter(Boolean))]
    this.step = 'Lista'
    return this
  }

  async close() {
    this.closed = true
    await killTree(this.child)
    await this.sockets?.stop().catch(() => {})
    await this.db?.close().catch(() => {})
  }
}

/** Borra del disco el clon. Solo toca carpetas creadas por esta herramienta. */
export async function forget(repository) {
  const path = resolve(workFolder(repository))
  if (!path.startsWith(resolve(home()))) throw Error('Carpeta ajena')
  await rm(path, { recursive: true, force: true, maxRetries: 3 })
}
