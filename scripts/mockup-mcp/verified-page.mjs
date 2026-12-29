import { build } from 'esbuild'
import { posix } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { compile } from 'tailwindcss'
import { Scanner } from '@tailwindcss/oxide'

const base = fileURLToPath(new URL('.', import.meta.url))
const libs = new Set([
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  'next/link',
  'next/image',
  '@tabler/icons-react',
  '@react-oauth/google',
  'framer-motion',
  'date-fns',
  'date-fns/locale',
  'date-fns-tz',
  'clsx',
  'tailwind-merge',
  'sonner',
])
const bridges = {
  'next/navigation':
    "export const useRouter=()=>({push:url=>location.assign(url),refresh:()=>location.reload()});export function redirect(){throw Error('Redirección no compatible')}",
  'next/headers': "export async function headers(){return new Headers({'x-pathname':location.pathname})}",
  'next/font/google': "export const Inter=()=>({className:'offline-inter'})",
  '@vercel/analytics/next': 'export const Analytics=()=>null',
  '@vercel/speed-insights/next': 'export const SpeedInsights=()=>null',
}
const dataModules = new Set([
  '@/lib/supabase/server',
  ...['settings', 'booking', 'documents', 'calendar', 'auth', 'portal-appointments'].map(
    (n) => '@/lib/actions/' + n,
  ),
])
const extensions = ['', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.json']
function resolveSource(demo, path) {
  for (const name of [path, path + '/index'])
    for (const ext of extensions) {
      const file = name + ext
      if (demo.tree.has(file) && /\.(?:[jt]sx?|mjs|json|css)$/.test(file)) return file
    }
  throw Error('Módulo sin verificar: ' + path)
}
async function styles(css, sources) {
  if (/@(plugin|config|source)\b/.test(css)) throw Error('CSS externo no compatible')
  if (!/@import\s+["']tailwindcss["']/.test(css)) return css
  const framework = await readFile(fileURLToPath(import.meta.resolve('tailwindcss/index.css')), 'utf8')
  const compiler = await compile(css.replace(/@import\s+["']tailwindcss["'];?/, () => framework))
  const scanner = new Scanner({ sources: [] })
  return compiler.build(scanner.scanFiles(sources))
}

export async function buildPage(demo, entry) {
  const layouts = []
  const parts = entry.split('/')
  for (let i = parts.indexOf('app') + 1; i < parts.length; i++) {
    const stem = parts.slice(0, i).join('/') + '/layout'
    const layout = extensions
      .slice(1, 5)
      .map((ext) => stem + ext)
      .find((name) => demo.tree.has(name))
    if (layout) layouts.push(layout)
  }
  const imports = [entry, ...layouts.reverse()]
  const root = layouts.some((n) => /^(src\/)?app\/layout\./.test(n))
  const sources = [],
    css = []
  const bootstrap =
    imports.map((file, i) => 'import View' + i + ' from ' + JSON.stringify('git:' + file)).join('\n') +
    `\nimport React from 'react'
 import {createRoot} from 'react-dom/client'
 async function mount(){
 let children
 for(const View of [${imports.map((_, i) => 'View' + i).join(',')}]){
 const props={children,params:Promise.resolve({}),searchParams:Promise.resolve({})}
 children=View.constructor.name==='AsyncFunction'?await View(props):React.createElement(View,props)
 }
 createRoot(${root ? 'document' : "document.getElementById('root')"}).render(React.createElement(React.Fragment,null,
 React.createElement('link',{rel:'stylesheet',href:'/demo.css',precedence:'app'}),children))
 }
 mount()`
  const result = await build({
    stdin: { contents: bootstrap, resolveDir: base },
    bundle: true,
    format: 'esm',
    target: 'esnext',
    jsx: 'automatic',
    write: false,
    logLevel: 'silent',
    platform: 'browser',
    define: {
      'process.env.__NEXT_IMAGE_OPTS': JSON.stringify({
        deviceSizes: [390, 640, 1024, 1440, 1920],
        imageSizes: [32, 64, 128, 256],
        loader: 'default',
        path: '/_next/image',
        unoptimized: true,
      }),
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID': '"offline"',
      'process.env': '{}',
    },
    plugins: [
      {
        name: 'commit',
        setup(b) {
          b.onResolve({ filter: /.*/ }, (args) => {
            const { path, namespace, importer, kind } = args
            if (importer !== '<stdin>' && namespace !== 'git') return
            if (importer === '<stdin>' && path.startsWith('git:')) return { namespace: 'git', path: path.slice(4) }
            if (dataModules.has(path)) return { path: base + 'offline-data.mjs' }
            if (Object.hasOwn(bridges, path)) return { namespace: 'bridge', path }
            if (libs.has(path)) return b.resolve(path, { resolveDir: base, kind })
            if (!path.startsWith('@/') && !path.startsWith('.')) throw Error('Dependencia no compatible: ' + path)
            const local = path.startsWith('@/')
              ? (entry.startsWith('src/') ? 'src/' : '') + path.slice(2)
              : posix.join(posix.dirname(importer), path)
            return { namespace: 'git', path: resolveSource(demo, local) }
          })
          b.onLoad({ filter: /.*/, namespace: 'bridge' }, ({ path }) => ({ contents: bridges[path] }))
          b.onLoad({ filter: /.*/, namespace: 'git' }, async ({ path }) => {
            const contents = (await demo.read(path)).toString()
            const extension = posix.extname(path).slice(1)
            if (extension === 'css') {
              if (path.endsWith('.module.css')) throw Error('CSS modular no compatible')
              css.push(contents)
              return { contents: '', loader: 'js' }
            }
            sources.push({ content: contents, extension })
            return { contents, loader: extension === 'mjs' ? 'js' : extension }
          })
        },
      },
    ],
  })
  let style = await styles(css.join('\n'), sources)
  if (sources.some((s) => s.content.includes('next/font/google')))
    style += '\n@font-face{font-family:Inter;src:url(/inter.woff2)}.offline-inter{font-family:Inter,sans-serif}'
  const html =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script type="module" src="/demo.js"></script></head><body><div id="root"></div></body></html>'
  return new Map([
    ['index.html', { body: html, contentType: 'text/html; charset=utf-8' }],
    ['/demo.js', { body: Buffer.from(result.outputFiles[0].contents), contentType: 'text/javascript' }],
    ['/demo.css', { body: style, contentType: 'text/css; charset=utf-8' }],
    [
      '/inter.woff2',
      {
        body: await readFile(
          fileURLToPath(import.meta.resolve('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')),
        ),
        contentType: 'font/woff2',
      },
    ],
  ])
}
