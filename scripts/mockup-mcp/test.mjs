import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import sharp from 'sharp'
import { asset, beginJob, closeJob, discard, gallery, localOrigin, stage } from '../../src/lib/mockup-inbox.mjs'
import { FPS, LEAD, TAIL } from './film/record.mjs'
import { captions, plan, srt } from './film/render.mjs'
import { cues, Film, readFilm } from './film/script.mjs'
import { python } from './film/voice.mjs'
import { Set as Shooting, shoot } from './promo/capture.mjs'
import { aim, beside, captions as promoCaptions, plan as promoPlan } from './promo/plan.mjs'
import { clock, Promo, readPromo, taste } from './promo/script.mjs'
import { DIM, LENS, poseAt, rotate } from './promo/studio/space.js'
import { order } from './promo/scout.mjs'
import { allowed, entryFor, pageRoutes } from './sandbox/routes.mjs'
import { closeChrome } from './sandbox/stage.mjs'

const run = promisify(execFile)
const folder = async (t, name) => {
  const path = await mkdtemp(join(tmpdir(), name))
  t.after(() => rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))
  return path
}

test('solo admite orígenes locales', () => {
  for (const url of ['https://example.com', 'http://localhost:3000/admin', 'http://name@localhost:3000', 'http://localhost.example.com:3000'])
    assert.throws(() => localOrigin(url))
})

test('encuentra la página del commit que corresponde a cada dirección', () => {
  const routes = pageRoutes(['src/app/(web)/page.tsx', 'src/app/obras/[slug]/page.tsx', 'src/app/obras/nueva/page.tsx', 'src/app/ayuda/[...ruta]/page.tsx', 'src/app/layout.tsx'])
  assert.equal(entryFor(routes, '/'), 'src/app/(web)/page.tsx')
  assert.equal(entryFor(routes, '/obras/norte'), 'src/app/obras/[slug]/page.tsx')
  assert.equal(entryFor(routes, '/obras/nueva'), 'src/app/obras/nueva/page.tsx')
  assert.equal(entryFor(routes, '/ayuda/a/b'), 'src/app/ayuda/[...ruta]/page.tsx')
  assert.equal(entryFor(routes, '/otra'), undefined)
  const origin = 'http://127.0.0.1:4000'
  assert.ok(allowed(origin + '/obras', origin))
  for (const url of [origin + '/admin', origin + '/%61dmin/x', 'https://example.com/', 'http://127.0.0.1:4001/']) assert.equal(allowed(url, origin), false, url)
})

test('la demo no puede salir a internet', async (t) => {
  const site = createServer((_, res) => res.end('local')).listen(0, '127.0.0.1')
  await once(site, 'listening')
  t.after(() => site.close())
  const root = await folder(t, 'guardia-')
  const mocks = join(root, 'mocks.mjs')
  await writeFile(mocks, `export default (r) => new URL(r.url).hostname === 'api.example.com' ? Response.json({ demo: true }) : undefined`)
  const code = `
    import net from 'node:net'
    const ok = await fetch('http://127.0.0.1:${site.address().port}').then((r) => r.text())
    const fake = await fetch('https://api.example.com/x').then((r) => r.json())
    const web = await fetch('https://example.org').then((r) => 'sale ' + r.status, () => 'bloqueado')
    const socket = await new Promise((done) => { try { net.connect(443, 'example.org').on('error', () => done('bloqueado')).on('connect', () => done('sale')) } catch { done('bloqueado') } })
    console.log(JSON.stringify({ ok, fake, web, socket })); process.exit()`
  const { stdout } = await run(process.execPath, ['--import', new URL('./sandbox/guard.mjs', import.meta.url).href, '--input-type=module', '-e', code], {
    env: { ...process.env, DEMO_MOCKS: pathToFileURL(mocks).href, DEMO_BLOCKED: join(root, 'red.log') },
  })
  const seen = JSON.parse(stdout.trim().split('\n').at(-1))
  assert.equal(seen.ok, 'local')
  assert.deepEqual(seen.fake, { demo: true })
  assert.doesNotMatch(seen.web, /sale 2/)
  assert.equal(seen.socket, 'bloqueado')
})

const theme = { dark: '#000000', deep: '#111111', accent: '#22ccaa', soft: '#ddccaa' }
const said = (text, step = 0.4) => ({ seconds: text.split(' ').length * step, words: text.split(' ').map((w, i) => ({ text: w, start: i * step, end: i * step + 0.3 })) })

test('los gestos caen en su palabra aunque se repita', () => {
  const { words } = said('El río baja y el río llega al mar')
  assert.deepEqual(cues([{ at: 'rio', before: 0 }, { at: 'rio', before: 0 }, { at: 'baja', before: 0 }].slice(0, 1), words), [0.4])
  assert.deepEqual(cues([{ at: 'baja', before: 0 }, { at: 'río', before: 0 }, { at: 'mar', before: 0 }], words).map((n) => Math.round(n * 10) / 10), [0.8, 2, 3.2])
  assert.equal(cues([{ at: 'río#2', before: 0 }], words)[0], 2)
  assert.throws(() => cues([{ at: 'mar' }, { at: 'baja' }], words), /baja/)
})

test('rechaza los guiones que fallarían al grabar', async (t) => {
  const file = join(await folder(t, 'guion-'), 'film.json')
  const check = async (scenes) => {
    await writeFile(file, JSON.stringify({ title: 'Demo', theme, scenes }))
    return readFilm(file)
  }
  const good = [{ kind: 'title', say: 'Una agenda clara' }, { say: 'Eliges la hora', path: '/', steps: [{ at: 'hora', do: 'click', target: 'button' }] }, { kind: 'end', say: 'Reserva tu hora' }]
  assert.equal((await check(good)).voice, 'canal')
  await assert.rejects(check([good[0], { say: 'Eliges la hora' }, good[2]]), /path o continues/)
  await assert.rejects(check([good[0], { say: 'Eliges la hora', continues: true }, good[2]]), /no graba/)
  await assert.rejects(check([good[0], { ...good[1], steps: [{ at: 'pista', do: 'click', target: 'button' }] }, good[2]]), /no dice «pista»/)
  await assert.rejects(check([good[0], { ...good[1], inventado: 1 }, good[2]]), /inventado|válido/)
})

/** WAV mono de 16 bits que solo suena en los tramos dados, en segundos. */
function tone(spans, seconds, rate = 24000) {
  const wav = Buffer.alloc(44 + seconds * rate * 2)
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40)
  for (const [from, to] of spans) for (let i = Math.round(from * rate); i < to * rate; i++) wav.writeInt16LE(Math.round(9000 * Math.sin(i / 8)), 44 + i * 2)
  return wav
}

test('las palabras caen donde suenan, sea cual sea la pausa del narrador', { skip: !existsSync(python) && 'sin el narrador de reels-motion-ai' }, async (t) => {
  const root = await folder(t, 'voz-'), takes = join(root, 'voice/takes')
  await mkdir(takes, { recursive: true })
  // Pausas de 0,9 y 0,37 s: ninguna es la que usa el narrador
  const spans = [[0.5, 0.9], [1.1, 1.6], [2.5, 3], [3.2, 3.8], [4.17, 4.6]]
  const words = spans.map(([start, end], i) => ({ text: 'p' + i, start, end, line: Math.floor(i / 2) }))
  const lines = [[0, 1], [2, 3], [4, 4]].map(([a, b], index) => ({ index, text: 'Frase.', start: spans[a][0], end: spans[b][1] }))
  await writeFile(join(takes, 'toma.wav'), tone(spans, 5))
  await writeFile(join(takes, 'local.words.json'), JSON.stringify({ audio: { file: 'toma.wav' }, lines, words }))
  await run(python, ['-I', fileURLToPath(new URL('film/voice/prepare.py', import.meta.url)), root, '190'])
  const out = JSON.parse(await readFile(join(root, 'lines.json'), 'utf8'))
  for (const [index, line] of out.entries()) {
    const wav = await readFile(join(root, `L${index}.wav`)), data = wav.indexOf('data') + 8
    const loud = (second) => Math.max(...Array.from({ length: 480 }, (_, i) => Math.abs(wav.readInt16LE(data + (Math.round(second * 48000) + i) * 2))))
    assert.equal(line.words.length, words.filter((w) => w.line === index).length)
    for (const word of line.words) {
      assert.ok(loud(word.start + 0.05) > 1000, `${word.text} no suena en su sitio`)
      if (word.start > 0.05) assert.ok(loud(word.start - 0.04) < 300, `${word.text} empieza antes`)
    }
  }
})

test('el plan de montaje encadena las escenas y los subtítulos no se pisan', () => {
  const texts = ['Una agenda clara, sin llamadas ni mensajes perdidos.', 'Eliges la hora que te viene bien y queda apuntada al momento, sin esperar respuesta de nadie.', 'Reserva tu hora.']
  const film = Film.parse({ title: 'Demo', theme, scenes: [{ kind: 'title', say: texts[0] }, { say: texts[1], path: '/' }, { kind: 'end', say: texts[2] }] })
  const lines = texts.map((text) => said(text))
  const take = { index: 1, start: { x: 0, y: 0 }, events: [{ type: 'move', t: 1 }, { type: 'click', t: 2, x: 5, y: 5 }] }
  const cut = plan(film, lines, [take])
  cut.scenes.slice(1).forEach((s, i) => assert.ok(s.from < cut.scenes[i].from + cut.scenes[i].frames, 'La transición necesita solape'))
  assert.equal(cut.scenes[0].frames, Math.round((LEAD + lines[0].seconds + TAIL) * FPS))
  assert.equal(cut.frames, cut.scenes.at(-1).from + cut.scenes.at(-1).frames)
  assert.equal(cut.scenes[1].pointer, true)
  assert.ok(cut.sounds.some((s) => s.file === 'brick-click-1.wav'))
  const list = captions(cut.scenes, lines)
  assert.equal(list.flatMap((l) => l.words).length, texts.join(' ').split(' ').length)
  list.forEach((l, i) => {
    assert.ok(l.end > l.start)
    if (i) assert.ok(l.start >= list[i - 1].end, 'Subtítulos solapados')
    assert.ok(l.words.map((w) => w.text).join(' ').length <= 66)
  })
  assert.match(srt(list), /^1\n00:00:00,\d{3} --> /)
})

const PROMO = {
  title: 'Demo', bpm: 120, theme: { accent: '#0092c7', deep: '#06344f', soft: '#f2b48c' }, brand: { name: 'Demo' },
  idea: { para: 'Quien juega al pádel', dolor: 'Llamar para reservar pista', promesa: 'Reservas desde el móvil', momento: 'El botón que cambia de color', acciones: ['Elegir hora', 'Reservar'], fuera: 'Administración' },
  screens: { inicio: { path: '/' }, pista: { path: '/pistas/norte' } },
  shots: [
    { kind: 'hook', ground: 'oscuro', lines: ['Sin *llamar*.'], say: 'Reserva sin llamar.' },
    { kind: 'reveal', ground: 'suave', screen: 'inicio', text: 'Tu pista' },
    { kind: 'use', ground: 'claro', path: '/', steps: [{ do: 'tap', target: 'button', text: 'Reserva', beats: 3, save: 'hecha' }, { do: 'lift', target: 'button', beats: 3, save: 'boton' }] },
    { kind: 'beats', ground: 'vivo', words: ['Fácil', 'Rápido'] },
    { kind: 'wall', ground: 'oscuro', screens: ['inicio', 'pista', 'hecha'] },
    { kind: 'end', ground: 'claro', text: 'Juega *ya*' },
  ],
}

test('el guion del promo se cae antes de rodar si algo no existe', async (t) => {
  const file = join(await folder(t, 'promo-'), 'promo.json')
  const check = async (change = {}) => { await writeFile(file, JSON.stringify({ ...PROMO, ...change })); return readPromo(file) }
  const film = await check()
  assert.deepEqual(taste(film).filter((n) => !/Dura/.test(n)), [], 'El ejemplo cumple los criterios salvo la duración')
  assert.match(taste(Promo.parse({ ...PROMO, shots: PROMO.shots.slice(2).concat(PROMO.shots[3]) })).join(), /reveal.*hook.*end/s)
  const swap = (i, shot) => check({ shots: PROMO.shots.map((s, n) => (n === i ? { ...s, ...shot } : s)) })
  await assert.rejects(swap(1, { screen: 'nada' }), /no existe la pantalla «nada»/)
  await assert.rejects(swap(4, { device: 'ordenador' }), /es de móvil/)
  await assert.rejects(swap(2, { path: undefined }), /indica path/)
  await assert.rejects(swap(2, { steps: [{ do: 'tap' }] }), /necesita target/)
  await assert.rejects(check({ idea: undefined }), /idea/)
})

test('el reconocimiento mira antes la app que el acceso y los textos legales', () => {
  assert.deepEqual(order(['/auth/login', '/auth/register', '/legal/terms', '/portal/citas', '/']), ['/portal/citas', '/', '/auth/login', '/auth/register', '/legal/terms'])
})

test('cada escena del promo empieza en su golpe, sin huecos', () => {
  for (const bpm of [120, 127]) {
    const time = clock(Promo.parse({ ...PROMO, bpm }))
    time.shots.forEach((s, i) => assert.equal(s.from + s.frames, time.shots[i + 1]?.from ?? time.frames))
    const use = time.shots[2]
    assert.equal(use.steps.reduce((n, s) => n + s.frames, 0), use.frames)
    for (const s of use.steps) assert.ok(s.act < s.frames)
  }
})

test('la cámara deja lo que se cuenta donde se le pide, en cualquier ángulo', () => {
  const d = DIM.móvil, box = { x: 16, y: 500, w: 358, h: 80 }
  for (const angle of [[0, 0, 0], [14, 27, -7], [40, 0, -18], [-16, 22, 6]]) {
    const pose = aim('móvil', box, { at: { x: 450, y: 30 }, fill: { w: 860, h: 900 }, angle })
    const q = rotate({ x: (box.x + box.w / 2 - d.w / 2) * pose.s, y: (d.top + box.y + box.h / 2 - d.h / 2) * pose.s, z: (d.deep / 2) * pose.s }, pose), k = LENS / (LENS - (pose.z + q.z))
    assert.ok(Math.hypot((pose.x + q.x) * k - 450, (pose.y + q.y) * k - 30) < 0.01)
  }
})

test('el aparato no pisa el texto de al lado', () => {
  const d = DIM.móvil
  for (const side of [-1, 1]) for (const angle of [[14, 27, -7], [40, 0, -18], [-16, 22, 6]]) {
    const pose = beside('móvil', { x: 16, y: 200, w: 358, h: 240 }, { at: { x: side * 450, y: 0 }, fill: { w: 860, h: 900 }, angle })
    assert.ok(pose.s > 1.1, 'se sigue leyendo')
    for (const x of [-d.w / 2, d.w / 2]) for (let y = -d.h / 2; y <= d.h / 2; y += 20) {
      const q = rotate({ x: x * pose.s, y: y * pose.s, z: 0 }, pose), k = LENS / (LENS - pose.z - q.z)
      if (Math.abs((pose.y + q.y) * k) < 180) assert.ok((pose.x + q.x) * k * side > -45, `${side} ${angle}: ${Math.round((pose.x + q.x) * k)}`)
    }
  }
})

test('el plan del promo lleva un solo aparato de escena en escena y ata el sonido a la imagen', () => {
  const film = Promo.parse(PROMO), lines = [{ ...said('Reserva sin llamar.'), take: 0 }]
  const box = { x: 20, y: 200, w: 200, h: 60 }, steps = clock(film).shots[2].steps
  const take = { index: 2, file: 'toma-3.mp4', frames: 180, bars: [], saved: { hecha: { file: 'h.png' } }, pieces: { boton: { file: 'b.png', box } }, events: [{ do: 'tap', act: steps[0].act, focus: box, x: 100, y: 230 }, { do: 'lift', act: steps[1].from, focus: box, pieces: [{ file: 'b.png', box, radius: 8 }] }] }
  const cut = promoPlan(film, { lines, takes: [take], stock: { screens: { inicio: { file: 'i.png' }, pista: { file: 'p.png' } }, pieces: {} } })
  assert.equal(cut.runs.length, 2, 'beats lo saca de cuadro y wall lo vuelve a traer')
  const [run] = cut.runs
  assert.equal(run.from, cut.shots[1].from)
  // Nada salta: entre un cuadro y el siguiente, el aparato se mueve poco hasta que sale de escena.
  const exit = run.keys.at(-1)
  assert.equal(exit.ease, 'salida')
  for (let f = run.from + 3; f < exit.f; f++) { const a = poseAt(run.keys, f - 1), z = poseAt(run.keys, f); assert.ok(Math.hypot(z.x - a.x, z.y - a.y) < 190, 'salto en ' + f) }
  const touch = cut.shots[2].from + steps[0].act
  assert.ok(cut.sounds.some((s) => s.name === 'toque' && s.f === touch))
  assert.equal(run.touches[0].f, touch)
  assert.equal(run.lifts.length, 1)
  assert.ok(cut.grounds.filter((g) => g.how === 'iris').length >= 2)
  assert.equal((cut.drop - 0) % cut.beat, 0, 'la música estalla en un tiempo')
  assert.deepEqual(promoCaptions(cut, lines).flatMap((l) => l.words.map((w) => w.text)), ['Reserva', 'sin', 'llamar.'])
  const long = [said('Tus citas, tus avisos y tus papeles, en un sitio.')]
  assert.deepEqual(promoCaptions(cut, long).map((l) => l.words.map((w) => w.text).join(' ')), ['Tus citas, tus avisos y', 'tus papeles, en un sitio.'])
})

test('rueda la web cuadro a cuadro, con sus animaciones al ritmo del vídeo', { timeout: 60000 }, async (t) => {
  const stock = await folder(t, 'rodaje-')
  const server = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html><meta name=viewport content="width=device-width"><style>body{margin:0;background:#fff}button{position:absolute;left:0;top:100px;width:90px;height:60px;border:0;background:#f00;transition:transform .5s linear}button.on{transform:translateX(300px)}</style><button onclick="this.className=\'on\'"></button>') }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => { await closeChrome(); server.close(); server.closeAllConnections() })
  const film = Promo.parse({ ...PROMO, shots: PROMO.shots.map((s) => (s.kind === 'use' ? { ...s, steps: [{ do: 'tap', target: 'button', beats: 2, act: 0.5 }] } : s)) })
  const set = new Shooting({ origin: 'http://127.0.0.1:' + server.address().port, routes: [], recipe: {} }, film)
  const take = await shoot(set, clock(film).shots[2], stock, 'toma')
  await set.close()
  assert.equal(take.frames, 60)
  // El botón tarda medio segundo en cruzar: a mitad de camino, 15 cuadros después del toque, va por el medio.
  const at = async (frame) => {
    const out = join(stock, frame + '.png')
    await run('ffmpeg', ['-v', 'error', '-y', '-i', join(stock, 'toma.mp4'), '-vf', `select=eq(n\\,${frame}),scale=390:-2`, '-frames:v', '1', out])
    const { data, info } = await sharp(await readFile(out)).extract({ left: 0, top: 130, width: 390, height: 1 }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    return Array.from({ length: 390 }, (_, x) => x).find((x) => data[x * info.channels + 1] < 120)
  }
  const [before, middle, after] = [await at(10), await at(15 + 15), await at(55)]
  assert.ok(before <= 2 && after >= 296, `${before} → ${after}`)
  assert.ok(Math.abs(middle - 150) < 24, 'a mitad de camino va por ' + middle)
})

const PAGE = `<!doctype html><meta name=viewport content="width=device-width, initial-scale=1"><body style="margin:0;background:#edf5ee;padding:10%;font:24px Arial;color:#174331;min-height:1600px"><h1>Reservar pista</h1><p id=d></p><p>Precio 25 €</p><button style="font:inherit;padding:14px 28px;border:0;border-radius:14px;background:oklch(0.9 0.1 150)" onclick="this.textContent='Reservado';document.body.style.background='#123c2b'">Reservar</button><input type=email aria-label=Correo><script>d.textContent=innerWidth>700?'En escritorio':'En móvil'</script>`

test('repositorio → demo local → captura → mockup → bandeja privada', { timeout: 170000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'mockup-mcp-'))
  const fixture = join(root, 'repo'), recipe = join(root, 'recetas/test--demo')
  const git = (...args) => execFileSync('git', args, { cwd: fixture, windowsHide: true })
  await mkdir(join(fixture, 'src/app/pistas/[slug]'), { recursive: true })
  await mkdir(join(fixture, 'src/app/admin'), { recursive: true })
  await mkdir(recipe, { recursive: true })
  for (const path of ['page.tsx', 'pistas/[slug]/page.tsx', 'admin/page.tsx']) await writeFile(join(fixture, 'src/app', path), 'export default () => null')
  await writeFile(join(fixture, 'package.json'), '{"name":"demo","version":"1.0.0"}')
  await writeFile(join(fixture, 'package-lock.json'), '{"name":"demo","version":"1.0.0","lockfileVersion":3,"requires":true,"packages":{"":{"name":"demo","version":"1.0.0"}}}')
  await writeFile(join(fixture, '.env'), 'SECRETO=real')
  await writeFile(join(fixture, 'web.mjs'), `import { createServer } from 'node:http'; import { existsSync } from 'node:fs'
    const page = ${JSON.stringify(PAGE)} + '<p>' + (process.env.SECRETO === 'real' || existsSync('.env') ? 'FUGA' : 'Sin claves') + '</p>'
    createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(page) }).listen(process.env.PORT, '127.0.0.1')`)
  await writeFile(join(recipe, 'demo.mjs'), `export default { build: 'node -e 0', start: 'node web.mjs' }`)
  git('init', '--quiet')
  git('add', '-f', '.')
  git('-c', 'user.name=Demo', '-c', 'user.email=demo@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=vacio', 'commit', '-qm', 'demo')

  const job = {
    studio: 'http://localhost:3124', repository: 'test/demo', requireOrigin: true, interactive: true, projectId: -1, title: 'Demo', existing: 0,
    shots: [{ caption: 'Reserva', device: 'ordenador' }],
    mockups: ['Móvil con email de confirmación', 'Dos momentos de la reserva'],
    beats: ['Elegir hora | Hay tres horas libres.'],
  }
  const session = await beginJob(job)
  const client = new Client({ name: 'prueba', version: '1' })
  // Primero se cierra el servidor: con la web en marcha no se puede borrar su carpeta.
  t.after(async () => {
    await client.close()
    await closeJob(session)
    await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  })
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./server.mjs', import.meta.url))],
    env: { ...process.env, DEMO_HOME: join(root, 'demos'), DEMO_RECIPES: join(root, 'recetas'), GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'url.' + pathToFileURL(fixture).href + '.insteadOf', GIT_CONFIG_VALUE_0: 'https://github.com/test/demo.git' },
  }))
  const { tools } = await client.listTools()
  for (const name of ['film_guide', 'scout_app', 'narrate_film', 'record_film', 'film_stills', 'render_film']) assert.ok(tools.some((tool) => tool.name === name), name)
  assert.equal(tools.find((tool) => tool.name === 'create_mockup').inputSchema.properties.detail.items.type, 'number', 'Codex descarta herramientas con tuplas en items')

  async function call(name, args = {}, fail = false) {
    if (process.env.VERBOSE) console.error(new Date().toISOString().slice(14, 19), name)
    const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 })
    assert.equal(!!r.isError, fail, name + ' ' + JSON.stringify(r.content[0].text ?? ''))
    return fail ? r.content[0].text : r.content
  }
  const data = (content, i = 0) => JSON.parse(content.filter((c) => c.type === 'text')[i].text)

  await call('capture_screen', { device: 'ordenador', views: [{ path: '/' }] }, true)
  const brief = data(await call('get_project_brief', { session }))
  assert.deepEqual(brief.beats, job.beats)
  assert.equal(brief.mockups[0].capture, 'móvil')
  let ready
  do ready = data(await call('prepare_demo'))
  while (ready.pending)
  assert.equal(ready.commit, git('rev-parse', 'HEAD').toString().trim())
  assert.deepEqual(ready.routes, ['/', '/pistas/[slug]'])
  assert.equal(ready.recipe.exists, true)

  const seen = data(await call('load_demo', { path: '/' }))
  assert.deepEqual(seen.headings, ['Reservar pista'])
  assert.ok(seen.controls.some((c) => c.includes('Reservar')))
  await call('load_demo', { path: '/admin' }, true)
  await call('load_demo', { path: '/inventada' }, true)

  const desktop = await call('capture_screen', { device: 'ordenador', views: [{ path: '/' }, { steps: [{ type: 'click', selector: 'button' }, { type: 'wait', selector: 'text=Reservado' }] }, { path: '/pistas/norte', steps: [{ type: 'wait', selector: 'text=Sin claves' }] }] })
  const [first, second, dynamic] = [0, 1, 2].map((i) => data(desktop, i))
  assert.equal(dynamic.origins[0].entry, 'src/app/pistas/[slug]/page.tsx')
  const phone = data(await call('capture_screen', { device: 'móvil', views: [{ path: '/', steps: [{ type: 'wait', selector: 'text=En móvil' }] }] }))
  assert.deepEqual([phone.origins[0].width, phone.origins[0].height], [1170, 2532])

  assert.match(await call('create_mockup', { captures: [first.id, first.id], order: 3 }, true), /distintas/)
  await call('create_mockup', { captures: [phone.id], detail: [70, 45] }, true)
  const mock = data(await call('create_mockup', { captures: [first.id], order: 1, intent: 'portada', background: 'solid-2' }))
  assert.deepEqual([mock.width, mock.height, mock.template], [2560, 1440, 'desktop-browser-light'])
  assert.match(mock.background, /^(glass|abstract|desktop)-/)
  const mail = data(await call('create_mockup', { captures: [phone.id], order: 2 }))
  assert.equal(mail.accessory, 'correo')
  const pair = data(await call('create_mockup', { captures: [first.id, second.id], order: 3 }))
  assert.equal(pair.template, 'desktop-browser-light')
  await call('preview_mockup', { id: mock.id })
  const [image] = await call('export_mockup', { id: mock.id })
  const bytes = Buffer.from(image.data, 'base64')
  assert.equal((await sharp(bytes).metadata()).format, 'webp')

  const proposal = { project: -1, id: mock.id, order: 1, caption: 'Reservas', safe: true }
  await call('upload_asset', { ...proposal, project: -2 }, true)
  await call('upload_asset', { ...proposal, id: mail.id, order: 3 }, true)
  const { hash } = data(await call('upload_asset', proposal))
  await call('upload_asset', { ...proposal, id: mail.id, order: 2 })
  assert.equal(data(await call('get_gallery')).pending.length, 2)
  assert.deepEqual((await gallery(session))[0].origins, first.origins)
  assert.deepEqual((await asset(session, hash)).bytes, bytes)
  await assert.rejects(stage(session, bytes, { ...proposal, origins: [] }), /origen/)
  await discard(session, hash)

  assert.match((await call('film_guide'))[0].text, /Guion del promo/)
  assert.match((await call('film_guide', { format: 'demo' }))[0].text, /Guion del vídeo/)
  const tour = await call('scout_app', { paths: ['/'] })
  assert.match(data(tour).screens[0].pieces.join(), /Reservar/)
  assert.equal(tour[1].type, 'image')
  assert.match(await call('narrate_film', {}, true), /No hay guion/)
  await call('finish_demo')
  await call('capture_screen', { device: 'ordenador', views: [{ path: '/' }] }, true)
})
