import { execFileSync } from 'node:child_process'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import sharp from 'sharp'
import { beginJob, stage, gallery, asset, closeJob, localOrigin, discard } from '../../src/lib/mockup-inbox.mjs'

test('solo admite orígenes locales', () => {
  for (const url of [
    'https://example.com',
    'http://localhost:3000/admin',
    'http://name@localhost:3000',
    'http://localhost.example.com:3000',
  ])
    assert.throws(() => localOrigin(url))
})
test('capturas → motor del estudio → revisión privada', async (t) => {
  let writes = 0
  const site = createServer((req, res) => {
    if (req.method !== 'GET') writes++
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.end(
      '<meta name="viewport" content="width=device-width, initial-scale=1"><body style="background:#edf5ee;padding:10%;font:24px Arial;color:#174331"><h1>Reservar pista</h1><script>document.querySelector("h1").textContent+=innerWidth>700?" en escritorio":" en móvil"</script><p>Elige tu horario</p><button style="font:inherit" onclick="this.textContent=123">10:30</button><script>fetch("/test",{method:"POST"})</script></body>',
    )
  })
  site.listen(0, '127.0.0.1')
  await once(site, 'listening')
  t.after(() => site.close())
  const target = 'http://127.0.0.1:' + site.address().port
  const job = {
    studio: process.env.STUDIO_URL || 'http://localhost:3124',
    target,
    existing: 0,
    shots: [],
    title: 'Demo',
    projectId: -1,
  }
  const session = await beginJob(job)
  t.after(() => closeJob(session))
  const fixture = await mkdtemp(join(tmpdir(), 'mock-fixture-'))
  t.after(() => rm(fixture, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: fixture, windowsHide: true })
  git('init', '--quiet')
  await mkdir(join(fixture, 'src/app/auth/login'), { recursive: true })
  await writeFile(
    join(fixture, 'src/app/layout.tsx'),
    `import './globals.css';export default function Layout({children}){return <html><body>{children}</body></html>}`,
  )
  await writeFile(join(fixture, 'src/app/globals.css'), '@import "tailwindcss";')
  await writeFile(
    join(fixture, 'src/app/auth/login/page.tsx'),
    `'use client';
  import {useState} from 'react'
  import Link from 'next/link'
  export default function Login(){const [done,set]=useState(false);return <div className="grid grid-cols-2"><aside>Original</aside><button onClick={()=>{set(true);fetch('${target}/write',{method:'POST'}).catch(()=>{})}}>{done?'Reservado':'Reservar'}</button><Link href="/">Home</Link><form style={{background:"white",height:120}}><input type="email"/><div aria-hidden><span style={{background:"#ff00ff",fontSize:32}}>ej. demo@example.org</span></div></form></div>}`,
  )
  await mkdir(join(fixture, 'src/app/book'))
  await writeFile(
    join(fixture, 'src/app/book/page.tsx'),
    `import { getBookingServices } from '@/lib/actions/booking'
  export default async function Book(){const {services}=await getBookingServices();return <main><h1>Agenda original</h1>{services.map(s=><button key={s.id}>{s.name}</button>)}</main>}`,
  )
  await mkdir(join(fixture, 'src/app/portal/contact'), { recursive: true })
  await writeFile(
    join(fixture, 'src/app/portal/contact/page.tsx'),
    `
  import { createServerClient } from '@/lib/supabase/server'
  export default async function Contact(){
    const api=await createServerClient()
    const {data}=await api.from('schedule_blocks').select('id').eq('type','vacation').lte('start_at','').gte('end_at','').limit(1)
    if(data.length)throw Error('Vacaciones')
    return <main><section><header><div><p>Horario de Atención</p></div></header><p>Lunes 09:00</p><p>Domingo cerrado</p></section><aside>Dirección privada</aside></main>
  }`,
  )
  git('add', 'src')
  git(
    '-c',
    'user.name=Demo',
    '-c',
    'user.email=demo@example.invalid',
    '-c',
    'commit.gpgsign=false',
    '-c',
    'core.hooksPath=empty',
    'commit',
    '-qm',
    'demo',
  )
  const client = new Client({ name: 'demo', version: '1' })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      env: {
        ...process.env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'url.' + pathToFileURL(fixture).href + '.insteadOf',
        GIT_CONFIG_VALUE_0: 'https://github.com/test/demo.git',
      },
      args: [fileURLToPath(new URL('./server.mjs', import.meta.url))],
    }),
  )
  t.after(() => client.close())
  const { tools } = await client.listTools()
  const detail = tools.find((tool) => tool.name === 'create_mockup').inputSchema.properties.detail
  assert.equal(detail.type, 'array')
  assert.equal(detail.items.type, 'number', 'Codex descarta herramientas con tuplas en items')
  async function call(name, args = {}, fail = false) {
    const { device, session: token, ...view } = args
    const input =
      name === 'capture_screen'
        ? { device, views: [view] }
        : name === 'get_project_brief'
          ? { session: token ?? session }
          : args
    const r = await client.callTool({ name, arguments: input }, undefined, { timeout: 120000 })
    assert.equal(!!r.isError, fail, name + ' ' + (r.isError ? r.content[0].text : ''))
    if (fail) return
    return r.content[0].type === 'image' ? Buffer.from(r.content[0].data, 'base64') : JSON.parse(r.content[0].text)
  }
  assert.equal((await call('get_project_brief')).title, 'Demo')
  await call('capture_screen', { device: 'ordenador', path: '/admin' }, true)
  await call('capture_screen', { device: 'ordenador', steps: [{ type: 'click', selector: 'button' }] }, true)
  const desktop = await call('capture_screen', { device: 'ordenador', path: '/' })
  const phone = await call('capture_screen', { device: 'móvil', path: '/' })
  const batch = await client.callTool({
    name: 'capture_screen',
    arguments: { device: 'móvil', views: [{ path: '/' }, {}] },
  })
  assert.equal(batch.content.filter((c) => c.type === 'image').length, 2)
  assert.equal(writes, 0)
  assert.ok((await call('list_templates')).some((t) => t.id === 'combo-laptop-phone'))
  const { id, template } = await call('create_mockup', { intent: 'portada', captures: [phone.id, desktop.id] })
  assert.equal(template, 'combo-laptop-phone')
  for (const detail of [[0], [1, 2], [70, 45], [1, 30, 50]])
    await call('create_mockup', { captures: [phone.id], detail }, true)
  assert.equal(
    (await call('create_mockup', { captures: [phone.id], detail: [10, 35] })).template,
    'showcase-iphone',
  )
  await call('preview_mockup', { id })
  const bytes = await call('export_mockup', { id })
  const info = await sharp(bytes).metadata()
  assert.deepEqual([info.width, info.height, info.format], [2560, 1440, 'webp'])
  if (process.env.MOCKUP_SAMPLE) await sharp(bytes).resize(800).png().toFile(process.env.MOCKUP_SAMPLE)
  const proposal = { project: -1, id, order: 1, caption: 'Reservas', safe: true }
  await call('upload_asset', { ...proposal, project: -2 }, true)
  await call('create_mockup', { template: 'showcase-iphone', captures: [desktop.id] }, true)
  await call('create_mockup', { intent: 'secuencia', captures: [phone.id, phone.id] }, true)
  const { hash } = await call('upload_asset', proposal)
  await call('upload_asset', proposal)
  await call('upload_asset', { ...proposal, order: 2 }, true)
  assert.equal((await call('get_gallery')).pending.length, 1)
  assert.deepEqual((await asset(session, hash)).bytes, bytes)
  await discard(session, hash)
  assert.deepEqual(await gallery(session), [])
  const second = await beginJob({ ...job, interactive: true })
  t.after(() => closeJob(second))
  await call('get_project_brief', { session: second })
  await call('preview_mockup', { session: second, id }, true)
  await call('capture_screen', {
    session: second,
    device: 'móvil',
    steps: [
      { type: 'click', selector: 'button' },
      { type: 'wait', selector: 'text=123' },
    ],
  })

  const repoSession = await beginJob({ ...job, repository: 'test/demo', interactive: true, requireOrigin: true,
    shots: [{ caption: 'Acceso' }],
    mockups: ['Móvil con email de confirmación', 'Portátil y móvil con recordatorio de calendario'],
  })
  t.after(() => closeJob(repoSession))
  const brief = await call('get_project_brief', { session: repoSession })
  assert.equal(brief.repository, 'test/demo')
  assert.deepEqual(brief.mockups.map(m => m.capture), ['móvil', 'ordenador'])
  assert.equal(brief.target, undefined)
  await call('capture_screen', { device: 'ordenador', path: '/' }, true)
  await assert.rejects(stage(repoSession, bytes, proposal), /origen/)
  const clone = await call('prepare_demo')
  assert.equal(clone.output, undefined)
  assert.deepEqual(clone.routes, ['/auth/login', '/book', '/portal/contact'])
  assert.equal(clone.commit, git('rev-parse', 'HEAD').toString().trim())
  await writeFile(
    join(fixture, 'src/app/auth/login/page.tsx'),
    'export default function Fake(){return <div>Fake</div>}',
  )
  await call('load_demo', { path: '/inventada' }, true)
  await call('load_demo', { path: '/auth/login' })
  await call('capture_screen', { device: 'ordenador', path: '/otra' }, true)
  const before = writes
  const real = await call('capture_screen', {
    device: 'ordenador',
    path: '/auth/login',
    steps: [
      { type: 'click', selector: 'button' },
      { type: 'wait', selector: 'text=Reservado' },
    ],
  })
  assert.equal(writes, before)
  assert.equal(real.origins[0].entry, 'src/app/auth/login/page.tsx')
  assert.equal(real.origins[0].commit, clone.commit)
  await call('create_mockup', { captures: [real.id], headline: 'Título inventado' }, true)
  const form = await client.callTool({
    name: 'capture_screen',
    arguments: { device: 'ordenador', views: [{ path: '/auth/login', compact: true, focus: 'form' }] },
  })
  const { width, height } = JSON.parse(form.content[0].text).origins[0]
  assert.deepEqual([width, height], [2560, 1440])
  await call(
    'capture_screen',
    { device: 'ordenador', steps: [{ type: 'fill', selector: 'input', value: 'test' }] },
    true,
  )
  const pixels = await sharp(Buffer.from(form.content[1].data, 'base64')).removeAlpha().raw().toBuffer()
  assert.ok(
    !pixels.some((v, i) => i % 3 === 0 && v > 200 && pixels[i + 1] < 80 && pixels[i + 2] > 200),
    'La pista animada sigue visible',
  )
  const mock = await call('create_mockup', {
    captures: [real.id],
    template: 'showcase-card',
    background: 'solid-2',
    order: 1,
  })
  assert.deepEqual([mock.width, mock.height], [2560, 1440])
  assert.match(mock.background, /^(glass|abstract|desktop)-/)
  assert.equal(mock.template, 'desktop-browser-light')
  await call('upload_asset', { ...proposal, id: mock.id })
  assert.deepEqual((await gallery(repoSession))[0].origins, real.origins)
  await call('load_demo', { path: '/book' })
  const booking = await call('capture_screen', {
    device: 'móvil',
    steps: [
      { type: 'wait', selector: 'text=Agenda original' },
      { type: 'wait', selector: 'text=Valoración de movilidad' },
    ],
  })
  assert.equal(booking.origins[0].entry, 'src/app/book/page.tsx')
  await call('create_mockup', { captures: [real.id], order: 3 }, true)
  await call('create_mockup', { captures: [booking.id], order: 3 }, true)
  const mail = await call('create_mockup', { captures: [booking.id], order: 2 })
  assert.equal(mail.accessory, 'correo')
  await call('upload_asset', { ...proposal, id: mail.id, order: 3 }, true)
  await call('upload_asset', { ...proposal, id: mail.id, order: 2 })
  const computer = await call('capture_screen', { device: 'ordenador', path: '/book' })
  const calendar = await call('create_mockup', { captures: [computer.id], order: 3 })
  assert.equal(calendar.accessory, 'calendario')
  await call('upload_asset', { ...proposal, id: calendar.id, order: 3 })
  assert.deepEqual((await gallery(repoSession))[2].origins, computer.origins)
  await call('load_demo', { path: '/portal/contact' })
  const hours = await call('capture_screen', { device: 'móvil', path: '/portal/contact' })
  assert.equal(hours.origins[0].path, '/portal/contact')
  assert.deepEqual([hours.origins[0].width, hours.origins[0].height], [1170, 2532])
  const mobileMock = await call('create_mockup', { captures: [hours.id], detail: [40, 20] })
  assert.deepEqual([mobileMock.width, mobileMock.height], [2560, 1440])
  await call('finish_demo')
  await call('capture_screen', { device: 'ordenador' }, true)
})
