import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm } from 'node:fs/promises'
import { buildPage } from './verified-page.mjs'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'

export const demoOrigin = 'https://portfolio-demo.invalid'
const prefix = 'portfolio-captures-'

export async function disposeDemo(demo) {
  if (demo && dirname(demo.root) === tmpdir() && basename(demo.root).startsWith(prefix)) {
    await rm(demo.root, { recursive: true, force: true, maxRetries: 3 })
  }
}

export async function cloneDemo(repository, run = promisify(execFile)) {
  if (!/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository) || /^\.{1,2}$/.test(repository.split('/')[1]))
    throw Error('Repositorio no válido')
  const root = await mkdtemp(join(tmpdir(), prefix))
  const source = join(root, 'source')
  try {
    await run(
      'git',
      [
        '-c',
        'core.hooksPath=' + join(root, 'no-hooks'),
        '-c',
        'core.symlinks=false',
        'clone',
        '--bare',
        '--quiet',
        '--depth=1',
        '--no-tags',
        '--single-branch',
        '--',
        'https://github.com/' + repository + '.git',
        source,
      ],
      {
        cwd: root,
        windowsHide: true,
        timeout: 90000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_LFS_SKIP_SMUDGE: '1' },
      },
    )
    const git = async (...args) =>
      (
        await run('git', ['--no-replace-objects', ...args], {
          cwd: source,
          windowsHide: true,
          encoding: 'buffer',
          timeout: 15000,
          maxBuffer: 16000000,
        })
      ).stdout
    const commit = (await git('rev-parse', '--verify', 'HEAD^{commit}')).toString().trim()
    const tree = new Map()
    for (const entry of (await git('ls-tree', '-rz', commit)).toString().split('\0')) {
      const match = /^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(entry)
      if (match) tree.set(match[2], match[1])
    }
    const blobs = new Map()
    function read(path) {
      const oid = tree.get(path)
      if (!oid) throw Error('Archivo ausente del commit')
      if (!blobs.has(oid)) blobs.set(oid, git('cat-file', 'blob', oid))
      return blobs.get(oid)
    }
    const routes = new Map()
    for (const name of tree.keys()) {
      const match = /^(?:src\/)?app\/((?:[\w()-]+\/)*)page\.[jt]sx?$/.exec(name)
      if (!match) continue
      const path =
        '/' +
        match[1]
          .split('/')
          .filter((p) => p && !p.startsWith('('))
          .join('/')
      if (routes.has(path)) throw Error('Ruta ambigua')
      routes.set(path, name)
    }
    return { root, commit, tree, read, routes }
  } catch {
    await disposeDemo({ root })
    throw Error('No se pudo clonar. Comprueba el acceso de Git local al repositorio de GitHub.')
  }
}

export async function readDemo(demo, path) {
  const entry = demo.routes.get(path)
  if (!entry) throw Error('La ruta no tiene una página original compatible en el commit')
  const files = await buildPage(demo, entry)
  return { path, entry, files, demo }
}

export async function serveDemo(route, loaded) {
  const request = route.request()
  const url = new URL(request.url())
  if (!loaded || url.origin !== demoOrigin || request.method() !== 'GET') return route.abort()
  if (url.pathname === '/_next/image' && request.resourceType() === 'image') {
    const original = url.searchParams.get('url')
    if (!original?.startsWith('/') || original.startsWith('//')) return route.abort()
    url.pathname = original
    url.search = ''
  }
  if (url.search) return route.abort()
  const { path, files, demo } = loaded
  const document = request.resourceType() === 'document'
  if (document && (url.pathname !== path || request.frame().parentFrame())) return route.abort()
  let file = files.get(document ? 'index.html' : url.pathname)
  if (!file && request.resourceType() === 'image' && /\.(webp|png|jpe?g|svg|gif|avif)$/i.test(url.pathname)) {
    const name = 'public' + decodeURIComponent(url.pathname)
    if (demo.tree.has(name))
      file = {
        body: await demo.read(name),
        contentType: 'image/' + name.split('.').pop().replace(/^svg$/, 'svg+xml').replace(/^jpg$/, 'jpeg'),
      }
  }
  if (!file) return route.abort()
  return route.fulfill({
    ...file,
    headers: {
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'",
      'X-DNS-Prefetch-Control': 'off',
      'Cache-Control': 'no-store',
    },
  })
}
