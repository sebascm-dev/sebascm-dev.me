// Rueda la web de verdad cuadro a cuadro. El reloj de la página está parado y avanza 1/60 s por captura,
// así que las animaciones de la app salen a 60 imágenes exactas y con cuatro veces su tamaño.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { openPage, visit } from '../sandbox/stage.mjs'
import { run } from '../film/voice.mjs'

export const FPS = 60
// Al móvil se le quitan los 54 px de la barra de estado, que dibuja el montaje.
export const VIEWS = {
  móvil: { width: 390, height: 790, scale: 4 },
  ordenador: { width: 1440, height: 860, scale: 2.5 },
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)

export class Set {
  constructor(demo, film) {
    Object.assign(this, { demo, film, pages: {} })
    this.hidden = [...film.hide, ...(demo.recipe.hide ?? []), 'nextjs-portal'].join(',') + '{visibility:hidden!important}'
  }
  async stage(device) {
    return (this.pages[device] ??= await Stage.open(this.demo, device, this.hidden))
  }
  async close() {
    for (const stage of Object.values(this.pages)) await stage.page.context().close().catch(() => {})
  }
}

class Stage {
  static async open(demo, device, hidden) {
    const { scale, ...viewport } = VIEWS[device]
    const page = await openPage(demo, device, { viewport, deviceScaleFactor: scale })
    await page.addInitScript((css) => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }), hidden)
    await page.clock.install()
    const stage = new Stage()
    Object.assign(stage, { page, demo, device, view: VIEWS[device], busy: 0 })
    page.on('request', () => stage.busy++)
    for (const end of ['requestfinished', 'requestfailed']) page.on(end, () => (stage.busy = Math.max(0, stage.busy - 1)))
    stage.cdp = await page.context().newCDPSession(page)
    await stage.cdp.send('Animation.enable')
    return stage
  }
  /** Abre una ruta con el tiempo corriendo y lo para cuando la pantalla está entera. */
  async open(path) {
    await this.cdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
    await this.page.clock.resume()
    await visit(this.page, this.demo, path)
    await sleep(700)
    await this.freeze()
  }
  async freeze() {
    const time = await this.page.evaluate(() => Date.now())
    await this.page.clock.pauseAt(time + 400)
    await this.cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
  }
  /** Avanza el reloj de la página: temporizadores, requestAnimationFrame y animaciones CSS. */
  async tick(ms = 1000 / FPS) {
    await this.page.clock.runFor(ms)
    return this.page.evaluate((step) => {
      const all = document.getAnimations().filter((a) => a.playState === 'running')
      for (const a of all) a.currentTime = Number(a.currentTime ?? 0) + step
      return all.some((a) => Number.isFinite(a.effect?.getComputedTiming().endTime))
    }, ms).catch(() => true)
  }
  /** Espera a la red y a los datos sin que el espectador vea la carga. */
  async calm() {
    for (let i = 0, quiet = 0; i < 160 && quiet < 4; i++) {
      await sleep(25)
      const ready = !this.demo.recipe.ready || (await this.page.evaluate(this.demo.recipe.ready).catch(() => false))
      quiet = ready && !this.busy ? quiet + 1 : 0
      if (!quiet && i > 3) await this.tick(40)
    }
  }
  async shot(format = 'jpeg') {
    const { data } = await this.cdp.send('Page.captureScreenshot', { format, ...(format === 'jpeg' && { quality: 94 }), optimizeForSpeed: true })
    return Buffer.from(data, 'base64')
  }
  locate = (selector) => this.page.locator(selector).filter({ visible: true }).first()
  /** Caja que ocupan uno o varios elementos, en píxeles de la página. */
  async box(target) {
    const { width, height } = this.view
    if (typeof target?.[0] === 'number') return { x: target[0] * width, y: target[1] * height, w: 0, h: 0 }
    const boxes = []
    for (const selector of [target].flat()) {
      const b = await this.locate(selector).boundingBox({ timeout: 2500 }).catch(() => null)
      if (!b) throw Error('no se ve «' + selector + '»')
      boxes.push(b)
    }
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y))
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) - x, h: Math.max(...boxes.map((b) => b.y + b.height)) - y }
  }
  async tap(target) {
    const b = await this.box(target), x = b.x + b.w / 2, y = b.y + b.h / 2
    if (x < 0 || y < 0 || x > this.view.width || y > this.view.height) throw Error('«' + target + '» queda fuera de la pantalla: usa scroll antes')
    if (this.device === 'móvil') await this.page.touchscreen.tap(x, y)
    else await this.page.mouse.click(x, y)
    return { x, y }
  }
  async centre(target) {
    const b = await this.box(target)
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
  }
  /** Un dedo (o el ratón) que se mueve sin levantarse. */
  async finger(phase, { x, y }) {
    if (this.device === 'móvil') return this.cdp.send('Input.dispatchTouchEvent', { type: { start: 'touchStart', move: 'touchMove', end: 'touchEnd' }[phase], touchPoints: phase === 'end' ? [] : [{ x, y }] })
    await this.page.mouse.move(x, y)
    if (phase !== 'move') await this.page.mouse[phase === 'start' ? 'down' : 'up']()
  }
  /** Cuánto hay que desplazar para centrar algo, y a quién. Devuelve un recorrido que se dibuja cuadro a cuadro. */
  async route(target, value) {
    const node = target && typeof target[0] !== 'number' ? await this.locate([target].flat()[0]).elementHandle({ timeout: 2500 }) : null
    return this.page.evaluateHandle(([el, by]) => {
      let box = el
      while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
      box ??= document.scrollingElement
      const from = box.scrollTop, r = el?.getBoundingClientRect()
      const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, from + (r ? r.top + r.height / 2 - innerHeight / 2 : by)))
      return { set: (k) => box.scrollTo({ top: from + (to - from) * k, behavior: 'instant' }) }
    }, [node, Number(value ?? 360)])
  }
  /** Hace un gesto entero de golpe, para preparar una pantalla que no se graba. */
  async act(step) {
    const { target, value } = step
    if (step.do === 'tap') await this.tap(target)
    if (step.do === 'type') { if (target) await this.tap(target); await this.page.keyboard.type(value ?? '') }
    if (step.do === 'press') await this.page.keyboard.press(value)
    if (step.do === 'scroll') await (await this.route(target, value)).evaluate((r) => r.set(1))
    if (step.do === 'open') return this.open(value)
    await this.calm()
    for (let i = 0; i < 24; i++) await this.tick(50)
  }
  /** Una pieza suelta de la interfaz, con su redondeo, para sacarla de la pantalla. */
  async piece(target, file, keep = 1) {
    const b = await this.box(target)
    b.h = Math.round(b.h * keep)
    const radius = await this.locate([target].flat()[0]).evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0)
    const { data } = await this.cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: b.x, y: b.y, width: b.w, height: b.h, scale: 1 }, captureBeyondViewport: false })
    await writeFile(file, Buffer.from(data, 'base64'))
    return { box: b, radius: Math.min(radius, b.h / 2, b.w / 2) }
  }
}

/** Color de la primera fila: con él se pinta la barra de estado. */
async function top(image) {
  const { width } = await sharp(image).metadata()
  const { data } = await sharp(image).extract({ left: 0, top: 0, width, height: 3 }).resize(1, 1, { kernel: 'nearest' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return '#' + [...data].map((n) => n.toString(16).padStart(2, '0')).join('')
}

export async function still(stage, folder, name) {
  const image = await stage.shot('png')
  await writeFile(join(folder, name + '.png'), image)
  return { file: name + '.png', device: stage.device, bar: await top(image) }
}

/** Pantallas quietas y piezas del catálogo. */
export async function screens(set, folder, only) {
  const made = {}, pieces = {}, failures = []
  for (const [name, screen] of Object.entries(set.film.screens)) {
    if (only && !only.includes(name)) continue
    try {
      const stage = await set.stage(screen.device)
      await stage.open(screen.path)
      for (const step of screen.start) await stage.act(step)
      made[name] = await still(stage, folder, 'pantalla-' + name)
      for (const [piece, target] of Object.entries(screen.pieces)) {
        const file = `pieza-${piece}.png`
        pieces[piece] = { file, screen: name, ...(await stage.piece(target, join(folder, file))) }
      }
    } catch (error) {
      failures.push(`Pantalla «${name}»: ${error.message.split('\n')[0]}`)
    }
  }
  return { screens: made, pieces, failures }
}

/** El icono de la marca. De una imagen se guarda el archivo original, con su transparencia. */
export async function icon(set, folder) {
  const { icon: where } = set.film.brand
  if (!where) return undefined
  const stage = await set.stage(where.device)
  await stage.open(where.path)
  const source = await stage.locate(where.target).evaluate(async (el) => {
    if (el.tagName.toLowerCase() === 'svg') return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(el.outerHTML.includes('xmlns') ? el.outerHTML : el.outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))))
    if (el.tagName !== 'IMG') return null
    const blob = await (await fetch(el.currentSrc, { headers: { accept: 'image/webp,image/png,image/svg+xml,image/*' } })).blob()
    return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob) })
  })
  const file = join(folder, 'icono.png')
  if (source) await sharp(Buffer.from(source.split(',')[1], 'base64'), { density: 600 }).trim().resize(800, 800, { fit: 'inside' }).png().toFile(file)
  else await stage.piece(where.target, file)
  return 'icono.png'
}

/** Una toma: los gestos de una escena `use`, cada uno con los cuadros que le da la música. */
export async function shoot(set, shot, folder, name) {
  const stage = await set.stage(shot.device)
  if (shot.path) await stage.open(shot.path)
  for (const step of shot.start) await stage.act(step)
  const frames = join(folder, name)
  await rm(frames, { recursive: true, force: true })
  await mkdir(frames, { recursive: true })
  const events = [], bars = [], saved = {}, pieces = {}, writes = []
  let n = 0, last, same = 0, color
  const snap = async (reuse) => {
    const image = reuse ? last : await stage.shot()
    same = last && (reuse || image.equals(last)) ? same + 1 : 0
    if (!same && n % 6 === 0) {
      const now = await top(image)
      if (now !== color) bars.push({ f: n, color: (color = now) })
    }
    last = image
    writes.push(writeFile(join(frames, String(n++).padStart(5, '0') + '.jpg'), image))
  }
  for (const [i, step] of shot.steps.entries()) {
    const from = n, act = from + step.act, end = from + step.frames
    const event = { do: step.do, f: from, act, end }
    try {
      if (step.focus ?? step.target) event.focus = await stage.box(step.focus ?? step.target).catch(() => undefined)
      if (step.do === 'lift') {
        event.pieces = []
        for (const [k, one] of [step.target].flat().entries()) {
          const file = `${name}-${i + 1}-${k + 1}.png`
          event.pieces.push({ file, ...(await stage.piece(one, join(folder, file), step.keep)) })
        }
        if (step.save) pieces[step.save] = event.pieces[0]
      }
      const drag = step.do === 'drag' && { a: await stage.centre(step.target), z: await stage.centre(step.to) }
      let route
      while (n < end) {
        if (n === act) {
          if (step.do === 'tap' || (step.do === 'type' && step.target)) Object.assign(event, await stage.tap(step.target))
          if (step.do === 'press') await stage.page.keyboard.press(step.value)
          if (step.do === 'scroll') route = await stage.route(step.target, step.value)
          if (step.do === 'tap' || step.do === 'press') await stage.calm()
          same = 0
        }
        const k = (n - act) / Math.max(1, Math.min(end - act - 6, drag ? 78 : 54))
        if (route && k <= 1.02) { await route.evaluate((r, v) => r.set(v), ease(Math.min(1, k))); same = 0 }
        if (drag && n >= act && !drag.up) {
          const e = ease(Math.min(1, k)), p = { x: drag.a.x + (drag.z.x - drag.a.x) * e, y: drag.a.y + (drag.z.y - drag.a.y) * e }
          drag.up = k >= 1
          await stage.finger(drag.up ? 'end' : n === act ? 'start' : 'move', p)
          if (n === act) Object.assign(event, p, { path: [] })
          event.path.push({ f: n, ...p })
          same = 0
        }
        if (step.do === 'type' && n >= act) {
          const every = Math.max(2, Math.floor((end - act - 10) / step.value.length)), at = n - act
          if (at % Math.min(every, 6) === 0 && at / Math.min(every, 6) < step.value.length) { await stage.page.keyboard.type(step.value[at / Math.min(every, 6)]); same = 0 }
        }
        const moving = await stage.tick()
        // Si no se mueve nada en 20 cuadros, basta con mirar de vez en cuando.
        await snap(!moving && same > 20 && n % 8 !== 0)
      }
      // Lo enfocado puede haber cambiado de sitio con el gesto.
      if (step.then) event.then = await stage.box(step.then)
      if (step.focus) event.after = await stage.box(step.focus).catch(() => undefined)
      if (step.save && step.do !== 'lift') saved[step.save] = await still(stage, folder, 'pantalla-' + step.save)
    } catch (error) {
      throw Error(`paso ${i + 1} (${step.do}): ${error.message.split('\n')[0]}`)
    }
    events.push(event)
  }
  await Promise.all(writes)
  const { width, height, scale } = stage.view
  await run('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', '%05d.jpg', '-vf', `scale=${Math.round(width * scale / 2) * 2}:${Math.round(height * scale / 2) * 2}:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '13', '-g', '12', '-bf', '0', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', join('..', name + '.mp4')], { cwd: frames })
  await rm(frames, { recursive: true, force: true })
  return { file: name + '.mp4', frames: n, device: shot.device, events, bars, saved, pieces }
}
