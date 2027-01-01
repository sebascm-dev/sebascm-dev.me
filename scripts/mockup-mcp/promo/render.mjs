// Del plan a la imagen. El vídeo se monta mudo: el sonido va aparte y se puede cambiar sin repetirlo.
import { bundle } from '@remotion/bundler'
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { mkdir, rm } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

/** Los iconos de `pains` viajan ya dibujados: así no se empaquetan los cinco mil. */
export async function icons(film) {
  for (const scene of film.scenes) for (const item of scene.items ?? []) {
    const { default: Icon } = await import(`@tabler/icons-react/dist/esm/icons/${item.icon}.mjs`).catch(() => { throw Error(`No existe el icono ${item.icon}. Búscalo en tabler.io/icons.`) })
    item.svg = renderToStaticMarkup(createElement(Icon, { size: '100%', stroke: 1.5 }))
  }
  return film
}

export async function open(film, assets) {
  await ensureBrowser()
  await sharp({ create: { width: 512, height: 512, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 46 } } }).greyscale().png().toFile(join(assets, 'grano.png'))
  const serveUrl = await bundle({ entryPoint: join(import.meta.dirname, 'studio/index.jsx'), publicDir: assets, onProgress: () => {} })
  const inputProps = { film: await icons(film) }
  const composition = await selectComposition({ serveUrl, id: 'promo', inputProps })
  return { serveUrl, composition, inputProps, chromiumOptions: { gl: 'angle' }, timeoutInMilliseconds: 90000, close: () => rm(serveUrl, { recursive: true, force: true }) }
}

/** Cuadros sueltos en una hoja, con su segundo. */
export async function sheet(studio, film, times, file, { columns = 4, width = 480 } = {}) {
  const height = Math.round(width * 0.5625), options = { ...studio, close: undefined }
  const queue = times.map((t, i) => [t, i]), tiles = []
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let next; (next = queue.shift()); ) {
      const [t, i] = next
      const { buffer } = await renderStill({ ...options, frame: Math.min(film.frames - 1, Math.round(t * 60)), imageFormat: 'jpeg', jpegQuality: 90, scale: Math.min(1, Math.max(0.5, width / 1920)) })
      const label = Buffer.from(`<svg width="92" height="26"><rect width="92" height="26" rx="6" fill="#000a"/><text x="8" y="19" font-family="Arial" font-size="16" fill="#fff">${t.toFixed(2)} s</text></svg>`)
      tiles.push({ input: await sharp(buffer).resize(width, height).composite([{ input: label, left: 6, top: 6 }]).toBuffer(), left: (i % columns) * (width + 6), top: Math.floor(i / columns) * (height + 6) })
    }
  }))
  await sharp({ create: { width: Math.min(columns, times.length) * (width + 6) - 6, height: Math.ceil(times.length / columns) * (height + 6) - 6, channels: 3, background: '#666' } }).composite(tiles).jpeg({ quality: 88 }).toFile(file)
  return file
}

export async function picture(studio, output, { progress = () => {}, signal } = {}) {
  await mkdir(join(output, '..'), { recursive: true })
  const options = { ...studio, close: undefined }
  await renderMedia({
    ...options, codec: 'h264', muted: true, crf: 15, x264Preset: 'medium', pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 96, outputLocation: output,
    // La mitad del equipo: se puede seguir trabajando mientras monta.
    concurrency: Math.max(2, Math.floor(availableParallelism() / 2)), onProgress: ({ progress: p }) => progress(p),
    cancelSignal: (stop) => signal?.addEventListener('abort', stop, { once: true }),
  })
  return output
}
