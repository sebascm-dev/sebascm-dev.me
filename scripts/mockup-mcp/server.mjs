import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { openStudio } from './studio.mjs'
import { z } from 'zod'
import { composition, accentHue, tones, artDirection } from './composition.mjs'
import sharp from 'sharp'
import { randomBytes } from 'node:crypto'
import { accessoryFor } from '../../src/lib/mockup-accessory.mjs'
import { readJob, gallery, stage } from './transport.mjs'
import { Demo } from './sandbox/demo.mjs'
import { allowed } from './sandbox/routes.mjs'
import { chrome, closeChrome, openPage, outline, settle, visit, whereIs } from './sandbox/stage.mjs'
import * as film from './film/index.mjs'

let demo, renderer, current, page, lastDevice, backdrop
// Clonar, compilar, narrar o montar tarda más que una llamada: se sigue por detrás y se vuelve a preguntar.
const works = new Map()
async function work(name, begin, progress, seconds = 80) {
  let entry = works.get(name)
  if (!entry) {
    entry = { state: 'running' }
    entry.promise = begin().then(
      (value) => Object.assign(entry, { state: 'done', value }),
      (error) => Object.assign(entry, { state: 'failed', error }),
    )
    works.set(name, entry)
  }
  await Promise.race([entry.promise, new Promise((r) => setTimeout(r, seconds * 1000))])
  if (entry.state === 'running') return { pending: true, step: progress(), next: 'Repite la misma llamada para seguir esperando.' }
  works.delete(name)
  if (entry.state === 'failed') throw entry.error
  return entry.value
}
async function finishDemo() {
  const old = demo
  demo = undefined
  works.clear()
  film.stop()
  await page?.context().close().catch(() => {})
  page = undefined
  await old?.close()
}

const mcp = new McpServer({ name: 'portfolio-mockups', version: '2.0.0' })
const session = z.string().regex(/^(?:[a-f0-9]{48}|mcp1_[a-f0-9]{64})$/)
const ref = z.string().length(8)
const device = z.enum(['ordenador', 'móvil'])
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
  if (bytes.length > (kind === 'mockup' ? 4000000 : 16000000) || media.size >= 64) throw Error('Límite de archivos')
  const id = randomBytes(6).toString('base64url')
  media.set(id, { bytes, kind, device, signature, origins, seen: false, accessory })
  return id
}
async function studio() {
  if (!renderer || renderer.isClosed()) {
    const p = await (await chrome()).newPage()
    try {
      await openStudio(p)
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
  if (!current || busy || !demo) return
  const token = current
  try {
    await readJob(token)
  } catch {
    if (current !== token || busy) return
    await finishDemo()
    current = undefined
    media.clear()
    renderer = undefined
    await closeChrome()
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
          await renderer?.close()
          renderer = undefined
          current = args.session
          media.clear()
          backdrop = undefined
        }
        const content = await fn(args, job)
        await readJob(args.session)
        return { content }
      } catch (e) {
        // El detalle entero: sin él no se puede arreglar una compilación ni una receta.
        const reason = e.code === 'ENOENT' ? 'Archivo o sesión no disponible: ' + (e.path ?? '') : String(e.message).slice(0, 1800)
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
    const { title, shots = [], mockups = [], beats = [], existing, expires } = job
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
        beats,
        existing,
        expires,
        repository: job.repository,
        pending: (await gallery(current)).map(({ order, caption }) => ({ order, caption })),
      }),
    ]
  },
)
tool(
  'prepare_demo',
  'Clona el repositorio en una carpeta desechable, crea una base de datos con datos inventados y arranca la web real sin internet. Devuelve pending mientras trabaja: repite la llamada.',
  { restart: z.boolean().default(false).describe('Vuelve a arrancar tras cambiar la receta') },
  async ({ restart }, job) => {
    if (!job.repository) throw Error('Sesión sin repositorio')
    if (restart || (demo && demo.step !== 'Lista' && !works.has('demo'))) await finishDemo()
    demo ??= new Demo(job.repository)
    const running = demo
    if (running.step !== 'Lista') {
      const state = await work('demo', () => running.start(), () => running.step)
      if (state.pending) return [json(state)]
    }
    return [
      json({
        ready: true,
        commit: demo.commit,
        routes: demo.routes.map((r) => r.path).filter((path) => allowed(demo.origin + path, demo.origin)),
        recipe: { folder: demo.recipePath, exists: demo.hasRecipe, format: 'scripts/mockup-mcp/README.md, sección «Receta»' },
        variables: demo.hasRecipe ? undefined : demo.variables,
        blocked: await demo.blocked(),
      }),
    ]
  },
)
const loginRoute = (path) => /\/(login|sign-?in|iniciar-sesion|acceso)\/?$/i.test(path)
tool(
  'load_demo',
  'Abre una ruta de la demo y describe sus títulos y controles, para saber qué se puede pulsar.',
  { path: z.string().max(300), device: device.default('ordenador') },
  async ({ path, device }) => {
    await screenFor(device)
    await visit(page, demo, path)
    return [
      json({
        ready: true,
        commit: demo.commit,
        ...whereIs(page, demo),
        ...(await outline(page)),
        privacy: demo.hasRecipe
          ? 'Datos inventados por la receta. Comprueba que no quede ningún texto real escrito en el código.'
          : 'Sin receta: los precios en euros se tapan. Revisa cada miniatura.',
      }),
    ]
  },
)
async function screenFor(device) {
  if (demo?.step !== 'Lista') throw Error('Usa prepare_demo')
  if (page && !page.isClosed() && lastDevice === device) return
  await page?.context().close().catch(() => {})
  page = await openPage(demo, device)
  lastDevice = device
}
tool('finish_demo', 'Para la web y la base de datos de la demo. Conserva las propuestas pendientes y los vídeos.', {}, async () => {
  await finishDemo()
  await closeChrome()
  renderer = undefined
  media.clear()
  return [json({ closed: true })]
})
tool(
  'list_templates',
  'Plantillas del estudio sin textos de muestra. Respeta el orden de slots. Fondos con family: gradient, cosmic, mystic, radiant, glass, desktop, abstract, texture, photo, solid.',
  { all: z.boolean().default(false), family: z.string().optional() },
  async ({ all, family }) =>
    family
      ? [
          json(
            await (
              await studio()
            ).evaluate((f) => window.mockupStudio.backgrounds.filter((id) => id.startsWith(f + '-')), family),
          ),
        ]
      : [
          json(
            await (
              await studio()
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

const action = z.object({
  type: z.enum(['click', 'hover', 'fill', 'press', 'scroll', 'wait', 'gone', 'pause']),
  selector: z.string().max(300).default('body'),
  value: z.string().max(120).optional().describe('Texto, tecla, milisegundos de la pausa o punto del hover (0.5,0.5)'),
})
const screen = z.object({
  path: z.string().max(300).optional(),
  steps: z.array(action).max(20).default([]),
})
tool(
  'capture_screen',
  'Captura la web real de la demo: escritorio 16:9 completo o móvil vertical. Lote de 1–8 vistas. path abre una ruta, omitirlo continúa donde estabas. Selectores Playwright. Devuelve IDs y miniaturas en orden.',
  { device, views: z.array(screen).min(1).max(8) },
  async ({ device, views }) => {
    const result = []
    for (const view of views) {
      await readJob(current)
      try {
        result.push(...(await capture({ device, ...view })))
      } catch (e) {
        if (!result.length) throw e
        result.push(json({ stoppedAt: result.length / 2 + 1, reason: String(e.message).split('\n')[0].slice(0, 300) }))
        break
      }
    }
    return result
  },
)
async function capture({ device, path, steps }) {
  await screenFor(device)
  if (path !== undefined || page.url() === 'about:blank') await visit(page, demo, path ?? '/')
  for (const { type, selector, value } of steps) {
    whereIs(page, demo)
    const node = page.locator(selector).filter({ visible: true }).first()
    if (type === 'click') await node.click()
    if (type === 'hover') {
      // El ratón se mueve de verdad hasta un punto del elemento: «0.7,0.5» es el 70 % del ancho y la mitad del alto.
      const [dx, dy] = (value ?? '0.5,0.5').split(',').map(Number)
      const box = await node.boundingBox()
      await page.mouse.move(box.x + box.width * dx - 40, box.y + box.height * dy)
      await page.mouse.move(box.x + box.width * dx, box.y + box.height * dy, { steps: 8 })
    }
    if (type === 'press') await page.keyboard.press(value || 'Escape')
    if (type === 'wait') await node.waitFor()
    if (type === 'gone') await page.locator(selector).first().waitFor({ state: 'hidden' })
    if (type === 'scroll') await node.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    if (type === 'pause') await page.waitForTimeout(Math.min(6000, Number(value) || 500))
    if (type === 'fill') {
      if (loginRoute(new URL(page.url()).pathname)) throw Error('El acceso se captura con los campos vacíos')
      await node.fill(value ?? '')
    }
  }
  await settle(page, demo)
  await page.waitForTimeout(600)
  const place = whereIs(page, demo)
  if (!(await page.locator('body').innerText()).trim()) throw Error('Pantalla vacía')
  const options = {
    animations: 'disabled',
    caret: 'hide',
    // Con receta los datos son inventados. Sin ella puede quedar un precio real escrito en el código.
    mask: demo.hasRecipe ? [] : [page.getByText(/\d[\d.,]*\s*€|^Precio final$/i)],
    maskColor: '#e2e8f0',
    style: [...(demo.recipe.hide ?? []), 'nextjs-portal', '[data-google-one-tap]'].join(',') + '{visibility:hidden!important}',
  }
  const bytes = await page.screenshot(options)
  let source = sharp(bytes)
  if (device === 'móvil') source = await phoneScreen(bytes, options)
  const { data, info: { width, height } } = await source.webp({ quality: 96 }).toBuffer({ resolveWithObject: true })
  const look = await sharp(data).removeAlpha().resize(40, 40, { fit: 'fill' }).raw().toBuffer()
  return preview(keep(data, 'content', device, look, [{ commit: demo.commit, ...place, device, width, height }]))
}
// La captura deja libre lo que tapan la isla dinámica (50 px) y el indicador inferior (12 px). Con la página
// desplazada, arriba va lo que de verdad hay encima; al principio se prolonga el borde difuminado.
async function phoneScreen(bytes, options) {
  const scale = 3
  const scrolled = await page.evaluate(() => {
    const top = document.elementFromPoint(innerWidth / 2, 3)
    for (let el = top; el; el = el.parentElement) if (/fixed|sticky/.test(getComputedStyle(el).position)) return false
    return scrollY >= 50
  })
  let strip
  if (scrolled) {
    await page.evaluate(() => scrollBy({ top: -50, behavior: 'instant' }))
    await page.waitForTimeout(120)
    strip = await page.screenshot({ ...options, clip: { x: 0, y: 0, width: 390, height: 50 } })
    await page.evaluate(() => scrollBy({ top: 50, behavior: 'instant' }))
  }
  const top = 50 * scale
  const width = 390 * scale
  // Difuminar la fila superior evita tanto el efecto espejo como las rayas verticales.
  strip ??= await sharp(await sharp(bytes).extract({ left: 0, top: 0, width, height: 6 }).resize(width, top, { fit: 'fill' }).png().toBuffer()).blur(30).png().toBuffer()
  const framed = await sharp(bytes).extend({ top, bottom: 12 * scale, extendWith: 'mirror' }).png({ compressionLevel: 1 }).toBuffer()
  return sharp(framed).composite([{ input: strip, left: 0, top: 0 }])
}
const twins = (a, b) => a.length === b.length && a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length < 1.2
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
    template: z.string().optional(),
    captures: z.array(ref).min(1).max(4),
    zoom: z.number().min(50).max(150).optional(),
    background: z.string().optional(),
    apart: z.boolean().optional().describe('Ordenador y móvil separados: úsalo si el móvil tapa texto'),
  },
  async (
    { captures, template, zoom, background, intent, direction, detail, order, apart },
    job,
  ) => {
    if (detail && (detail[1] < 15 || detail[1] > 60 || detail[0] + detail[1] > 100))
      throw Error('Usa [inicio, alto] con alto entre 15 y 60 y suma ≤ 100')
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
          .some((other) => twins(f.signature, other.signature)),
      )
    )
      throw Error('Usa pantallas distintas en cada dispositivo')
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
    if (automatic && !zoom) zoom = shots.length === 1 ? 116 : 109
    const images = captures.map((id) => {
      const f = media.get(id)
      if (f?.kind !== 'content') throw Error('Usa IDs de capture_screen')
      return 'data:image/webp;base64,' + f.bytes.toString('base64')
    })
    const p = await studio()
    const data = await p.evaluate((input) => window.mockupStudio.render(input), {
      accessory,
      template,
      images,
      zoom,
      background,
      colors,
      reverse: art.reverse,
      direction,
      detail,
      apart,
    })
    const picture = sharp(Buffer.from(data.split(',')[1], 'base64'))
    // La bandeja admite 4 MB: solo se baja la calidad si una escena muy detallada no cabe.
    let output, width, height
    for (const quality of [95, 91, 86, 80]) {
      ;({ data: output, info: { width, height } } = await picture.clone().webp({ quality, smartSubsample: true }).toBuffer({ resolveWithObject: true }))
      if (output.length <= 4000000) break
    }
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
film.register({ tool, json, work, demo: () => demo, alive: () => readJob(current) })
async function leave() {
  await finishDemo()
  await closeChrome()
  process.exit()
}
process.stdin.on('end', leave)
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, leave)
await mcp.connect(new StdioServerTransport())
