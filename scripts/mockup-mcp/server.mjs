import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { chromium } from 'playwright-core'
import { openStudio } from './studio.mjs'
import { z } from 'zod'
import { composition, accentHue, tones, artDirection } from './composition.mjs'
import sharp from 'sharp'
import { randomBytes, createHash } from 'node:crypto'
import { localOrigin } from '../../src/lib/mockup-inbox.mjs'
import { accessoryFor } from '../../src/lib/mockup-accessory.mjs'
import { readJob, gallery, stage } from './transport.mjs'

import { cloneDemo, readDemo, serveDemo, disposeDemo, demoOrigin } from './demo.mjs'
let demo, files
async function finishDemo() {
  if (!demo) return
  await page?.close().catch(() => {})
  page = undefined
  files = undefined
  await disposeDemo(demo)
  demo = undefined
}

const mcp = new McpServer({ name: 'portfolio-mockups', version: '1.0.0' })
const session = z.string().regex(/^(?:[a-f0-9]{48}|mcp1_[a-f0-9]{64})$/)
const ref = z.string().length(8)
const device = z.enum(['ordenador', 'móvil'])
let browser, renderer, current, page, lastDevice, backdrop
const media = new Map()
const json = (value) => ({ type: 'text', text: JSON.stringify(value) })
async function preview(id, detail = false) {
  const file = media.get(id)
  if (!file) throw Error('Referencia desconocida')
  const image = sharp(file.bytes)
  const { width, height } = await image.metadata()
  const data = await image
    .resize({ width: detail ? 1152 : 448, height: detail ? 1120 : 448, fit: 'inside', withoutEnlargement: true })
    .png()
    .toBuffer()
  file.seen = true
  return [
    json({ id, kind: file.kind, origins: file.origins, width, height }),
    { type: 'image', mimeType: 'image/png', data: data.toString('base64') },
  ]
}
function keep(bytes, kind, device, signature, origins = [], accessory) {
  if (bytes.length > 4000000 || media.size >= 48) throw Error('Límite de archivos')
  const id = randomBytes(6).toString('base64url')
  media.set(id, { bytes, kind, device, signature, origins, seen: false, accessory })
  return id
}
async function chrome() {
  if (!browser?.isConnected()) browser = await chromium.launch({ channel: process.env.MOCKUP_BROWSER || 'chrome' })
  return browser
}
async function studio(job) {
  if (!renderer || renderer.isClosed()) {
    const p = await (await chrome()).newPage()
    try {
      if (job.repository) await openStudio(p)
      else await p.goto(localOrigin(job.studio) + '/mockup-render', { timeout: 60000 })
      await p.waitForFunction(() => window.mockupStudio?.looks.length)
      renderer = p
    } catch (e) {
      await p.close()
      throw e
    }
  }
  return renderer
}
let busy = false
// Cierra la demo también si el editor revoca el acceso mientras el cliente sigue abierto.
const watch = setInterval(async () => {
  if (!current || busy || (!demo && !browser)) return
  const token = current
  try {
    await readJob(token)
  } catch {
    if (current !== token || busy) return
    await finishDemo()
    current = undefined
    media.clear()
    const old = browser
    browser = page = renderer = undefined
    await old?.close().catch(() => {})
  }
}, 5000)
watch.unref()
function tool(name, description, schema, fn) {
  mcp.registerTool(
    name,
    { description, inputSchema: name === 'get_project_brief' ? { session } : schema },
    async (args) => {
      if (busy) return { isError: true, content: [json('Espera a que termine la operación anterior.')] }
      busy = true
      try {
        args.session ??= current
        if (!args.session) throw Error('Empieza con get_project_brief')
        const job = await readJob(args.session)
        if (job.reviewOnly) throw Error('Lote cerrado. Solo disponible para revisión en Galería.')
        if (current !== args.session) {
          if (name !== 'get_project_brief') throw Error('Inicia la sesión con get_project_brief')
          await finishDemo()
          await page?.close()
          await renderer?.close()
          renderer = page = undefined
          current = args.session
          media.clear()
          backdrop = undefined
        }
        const content = await fn(args, job)
        await readJob(args.session)
        return { content }
      } catch (e) {
        const reason = e.code === 'ENOENT' ? 'Sesión no disponible' : e.message.split('\n')[0].slice(0, 160)
        return { isError: true, content: [json(reason)] }
      } finally {
        busy = false
      }
    },
  )
}
tool(
  'get_project_brief',
  'Abre la sesión del proyecto. Lee plan, dispositivos, material a evitar y propuestas.',
  {},
  async (_, job) => {
    const { title, shots = [], mockups = [], existing, expires, target, interactive } = job
    return [
      json({
        title,
        project: job.projectId,
        format: 'Mockups 16:9 horizontales a 2560 × 1440. Escritorio completo, móvil entero en vertical.',
        shots: shots.map((s, i) => ({ ...s, order: i + 1 })),
        mockups: mockups.map((idea, i) => {
          const order = i + 1 + shots.length
          const accessory = accessoryFor(job, order)
          return { idea, order, accessory, ...(accessory && { capture: accessory === 'correo' ? 'móvil' : 'ordenador' }) }
        }),
        existing,
        expires,
        repository: job.repository,
        target,
        interactive,
        pending: (await gallery(current)).map(({ order, caption }) => ({ order, caption })),
      }),
    ]
  },
)
tool('prepare_demo', 'Fija el commit y lista las rutas Next.js. Sin carpeta editable.', {}, async (_, job) => {
  if (!job.repository) throw Error('Sesión sin repositorio')
  demo ??= await cloneDemo(job.repository)
  return [
    json({
      commit: demo.commit,
      routes: [...demo.routes.keys()].filter((path) => allowed(demoOrigin + path, demoOrigin)),
    }),
  ]
})
const loginRoute = (path) => /\/(login|sign-?in|iniciar-sesion|acceso)\/?$/i.test(path)
tool(
  'load_demo',
  'Carga una ruta exacta del commit. Solo componentes originales con datos simulados internos.',
  { path: z.string().max(250) },
  async ({ path }) => {
    if (!demo) throw Error('Usa prepare_demo')
    await page?.close()
    page = undefined
    files = undefined
    if (!demo.routes.has(path) || !allowed(demoOrigin + path, demoOrigin)) throw Error('Ruta sin verificar')
    files = await readDemo(demo, path)
    return [
      json({
        ready: true,
        commit: demo.commit,
        entry: files.entry,
        privacy:
          path === '/portal/contact'
            ? 'Solo el horario. Omite focus.'
            : loginRoute(path)
              ? 'Acceso completo a 1600 × 900. Conserva fotografía, marca pública y formulario vacío. Sin focus, compact, detail ni cuentas personales.'
              : 'Los precios en euros se enmascaran. Revisa la miniatura.',
      }),
    ]
  },
)
tool('finish_demo', 'Elimina la copia temporal y la demo. Conserva propuestas pendientes.', {}, async () => {
  await finishDemo()
  await browser?.close()
  browser = renderer = page = undefined
  media.clear()
  return [json({ closed: true })]
})
tool(
  'list_templates',
  'Plantillas del estudio sin textos de muestra. Respeta el orden de slots. Fondos con family: gradient, cosmic, mystic, radiant, glass, desktop, abstract, texture, photo, solid.',
  { all: z.boolean().default(false), family: z.string().optional() },
  async ({ all, family }, job) =>
    family
      ? [
          json(
            await (
              await studio(job)
            ).evaluate((f) => window.mockupStudio.backgrounds.filter((id) => id.startsWith(f + '-')), family),
          ),
        ]
      : [
          json(
            await (
              await studio(job)
            ).evaluate(
              (all) =>
                window.mockupStudio.looks
                  .filter(
                    (t) =>
                      all ||
                      [
                        'combo-laptop-phone',
                        'desktop-browser-light',
                        'showcase-card',
                        'showcase-iphone',
                        'showcase-angled',
                        'shadow-duo',
                        'shadow-trio',
                      ].includes(t.id),
                  )
                  .map(({ id, slots, background }) => ({ id, slots, background })),
              all,
            ),
          ),
        ],
)

function allowed(url, origin) {
  const u = new URL(url)
  if (u.origin !== origin || u.username || u.password) return false
  const path = decodeURIComponent(u.pathname)
  return !/(^|[\/._-])(admin\w*|staff|intranet|backoffice|dashboard|internal|management|gestion|panel)([\/._-]|$)/i.test(
    path,
  )
}
const action = z.object({
  type: z.enum(['click', 'fill', 'scroll', 'wait']),
  selector: z.string().min(1).max(200),
  value: z.string().max(120).optional(),
})
const screen = z.object({
  path: z.string().max(300).optional(),
  steps: z.array(action).max(12).default([]),
})
tool(
  'capture_screen',
  'Escritorio 16:9 completo o móvil vertical para montaje 16:9. Lote de 1–8 vistas. path navega, omitirlo continúa. Selectores Playwright. Devuelve IDs y miniaturas en orden.',
  { device, views: z.array(screen).min(1).max(8) },
  async ({ device, views }, job) => {
    const result = []
    for (const view of views) {
      await readJob(current)
      try {
        result.push(...(await capture({ device, ...view }, job)))
      } catch (e) {
        if (!result.length) throw e
        result.push(json({ stoppedAt: result.length / 2 + 1, reason: 'Revisa ruta o selector' }))
        break
      }
    }
    return result
  },
)
async function capture({ device, path, steps }, job) {
  if (job.repository && !files) throw Error('Primero prepara y carga la demo sin red')
  const login = job.repository && loginRoute(files.path)
  if (login) {
    if (steps.some((s) => s.type === 'fill')) throw Error('El acceso se captura con los campos vacíos')
  }
  const origin = job.repository ? demoOrigin : localOrigin(job.target)
  if (job.repository && path !== undefined && path !== files.path) throw Error('Usa load_demo para esa ruta')
  const active = current
  if (!job.interactive && steps.some((s) => s.type === 'click' || s.type === 'fill'))
    throw Error('Sesión de solo lectura. Usa rutas directas o activa el entorno aislado.')
  const mobile = device === 'móvil'
  if (!page || page.isClosed() || lastDevice !== device) {
    await page?.close()
    page = await (
      await chrome()
    ).newPage({
      viewport: mobile ? { width: 390, height: 782 } : { width: 1600, height: 900 },
      deviceScaleFactor: mobile ? 3 : 1.6,
      isMobile: mobile,
      hasTouch: mobile,
      locale: 'es-ES',
      serviceWorkers: 'block',
      acceptDownloads: false,
    })
    lastDevice = device
    page.setDefaultTimeout(7500)
    if (job.repository) await page.context().setOffline(true)
    await page.context().route('**/*', async (route) => {
      const req = route.request()
      try {
        if (!allowed(req.url(), origin) || (!job.interactive && !['GET', 'HEAD'].includes(req.method())))
          return route.abort()
        if (job.repository) return await serveDemo(route, files)
        if (!['GET', 'HEAD'].includes(req.method())) await readJob(active)
        const response = await route.fetch({ maxRedirects: 0 })
        if (response.status() >= 300 && response.status() < 400) return route.abort()
        try {
          await route.fulfill({ response })
        } finally {
          await response.dispose()
        }
        return
      } catch {
        return route.abort()
      }
    })
    await page.context().routeWebSocket('**/*', (ws) => ws.close())
    page.on('popup', (p) => p.close())
  }
  if (path !== undefined || page.url() === 'about:blank') {
    const url = new URL(path ?? files?.path ?? '/', origin)
    if (!allowed(url, origin)) throw Error('Ruta fuera del producto permitido')
    const response = await page.goto(url.href, { timeout: 15000, waitUntil: 'domcontentloaded' })
    if (job.repository && response?.ok())
      await page.waitForFunction(() => document.body?.innerText.trim().length > 0, null, { timeout: 6000 })
    if (!response?.ok()) throw Error('La pantalla no está disponible')
  }
  for (const step of steps) {
    if (!allowed(page.url(), origin)) throw Error('Ruta no permitida')
    const node = page.locator(step.selector)
    if (step.type === 'click') await node.click()
    if (step.type === 'wait') await node.waitFor()
    if (step.type === 'scroll') await node.scrollIntoViewIfNeeded()
    if (step.type === 'fill') {
      if (
        job.repository &&
        !(await node.evaluate(
          (el) =>
            el instanceof HTMLInputElement &&
            ['text', 'email', 'tel', 'number', 'date', 'search'].includes(el.type),
        ))
      )
        throw Error('Campo no compatible')
      await node.fill(step.value ?? '')
    }
  }
  await page.waitForLoadState('networkidle', { timeout: 2200 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready.then(() => true))
  await page.waitForTimeout(450)
  if (login) {
    await page.evaluate(async () => {
      window.scrollTo(0, 0)
      const visible = Array.from(document.images).filter((img) => img.getClientRects().length)
      await Promise.all(visible.map((img) => img.decode()))
      if (
        Array.from(document.querySelectorAll('input:not([type=hidden])')).some(
          (input) => ['text', 'email', 'password'].includes(input.type) && input.value,
        )
      )
        throw Error('El formulario debe estar vacío')
    })
  }
  const text = await page.locator('body').innerText()
  const signature = text.trim() ? createHash('sha256').update(text.replace(/\s+/g, ' ')).digest('hex') : undefined
  const schedule = job.repository && files.path === '/portal/contact'
  if (job.repository && (page.url() !== origin + files.path || !text.trim())) throw Error('Pantalla sin verificar')
  let target = page
  if (schedule) {
    target = page.getByText('Horario de Atención', { exact: true }).locator('xpath=../../..')
    if ((await target.count()) !== 1) throw Error('No se pudo aislar el horario')
    const hours = await target.innerText()
    if (
      !/lunes/i.test(hours) ||
      !/domingo/i.test(hours) ||
      /@|dirección|teléfono|calle|avenida|\d{7}/i.test(hours)
    )
      throw Error('Revisa el bloque de horario')
  }
  const prices = job.repository ? [page.getByText(/\d[\d.,]*\s*€|^Precio final$/i)] : []
  // AnimatedInput pinta la pista en un elemento hermano, fuera del input.
  const conceal = `input[type="email"] + [aria-hidden="true"], input[name="email"] + [aria-hidden="true"] { visibility:hidden!important }
  input[type="email"],input[placeholder*="@"]::placeholder { color:transparent!important; -webkit-text-fill-color:transparent!important }`
  const bytes = await target.screenshot({
    animations: 'disabled',
    caret: 'hide',
    mask: prices,
    maskColor: '#e2e8f0',
    style:
      'nextjs-portal { visibility:hidden !important } ' +
      conceal +
      (login ? ' iframe,[data-google-one-tap] {visibility:hidden!important}' : ''),
  })
  if (!allowed(page.url(), origin)) throw Error('Ruta no permitida')
  // Reserva espacio para la isla dinámica y el indicador inferior del dispositivo.
  let source = sharp(bytes)
  if (mobile && schedule) source = source.resize(1170, 2346, { fit: 'contain', background: '#ffffff' })
  if (mobile) source = source.extend({ top: 150, bottom: 36, left: 0, right: 0, extendWith: 'copy' })
  if (!mobile && schedule) source = source.resize(2560, 1440, { fit: 'contain', background: '#ffffff' })
  const { data, info: { width, height } } = await source.webp({ quality: 96 }).toBuffer({ resolveWithObject: true })
  const origins = job.repository
    ? [{ commit: demo.commit, entry: files.entry, path: files.path, device, width, height }]
    : []
  if (job.repository && page.url() !== origin + files.path) throw Error('La ruta ha cambiado')
  return preview(keep(data, 'content', device, signature, origins))
}
tool(
  'create_mockup',
  'Indica order. Si el plan incluye accessory, pasa solo la captura real indicada en capture. El estudio añade el ejemplo automáticamente. Sin titulares.',
  {
    intent: z.enum(['portada', 'detalle', 'secuencia']).default('detalle'),
    detail: z
      .array(z.number().min(0).max(85))
      .length(2)
      .optional()
      .describe('Móvil entero y ampliación lateral [inicio vertical %, alto %] sin cortar textos'),
    order: z.number().int().min(1).max(32).optional(),
    direction: z.enum(['luz', 'estudio', 'profundidad']).optional(),
    headline: z.string().trim().min(1).max(46).optional(),
    kicker: z.string().trim().min(1).max(32).optional(),
    template: z.string().optional(),
    captures: z.array(ref).min(1).max(4),
    zoom: z.number().min(50).max(150).optional(),
    background: z.string().optional(),
  },
  async (
    { captures, template, zoom, background, intent, direction, headline, kicker, detail, order },
    job,
  ) => {
    if (detail && (detail[1] < 15 || detail[1] > 60 || detail[0] + detail[1] > 100))
      throw Error('Usa [inicio, alto] con alto entre 15 y 60 y suma ≤ 100')
    if (job.repository && (headline || kicker)) throw Error('El mockup no admite textos añadidos')
    const shots = captures.map((id) => media.get(id))
    if (shots.some((f) => f?.kind !== 'content')) throw Error('Usa capturas del proyecto activo')
    const accessory = accessoryFor(job, order)
    if (accessory) {
      const required = accessory === 'correo' ? 'móvil' : 'ordenador'
      if (shots.length !== 1 || shots[0].device !== required ||
          !shots[0].origins.some((o) => o.commit === demo?.commit && !loginRoute(o.path)))
        throw Error('El complemento requiere una sola captura verificada de ' + required + ' fuera del login')
      template = accessory === 'correo' ? 'showcase-iphone' : 'combo-laptop-phone'
      detail = undefined
      zoom = 105
    }
    const fullLogin =
      shots.length === 1 && shots[0].device === 'ordenador' && shots[0].origins.some((o) => loginRoute(o.path))
    if (fullLogin) {
      template = 'desktop-browser-light'
      zoom = 108
      detail = undefined
      direction = 'estudio'
    }
    if (
      shots.some((f, i) =>
        shots
          .slice(0, i)
          .some((other) => other.bytes.equals(f.bytes) || (f.signature && f.signature === other.signature)),
      )
    )
      throw Error('Usa pantallas distintas en cada dispositivo')
    if ([headline, kicker].some((v) => v && /@|https?:|admin|dashboard|intranet|\d{7}/i.test(v)))
      throw Error('Texto no público')
    const automatic = !template
    if (!template) {
      template = composition(
        intent,
        shots.map((f) => f.device),
      )
      if (template === 'combo-laptop-phone' && shots[0].device === 'móvil') captures.reverse()
    }
    if (backdrop === undefined) {
      const samples = await Promise.all(
        shots.map((f) => sharp(f.bytes).removeAlpha().resize(180, 160, { fit: 'fill' }).raw().toBuffer()),
      )
      backdrop = accentHue(Buffer.concat(samples))
    }
    const art = artDirection(backdrop, order ?? (await gallery(current)).length + 1, direction, background)
    direction = art.direction
    background = art.background
    const colors = tones(backdrop, direction)
    if (automatic && !zoom && !headline) zoom = shots.length === 1 ? 116 : 109
    const images = captures.map((id) => {
      const f = media.get(id)
      if (f?.kind !== 'content') throw Error('Usa IDs de capture_screen')
      return 'data:image/webp;base64,' + f.bytes.toString('base64')
    })
    const p = await studio(job)
    const data = await p.evaluate((input) => window.mockupStudio.render(input), {
      accessory,
      template,
      images,
      zoom,
      background,
      colors,
      reverse: art.reverse,
      direction,
      headline,
      kicker,
      detail,
    })
    const { data: output, info: { width, height } } = await sharp(Buffer.from(data.split(',')[1], 'base64'))
      .webp({ quality: 94, smartSubsample: true })
      .toBuffer({ resolveWithObject: true })
    if (width !== 2560 || height !== 1440) throw Error('Se requiere un mockup 16:9 de 2560 × 1440')
    const result = await preview(
      keep(
        output,
        'mockup',
        undefined,
        undefined,
        shots.flatMap((s) => s.origins),
        accessory,
      ),
    )
    result[0] = json({ ...JSON.parse(result[0].text), template, background, accessory })
    return result
  },
)
tool('preview_mockup', 'Inspecciona una captura o composición antes de enviarla.', { id: ref }, async ({ id }) =>
  preview(id, true),
)
tool(
  'export_mockup',
  'Exporta la composición en WebP a resolución completa al cliente MCP.',
  { id: ref },
  async ({ id }) => {
    const file = media.get(id)
    if (file?.kind !== 'mockup') throw Error('Selecciona un mockup')
    return [{ type: 'image', mimeType: 'image/webp', data: file.bytes.toString('base64') }]
  },
)
tool(
  'upload_asset',
  'Propón una imagen revisada con pie y orden. Solo bandeja privada, sin publicarla.',
  {
    id: ref,
    caption: z.string().trim().min(1).max(80),
    order: z.number().int().min(1).max(32),
    safe: z.literal(true),
    project: z.number().int(),
  },
  async ({ session, id, caption, order, project }, job) => {
    if (project !== job.projectId) throw Error('La propuesta corresponde a otra ficha')
    const file = media.get(id)
    if (!file?.seen) throw Error('Inspecciona la imagen antes de enviarla')
    if (file.accessory !== accessoryFor(job, order)) throw Error('El complemento no corresponde a este punto del plan')
    if (/@|https?:|admin|dashboard|intranet|\d{7}/i.test(caption)) throw Error('Revisa el pie de foto')
    if (job.repository && (!file.origins.length || file.origins.some((o) => o.commit !== demo?.commit)))
      throw Error('Falta el origen verificado')
    const total = (job.shots?.length ?? 0) + (job.mockups?.length ?? 0)
    if (total && order > total) throw Error('Usa el número de la captura o composición del plan')
    if ((job.repository || total) && file.kind !== 'mockup')
      throw Error('Prepara un mockup para cada punto del plan antes de enviarlo')
    return [
      json({ hash: await stage(session, file.bytes, { caption, order, kind: file.kind, origins: file.origins, accessory: file.accessory }) }),
    ]
  },
)
tool(
  'get_gallery',
  'Lista las propuestas en orden y el número de imágenes que ya hay en la biblioteca.',
  {},
  async ({ session }, job) => [
    json({
      existing: job.existing,
      pending: (await gallery(session, true)).map(({ order, caption, kind }) => ({ order, caption, kind })),
    }),
  ],
)
process.stdin.on('end', async () => {
  await finishDemo()
  await browser?.close()
})
await mcp.connect(new StdioServerTransport())
