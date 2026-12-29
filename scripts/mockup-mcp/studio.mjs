import { build } from 'esbuild'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { fileURLToPath } from 'node:url'
import { resolve, sep } from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const assets = resolve(root, 'public')
const origin = 'http://studio.invalid'

// Only bundle the trusted portfolio renderer, never files from the cloned app.
export async function openStudio(page) {
  const [js, css] = await Promise.all([
    build({
      absWorkingDir: root,
      stdin: {
        contents: `import {createRoot} from 'react-dom/client'
          import Renderer from './src/app/mockup-render/Renderer'
          createRoot(document.querySelector('main')).render(<Renderer />)`,
        loader: 'tsx',
        resolveDir: root,
      },
      alias: { '@': resolve(root, 'src') },
      define: { 'process.env.NODE_ENV': '"production"' },
      outfile: 'studio.js',
      jsx: 'automatic',
      bundle: true,
      minify: true,
      write: false,
    }),
    postcss([tailwind({ base: root })]).process(
      '@import "tailwindcss" source(none); @source "./src/app/(admin)/admin/mockups"; @source "./src/lib/mockup";',
      { from: resolve(root, 'studio.css') },
    ),
  ])
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><main></main>' })
    const path = resolve(assets, '.' + decodeURIComponent(url.pathname))
    if (!path.startsWith(assets + sep)) return route.abort()
    try {
      await route.fulfill({ path })
    } catch {
      await route.abort()
    }
  })
  await page.goto(origin)
  await page.addStyleTag({ content: css.css })
  await page.addStyleTag({ content: js.outputFiles.find((f) => f.path.endsWith('.css')).text })
  await page.addScriptTag({ content: js.outputFiles.find((f) => f.path.endsWith('.js')).text })
}
