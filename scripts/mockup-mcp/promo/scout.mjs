// Reconocimiento: todas las pantallas de la app en una hoja, con las piezas que se pueden sacar numeradas.
// Sin esto se elige a ciegas qué enseñar.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { allowed } from '../sandbox/routes.mjs'
import { openPage, outline, visit } from '../sandbox/stage.mjs'
import { VIEWS } from './capture.mjs'

/** Tarjetas, botones y fichas con borde propio. Devuelve un selector que solo señala a esa. */
const findPieces = () => {
  const seen = []
  const quote = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 34).replace(/'/g, "\\'")
  const unique = (el) => {
    if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id)
    const names = [...el.classList].filter((c) => /^[a-z][\w-]*$/i.test(c)).slice(0, 2)
    const base = el.tagName.toLowerCase() + names.map((c) => '.' + c).join('')
    const all = [...document.querySelectorAll(base)].filter((e) => e.getClientRects().length)
    return all.length === 1 ? base : `${base} >> nth=${all.indexOf(el)}`
  }
  for (const el of document.body.querySelectorAll('*')) {
    const b = el.getBoundingClientRect(), s = getComputedStyle(el)
    if (b.width < 64 || b.height < 34 || b.width > innerWidth - 4 || b.height > innerHeight * 0.72 || b.top < -2 || b.left < -2 || b.right > innerWidth + 2 || b.bottom > innerHeight + 2 || s.visibility === 'hidden' || s.opacity === '0') continue
    // El color puede venir en rgb, oklch o lab. Transparente es siempre alfa 0.
    const solid = !/^transparent$|[,/] 0\)$/.test(s.backgroundColor) || s.backgroundImage !== 'none'
    if (!solid || (parseFloat(s.borderTopLeftRadius) < 6 && s.boxShadow === 'none')) continue
    if (seen.some((p) => Math.abs(p.x - b.x) + Math.abs(p.y - b.y) + Math.abs(p.w - b.width) + Math.abs(p.h - b.height) < 24)) continue
    seen.push({ x: b.x, y: b.y, w: Math.round(b.width), h: Math.round(b.height), selector: unique(el), text: quote(el.innerText || el.getAttribute('aria-label') || '') })
  }
  return seen.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 9)
}

const label = (w, h, text, color = '#fff') =>
  Buffer.from(`<svg width="${w}" height="${h}"><text x="8" y="${h - 9}" font-family="Arial" font-size="19" font-weight="700" fill="${color}">${text.replace(/[<&]/g, ' ')}</text></svg>`)

// Lo que apenas se enseña en un promo va al final: así el límite de pantallas no deja fuera la app.
const DULL = [/login|sign-?in|acceso|auth/i, /legal|priva|terms|terminos|condiciones|cookies|error|forgot|recover|reset|password|verify|callback|regist|sign-?up/i]
export const order = (paths) => {
  const rank = (p) => (DULL[1].test(p) ? 2 : DULL[0].test(p) ? 1 : 0)
  return [...paths].sort((a, b) => rank(a) - rank(b))
}

export async function scout({ demo, paths, device = 'móvil', folder }) {
  paths ??= order(demo.routes.map((r) => r.path).filter((p) => !p.includes('[') && allowed(new URL(p, demo.origin), demo.origin))).slice(0, 28)
  const { width, height } = VIEWS[device]
  const found = [], elsewhere = []
  const queue = [...paths]
  // Cuatro pestañas a la vez: rápido y sin ahogar a la web.
  await Promise.all(Array.from({ length: 4 }, async () => {
    const page = await openPage(demo, device, { viewport: { width, height }, deviceScaleFactor: 1.5 })
    for (let path; (path = queue.shift()); ) {
      try {
        await visit(page, demo, path)
        await new Promise((r) => setTimeout(r, 900))
        const at = new URL(page.url()).pathname
        if (!allowed(page.url(), demo.origin) || (at !== path && (paths.includes(at) || found.some((f) => f.path === at)))) { elsewhere.push(`${path} → ${at}`); continue }
        const pieces = await page.evaluate(findPieces)
        const { title, headings, controls } = await outline(page)
        found.push({ path: at, title, headings: headings.slice(0, 6), controls: controls.slice(0, 14), pieces, image: await page.screenshot({ type: 'jpeg', quality: 84 }) })
      } catch (error) {
        found.push({ path, error: error.message.split('\n')[0] })
      }
    }
    await page.context().close()
  }))
  const good = found.filter((f) => f.image).sort((a, b) => paths.indexOf(a.path) - paths.indexOf(b.path)).slice(0, 20)
  const tw = device === 'móvil' ? 390 : 800, th = Math.round(tw * height / width), columns = device === 'móvil' ? 5 : 2, head = 34
  const tiles = await Promise.all(good.map(async (f, i) => {
    const marks = f.pieces.map((p, n) => {
      const k = tw / width, x = p.x * k, y = p.y * k
      return `<rect x="${x}" y="${y}" width="${p.w * k}" height="${p.h * k}" rx="6" fill="none" stroke="#ff2d78" stroke-width="2"/><circle cx="${x + 12}" cy="${y + 12}" r="12" fill="#ff2d78"/><text x="${x + 12}" y="${y + 18}" text-anchor="middle" font-family="Arial" font-size="16" font-weight="700" fill="#fff">${n + 1}</text>`
    }).join('')
    const marked = await sharp(f.image).resize(tw, th).composite([{ input: Buffer.from(`<svg width="${tw}" height="${th}">${marks}</svg>`) }]).png().toBuffer()
    const input = await sharp(marked).extend({ top: head, background: '#16181d' }).png().toBuffer()
    return { input: await sharp(input).composite([{ input: label(tw, head, f.path), left: 0, top: 0 }]).png().toBuffer(), left: (i % columns) * (tw + 12), top: Math.floor(i / columns) * (th + head + 12) }
  }))
  if (!tiles.length) throw Error('No se ha podido abrir ninguna pantalla')
  await mkdir(folder, { recursive: true })
  const sheet = join(folder, `pantallas-${device === 'móvil' ? 'movil' : 'ordenador'}.jpg`)
  await sharp({ create: { width: Math.min(columns, tiles.length) * (tw + 12) - 12, height: Math.ceil(tiles.length / columns) * (th + head + 12) - 12, channels: 3, background: '#3a3f4a' } }).composite(tiles).jpeg({ quality: 84 }).toFile(sheet)
  return {
    sheet,
    screens: good.map(({ path, title, headings, controls, pieces }) => ({ path, title, headings, controls, pieces: pieces.map((p, i) => `${i + 1} · ${p.selector} · ${p.w}×${p.h} · «${p.text}»`) })),
    redirected: elsewhere.length ? elsewhere : undefined,
    missing: demo.routes.filter((r) => r.path.includes('[')).map((r) => r.path), // necesitan un identificador: pásalas en paths
    failures: found.filter((f) => f.error).map((f) => f.path + ': ' + f.error),
  }
}
