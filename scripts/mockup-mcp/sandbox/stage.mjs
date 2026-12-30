// El navegador que mira la demo. Solo puede hablar con la web clonada, y nunca entra en zonas internas.
import { chromium } from 'playwright-core'
import { allowed, entryFor } from './routes.mjs'

// Con la gráfica de verdad: las escenas WebGL se ven y se mueven como en un ordenador normal.
const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars']
let browser

export async function chrome() {
  if (!browser?.isConnected())
    browser = await chromium.launch({
      channel: process.env.MOCKUP_BROWSER || 'chrome',
      args: process.platform === 'win32' ? GPU : ['--hide-scrollbars'],
    })
  return browser
}
export async function closeChrome() {
  const old = browser
  browser = undefined
  await old?.close().catch(() => {})
}

export const SCREENS = {
  ordenador: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 },
  // Lo que queda libre entre la isla dinámica y el borde inferior de un móvil de 390 × 844.
  móvil: { viewport: { width: 390, height: 782 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
}

export async function openPage(demo, device, options = {}) {
  const context = await (await chrome()).newContext({
    ...SCREENS[device],
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    serviceWorkers: 'block',
    acceptDownloads: false,
    ...options,
  })
  await context.route('**/*', (route) => {
    const url = route.request().url()
    return allowed(url, demo.origin) ? route.continue() : route.abort()
  })
  await context.routeWebSocket('**/*', (ws) => ws.close())
  const page = await context.newPage()
  page.setDefaultTimeout(9000)
  page.on('popup', (p) => p.close())
  page.on('dialog', (d) => d.dismiss().catch(() => {}))
  return page
}

/** Espera a que la pantalla esté entera: datos, fuentes, imágenes visibles y lo que pida la receta. */
export async function settle(page, demo) {
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {})
  if (demo.recipe.ready) await page.waitForFunction(demo.recipe.ready, null, { timeout: 12000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    const seen = [...document.images].filter((image) => {
      const box = image.getBoundingClientRect()
      return box.width && box.bottom > 0 && box.top < innerHeight
    })
    await Promise.all(seen.map((image) => image.decode().catch(() => {})))
  })
}

export async function visit(page, demo, path) {
  const url = new URL(path, demo.origin)
  if (!allowed(url, demo.origin)) throw Error('Ruta fuera del producto permitido')
  const response = await page.goto(url.href, { timeout: 30000, waitUntil: 'domcontentloaded' })
  if (!response?.ok()) throw Error('La pantalla ' + path + ' responde ' + response?.status())
  await settle(page, demo)
}

export function whereIs(page, demo) {
  if (!allowed(page.url(), demo.origin)) throw Error('Ruta no permitida')
  const { pathname } = new URL(page.url())
  const entry = entryFor(demo.routes, pathname)
  if (!entry) throw Error('La pantalla no corresponde a una página del commit')
  return { path: pathname, entry }
}

/** Selectores que se pueden pulsar en la pantalla, para no ir a ciegas. */
export function outline(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const box = el.getBoundingClientRect()
      return box.width > 2 && box.height > 2 && getComputedStyle(el).visibility !== 'hidden'
    }
    const clean = (value) => (value ?? '').replace(/\s+/g, ' ').trim().slice(0, 70)
    const controls = [...document.querySelectorAll('a,button,input,select,textarea,[role=tab],[role=button]')]
      .filter(visible)
      .slice(0, 60)
      .map((el) => {
        const name = clean(el.getAttribute('aria-label') || el.innerText || el.placeholder || el.name)
        const role = el.getAttribute('role') || { A: 'link', BUTTON: 'button' }[el.tagName] || el.tagName.toLowerCase()
        return `${role} «${name}» y=${Math.round(el.getBoundingClientRect().top + scrollY)}`
      })
    return {
      title: document.title,
      headings: [...document.querySelectorAll('h1,h2,h3')].filter(visible).map((h) => clean(h.innerText)).slice(0, 25),
      controls,
      height: document.documentElement.scrollHeight,
    }
  })
}
