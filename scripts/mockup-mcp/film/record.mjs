// Graba la web de verdad, en directo. Cada gesto ocurre en la palabra que lo cuenta, y se apunta
// (ratón, cámara, clics, focos) para que el montaje lo dibuje encima con toda la calidad.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { openPage, SCREENS, settle, visit } from '../sandbox/stage.mjs'
import { run } from './voice.mjs'
import { cues, recorded } from './script.mjs'

export const FPS = 60
export const LEAD = 0.6 // imagen antes de hablar
export const TAIL = 0.65 // imagen después de hablar: parte la tapa la transición

// En vídeo el móvil se graba entero: al desplazarse, la página pasa por debajo de la isla.
const VIEWS = { ordenador: SCREENS.ordenador.viewport, móvil: { width: 390, height: 844 } }
const now = () => (performance.timeOrigin + performance.now()) / 1000
const sleep = (s) => new Promise((r) => setTimeout(r, Math.max(0, s * 1000)))
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10)
/** El ratón va en arco, como una mano. El montaje usa esta misma curva. */
export const path = (a, z, k) => {
  const e = ease(k), dx = z.x - a.x, dy = z.y - a.y, bow = Math.sin(Math.PI * e) * 0.07
  return { x: a.x + dx * e - dy * bow, y: a.y + dy * e + dx * bow }
}

class Take {
  constructor(page, demo, device, notify) {
    Object.assign(this, { page, demo, device, notify, size: VIEWS[device], events: [], live: false })
    this.mouse = { x: this.size.width * 0.62, y: this.size.height * 0.66 }
  }
  mark(type, data = {}) {
    if (this.live) this.events.push({ type, t: now() - this.zero, ...data })
  }
  /** Caja de uno o varios elementos, cuando dejan de moverse. */
  async box(target) {
    const { width, height } = this.size
    if (Array.isArray(target) && typeof target[0] === 'number') return { x: target[0] * width, y: target[1] * height, w: 0, h: 0 }
    const boxes = []
    for (const selector of [target].flat()) {
      const item = this.page.locator(selector).filter({ visible: true }).first()
      await item.waitFor({ timeout: 5000 }).catch(() => { throw Error('No se ve «' + selector + '» en la pantalla') })
      let box = await item.boundingBox()
      for (let i = 0; i < 30; i++) {
        await sleep(0.02)
        const next = await item.boundingBox()
        if (next && box && Math.abs(next.x - box.x) + Math.abs(next.y - box.y) + Math.abs(next.width - box.width) < 0.6) break
        box = next
      }
      if (box) boxes.push(box)
    }
    if (!boxes.length) throw Error('«' + target + '» no tiene tamaño')
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y))
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) - x, h: Math.max(...boxes.map((b) => b.y + b.height)) - y }
  }
  async move(target, seconds) {
    const b = await this.box(target)
    const z = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, a = { ...this.mouse }
    if (z.x < 0 || z.y < 0 || z.x > this.size.width || z.y > this.size.height) throw Error('«' + target + '» queda fuera de la pantalla: usa scroll antes')
    const far = Math.hypot(z.x - a.x, z.y - a.y)
    if (far < 2) return
    const dur = this.live ? seconds ?? Math.min(1, 0.36 + far / 1500) : 0.05
    const t0 = now()
    this.mark('move', { a, z, dur })
    for (let k = 0; k < 1; ) {
      k = Math.min(1, (now() - t0) / dur)
      const p = path(a, z, k)
      await this.page.mouse.move(p.x, p.y)
      await sleep(0.012)
    }
    this.mouse = z
  }
  async click(target, seconds) {
    if (this.device === 'móvil') {
      const b = await this.box(target)
      this.mouse = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
      this.mark('click', this.mouse)
      return this.page.touchscreen.tap(this.mouse.x, this.mouse.y)
    }
    await this.move(target, seconds)
    await sleep(0.1)
    this.mark('click', this.mouse)
    await this.page.mouse.down()
    await sleep(0.07)
    await this.page.mouse.up()
  }
  async scroll(target, value, seconds = 1.3) {
    const top = target === undefined ? undefined : (await this.box(target))
    await this.page.evaluate(
      ([to, dur]) => new Promise((done) => {
        const a = scrollY, z = Math.max(0, Math.min(to.by ? a + to.y : to.y, document.documentElement.scrollHeight - innerHeight)), t0 = performance.now()
        const frame = () => {
          const k = Math.min(1, (performance.now() - t0) / dur), e = k * k * k * (k * (k * 6 - 15) + 10)
          scrollTo({ top: a + (z - a) * e, behavior: 'instant' })
          if (k < 1) requestAnimationFrame(frame)
          else done()
        }
        frame()
      }),
      [
        // Con destino, el elemento queda centrado. Sin él, se baja esa cantidad de píxeles.
        top ? { by: true, y: top.h > this.size.height * 0.8 ? top.y - 60 : top.y + top.h / 2 - this.size.height / 2 } : { by: true, y: Number(value ?? 400) },
        (this.live ? seconds : 0.05) * 1000,
      ],
    )
  }
  async do(step) {
    const { target, value, seconds } = step
    if (step.do === 'move') await this.move(target, seconds)
    if (step.do === 'click') await this.click(target, seconds)
    if (step.do === 'type') {
      if (target) await this.click(target)
      await this.page.keyboard.type(value ?? '', { delay: this.live ? 45 : 0 })
    }
    if (step.do === 'press') await this.page.keyboard.press(value)
    if (step.do === 'scroll') await this.scroll(target, value, seconds)
    if (step.do === 'open') await visit(this.page, this.demo, value)
    if (step.do === 'wait') await sleep(seconds ?? 0.5)
    if (step.do === 'camera') this.mark('camera', { ...(target ? { box: await this.box(target) } : {}), zoom: step.zoom, dur: seconds })
    if (step.do === 'focus') this.mark('focus', { box: await this.box(target), text: step.text, seconds })
    if (step.do === 'note') this.mark('note', { title: step.title, text: step.text, seconds })
  }
}

// Chrome no manda cuadros si nada cambia: un punto casi invisible lo obliga a repintar.
const heartbeat = () => {
  if (window.__beat) return
  window.__beat = 1
  const sheet = new CSSStyleSheet()
  sheet.replaceSync("html::after{content:'';position:fixed;right:0;bottom:0;width:2px;height:2px;z-index:2147483647;pointer-events:none;background:#101010}")
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  let k = 0
  setInterval(() => { sheet.cssRules[0].style.background = (k ^= 1) ? '#111111' : '#101010' }, 60)
}

export async function record({ film, demo, lines, folder, only, step: notify = () => {}, stopped = () => false }) {
  const scenes = []
  const pages = {}
  await mkdir(folder, { recursive: true })
  const hidden = [...film.hide, ...(demo.recipe.hide ?? []), 'nextjs-portal'].join(',') + '{visibility:hidden!important}'
  const encodes = [], failures = []
  try {
    for (const [i, scene] of film.scenes.entries()) {
      if (!recorded(scene) || (only && !only.includes(i + 1) && !film.scenes[i + 1]?.continues)) continue
      if (stopped()) throw Error('Grabación detenida')
      notify(`Grabando la escena ${i + 1} de ${film.scenes.length}`)
      const { device } = scene
      if (!pages[device]) {
        pages[device] = await openPage(demo, device, { viewport: VIEWS[device] })
        await pages[device].addInitScript(heartbeat)
        await pages[device].addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }), hidden)
      }
      const page = pages[device]
      const take = new Take(page, demo, device)
      const place = 'Escena ' + (i + 1) + ': '
      try {
        if (scene.path) await visit(page, demo, scene.path)
        else if (scenes.at(-1)?.mouse) take.mouse = scenes.at(-1).mouse
        for (const s of scene.start) await take.do(s)
        await settle(page, demo)
        if (device === 'ordenador') await page.mouse.move(take.mouse.x, take.mouse.y)
        scenes.push({ index: i, ...(await shoot(take, scene, lines[i], join(folder, 'escena-' + (i + 1)), encodes)), mouse: take.mouse })
      } catch (error) {
        // Se sigue con las demás: así se corrigen todos los fallos del guion de una vez.
        failures.push(place + error.message)
        await page.keyboard.press('Escape').catch(() => {})
      }
    }
  } finally {
    for (const page of Object.values(pages)) await page.context().close().catch(() => {})
  }
  notify('Preparando las tomas')
  await Promise.all(encodes)
  return { scenes, failures }
}

async function shoot(take, scene, line, base, encodes) {
  const { page } = take
  const frames = [], writes = []
  await rm(base, { recursive: true, force: true })
  await mkdir(base, { recursive: true })
  const cdp = await page.context().newCDPSession(page)
  cdp.on('Page.screencastFrame', (e) => {
    cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {})
    const name = String(frames.length).padStart(5, '0') + '.jpg'
    frames.push([e.metadata.timestamp, name])
    writes.push(writeFile(join(base, name), Buffer.from(e.data, 'base64')))
  })
  const viewport = VIEWS[take.device], scale = SCREENS[take.device].deviceScaleFactor
  const start = { ...take.mouse }
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: viewport.width * scale, maxHeight: viewport.height * scale })
  await sleep(0.35)
  // El instante cero es el comienzo de la voz.
  take.zero = now() + LEAD
  take.live = true
  const late = []
  const times = cues(scene.steps, line.words)
  for (const [i, step] of scene.steps.entries()) {
    const at = times[i]
    await sleep(take.zero + at - now())
    if (now() - take.zero - at > 0.5) late.push(`«${step.at}» (${step.do}) llega ${(now() - take.zero - at).toFixed(1)} s tarde`)
    await take.do(step)
  }
  await sleep(take.zero + line.seconds + TAIL + 0.1 - now())
  await cdp.send('Page.stopScreencast')
  await cdp.detach()
  await Promise.all(writes)
  const from = take.zero - LEAD, seconds = LEAD + line.seconds + TAIL
  encodes.push(encode(base, frames, from, seconds))
  return { video: base + '.mp4', start, events: take.events, late, rate: Math.round(frames.length / (seconds + 0.45)) }
}

/** De cuadros sueltos, cada uno con su hora, a un vídeo de 60 fps exactos. */
async function encode(base, frames, from, seconds) {
  const last = frames.findLastIndex(([t]) => t <= from)
  const kept = frames.slice(Math.max(0, last)).filter(([t]) => t < from + seconds)
  if (kept.length < 5) throw Error('Chrome no ha enviado imágenes suficientes')
  const list = kept.map(([t, name], i) => {
    const begin = i ? t : from, end = kept[i + 1]?.[0] ?? from + seconds
    return `file '${name}'\nduration ${Math.max(0.001, end - begin).toFixed(4)}`
  })
  await writeFile(join(base, 'list.txt'), list.join('\n') + `\nfile '${kept.at(-1)[1]}'\n`)
  await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-vf', `fps=${FPS},scale=trunc(iw/2)*2:trunc(ih/2)*2:out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-t', seconds.toFixed(3),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-g', '30', '-bf', '0', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', base + '.mp4'], { cwd: base })
  await rm(base, { recursive: true, force: true })
}
