// Del guion y las tomas al plan: dónde está el móvil en cada instante, qué se lee, qué suena y qué fondo hay.
// El móvil es un solo actor. Entre escenas no se corta: viaja de una postura a la siguiente.
import { ANGLES, clock, PHONED } from './script.mjs'
import { DIM, LENS, rotate } from './studio/space.js'

const ICON = { x: 0, y: -210 } // donde acaba el icono en el cierre
const words = (t) => t.split(/\s+/).filter(Boolean)
const plain = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
const DARK = new Set(['oscuro', 'vivo'])

/** Postura que deja un punto de la pantalla en un sitio del lienzo, con el aumento para llenar `fill`. */
export function aim(device, box, { at, fill, zoom, angle, top = true }) {
  const d = DIM[device], [rx, ry, rz] = angle
  const s = zoom ?? Math.max(0.9, Math.min(device === 'móvil' ? 2.3 : 1.7, fill.w / Math.max(box.w, 40), fill.h / Math.max(box.h, 40)))
  const p = { x: (box.x + box.w / 2 - d.w / 2) * s, y: ((top ? d.top : 0) + box.y + box.h / 2 - d.h / 2) * s, z: (d.deep / 2) * s }
  const q = rotate(p, { rx, ry, rz })
  return { x: at.x - q.x, y: at.y - q.y, z: -q.z, rx, ry, rz, s }
}

/** Cuánto invade el aparato el sitio del texto, mirando solo la franja en la que hay letras. */
function overlap(device, pose, sign) {
  const d = DIM[device]
  let over = 0
  for (const x of [-d.w / 2, d.w / 2]) for (let y = -d.h / 2; y <= d.h / 2; y += 12) for (const z of [-d.deep / 2, d.deep / 2]) {
    const q = rotate({ x: x * pose.s, y: y * pose.s, z: z * pose.s }, pose), k = LENS / (LENS - pose.z - q.z)
    if (Math.abs((pose.y + q.y) * k) < 190) over = Math.max(over, (sign < 0 ? -40 : -20) - sign * (pose.x + q.x) * k)
  }
  return over
}
/** Encuadra con un texto al lado: aparta un poco el aparato y, si no basta, lo aleja. */
export function beside(device, box, view) {
  let pose = aim(device, box, view)
  if (!view.at.x) return pose
  const sign = Math.sign(view.at.x)
  for (let i = 0; i < 12 && overlap(device, pose, sign) > 70; i++) pose = aim(device, box, { ...view, zoom: pose.s * 0.95 })
  return { ...pose, x: pose.x + sign * Math.min(70, overlap(device, pose, sign)) }
}

/** Instante de cada palabra de un rótulo: con la voz si la dice, y si no, a medio golpe. */
function moments(text, from, beat, line, zero) {
  const list = words(text.replace(/\*/g, '')), spoken = line?.words.map((w) => plain(w.text)) ?? []
  const first = spoken.findIndex((_, i) => list.every((w, n) => spoken[i + n] === plain(w)))
  if (first >= 0) {
    const times = list.map((_, n) => Math.round(zero + line.words[first + n].start * 60) - 5)
    if (times[0] >= from - 30) return times
  }
  const gap = Math.min(beat / 2, (beat * 2) / list.length)
  return list.map((_, n) => Math.round(from + n * gap))
}

export function plan(film, { lines = [], takes = [], stock = { screens: {}, pieces: {} } } = {}) {
  const time = clock(film), { beat } = time, b = (n) => Math.round(n * beat)
  const screens = { ...stock.screens, ...Object.assign({}, ...takes.map((t) => t.saved)) }
  const pieces = { ...stock.pieces, ...Object.assign({}, ...takes.map((t) => t.pieces)) }
  const runs = [], texts = [], grounds = [], sounds = [], scenes = [], voices = []
  const sound = (name, f, gain = 1) => sounds.push({ name, f: Math.max(0, Math.round(f)), gain })
  const still = (name) => ({ type: 'still', src: screens[name]?.file, bar: screens[name]?.bar })
  let drop, landing, hits = []
  let run, turn = 0, pose, touch, flip = false

  const go = (f, dur, next, ease = 'glide') => {
    pose = { ...next, ry: next.ry + turn }
    run.keys.push({ f, dur: Math.max(1, dur), pose, ease })
  }
  const show = (f, screen, how = 'corte') => run.screens.push({ f, ...screen, how })

  time.shots.forEach((shot, i) => {
    const { from, frames } = shot, end = from + frames
    const mode = shot.ground ?? grounds.at(-1)?.mode ?? 'claro', dark = DARK.has(mode)
    const line = lines[i], zero = from + b(0.25)
    if (line) voices.push({ index: i, line: line.take, f: zero, seconds: line.seconds })
    // El fondo entra desde donde se ha tocado: el botón se hace pantalla.
    if (mode !== grounds.at(-1)?.mode) {
      const how = !grounds.length ? 'corte' : shot.kind === 'word' ? 'barrido' : 'iris'
      grounds.push({ f: how === 'iris' && touch && from - touch.f < b(2) ? from - 4 : from - (how === 'corte' ? 0 : 3), mode, how, x: touch && from - touch.f < b(2) ? touch.x : 0, y: touch && from - touch.f < b(2) ? touch.y : 0 })
    }
    const say = (text, f, stop, place, size) => texts.push({ text, at: moments(text, f, beat, line, zero), end: stop, place, size, dark })
    const phoned = PHONED.includes(shot.kind) && (shot.kind !== 'end' || run)
    if (!phoned && run) { leave(run, from); run = undefined }
    if (phoned && (!run || (shot.device && shot.device !== run.device))) {
      if (run) leave(run, from)
      run = { device: shot.device, from, to: end, keys: [], screens: [], touches: [], lifts: [], crowd: [], tilt: [] }
      runs.push(run)
      turn = 0
      if (shot.kind !== 'reveal') go(from, 1, { x: 0, y: 1500, z: 0, rx: -30, ry: -70, rz: 14, s: 1 })
    }
    if (run) run.to = end
    const phone = run?.device === 'móvil', fresh = run?.from === from

    if (shot.kind === 'hook') {
      const each = frames / shot.lines.length
      shot.lines.forEach((t, n) => say(t, from + n * each + (n || i ? 2 : 8), from + (n + 1) * each, 'centro', 188))
      scenes.push({ kind: 'hook', from, frames, dark, pieces: shot.pieces.map((p) => pieces[p]) })
      sound('hondo', from + 6, 0.8)
      if (i === 0) sound('subida', end - b(2), 0.5)
    }
    if (shot.kind === 'pains') {
      const gap = b(shot.beats >= 6 ? 1.25 : 1)
      if (shot.text) say(shot.text, from + 2, end, 'arriba', 96)
      const items = shot.items.map((item, n) => ({ ...item, f: from + 2 + n * gap }))
      items.forEach((it) => sound('golpe', it.f + 3, 0.7))
      scenes.push({ kind: 'pains', from, frames, dark, items, titled: Boolean(shot.text) })
      sound('subida', end - b(2), 0.7)
    }
    if (shot.kind === 'reveal') {
      const open = b(Math.min(3.5, shot.beats * 0.38)), d = DIM[shot.device], cover = phone ? 5.4 : 1.62
      const side = Boolean(shot.text)
      // La música estalla cuando el aparato se pone de frente, en un tiempo exacto.
      drop = from + b(Math.round(open / beat) + 1)
      show(from, { type: 'splash' })
      go(from, 1, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: cover * 1.06 })
      go(from + 1, open - 1, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: cover }, 'linear')
      turn = phone ? 360 : 0
      const rest = aim(shot.device, { x: 0, y: 0, w: d.w, h: d.h - d.top }, { at: { x: side ? 410 : 0, y: 0 }, zoom: phone ? 1.14 : 0.86, angle: [8, side ? -24 : -14, side ? 6 : 3] })
      go(from + open, b(2), rest, 'vuelo')
      show(from + open + Math.round(b(2) * (phone ? 0.47 : 0.3)), still(shot.screen), phone ? 'corte' : 'funde')
      if (side) say(shot.text, from + open + b(1.5), end, 'izquierda', 132)
      sound('impacto', from, 1); sound('brillo', from + b(0.5), 0.7); sound('barrido-largo', from + open, 0.9)
      scenes.push({ kind: 'reveal', from, frames, open: from + open })
    }
    if (shot.kind === 'use') {
      const take = takes.find((t) => t.index === i)
      if (take) show(from, { type: 'video', src: take.file, from: 0, frames: take.frames, bars: take.bars }, fresh || !shot.path ? 'corte' : time.shots[i - 1]?.kind === 'reveal' ? 'funde' : 'desliza')
      const told = shot.steps.some((s) => s.text), side = shot.side ?? (told ? ((flip = !flip) ? 'izquierda' : 'derecha') : 'centro')
      const at = { x: told && side !== 'centro' ? (side === 'izquierda' ? 450 : -450) : 0, y: told && side === 'centro' ? 150 : 0 }
      const wide = told && side !== 'centro', seat = run.seat ?? 0
      run.seat = at.x
      shot.steps.forEach((step, n) => {
        const f = from + step.from, stop = f + step.frames, e = take?.events[n]
        const d = DIM[shot.device], box = e?.after && step.do !== 'lift' ? e.after : e?.focus ?? { x: 0, y: 0, w: d.w, h: d.h - d.top }
        const angle = ANGLES[step.angle ?? (wide ? [side, 'picado', 'contrapicado'][n % 3] : ['frente', 'izquierda', 'derecha'][n % 3])]
        const look = beside(shot.device, box, { at, fill: wide ? { w: 860, h: 900 } : { w: 1250, h: 820 }, zoom: step.zoom, angle })
        const lead = n || !fresh ? b(0.3) : 0
        if (step.do !== 'lift') go(f - lead, b(1.5), look, n || !fresh ? 'glide' : 'land')
        else {
          // El aparato se aparta hacia el fondo y la pieza se queda con el plano.
          const back = { ...look, x: look.x * 0.5 + at.x * 0.4, y: look.y * 0.4, z: -900, rx: look.rx * 0.6, ry: look.ry * 0.5, rz: look.rz * 0.6, s: Math.min(look.s, 1.5) }
          go(f + 2, b(1.4), back)
          const list = e?.pieces ?? [], room = wide ? 740 : 1300, tall = list.length > 1 ? 820 / list.length : 760
          list.forEach((p, k) => {
            const s = Math.min(room / p.box.w, tall / (p.box.h * (list.length > 1 ? 1.14 : 1)), 3.1), gap = p.box.h * s + 26
            const fan = list.length > 1
            run.lifts.push({ ...p, f: f + Math.round(k * beat * 0.35), stop, last: n === shot.steps.length - 1, to: { x: at.x + (fan ? (k - (list.length - 1) / 2) * (wide ? 34 : 60) : 0), y: at.y + (k - (list.length - 1) / 2) * gap, z: 40 + k * 70, rx: 9, ry: wide ? (side === 'izquierda' ? -19 : 19) : -9, rz: wide ? (side === 'izquierda' ? 4 : -4) : 2, s } })
            sound('despega', f + k * beat * 0.35, 0.75)
          })
          sound('barrido', f + step.frames - b(0.7), 0.5)
        }
        // Tras el gesto, la cámara va al resultado. Si el dedo arrastra, lo acompaña.
        if (e?.then && step.do !== 'lift') go(from + e.act + 2, e.path ? Math.max(b(1.5), e.path.length) : b(1.5), beside(shot.device, e.then, { at, fill: wide ? { w: 860, h: 900 } : { w: 1250, h: 820 }, zoom: step.zoom, angle: ANGLES[step.angle ?? side] ?? ANGLES.frente }))
        if (n || !fresh) sound(step.do === 'lift' ? 'barrido-largo' : 'barrido', f - lead, step.do === 'lift' ? 0.5 : 0.35)
        if (e?.x !== undefined) {
          run.touches.push({ f: from + e.act, x: e.x, y: e.y, path: e.path?.map((p) => ({ ...p, f: p.f + from })), stop })
          sound('toque', from + e.act, 1)
          const d2 = DIM[shot.device], q = rotate({ x: (e.x - d2.w / 2) * look.s, y: (d2.top + e.y - d2.h / 2) * look.s, z: (d2.deep / 2) * look.s }, look), k = LENS / (LENS - (look.z + q.z))
          touch = { f: from + e.act, x: (look.x + q.x) * k, y: (look.y + q.y) * k }
        }
        if (step.do === 'type') for (let k = 0; k < step.value.length; k++) sound('tecla', from + (e?.act ?? 0) + k * 6, 0.4)
        if (step.text) {
          const after = shot.steps.slice(n + 1).findIndex((s) => s.text)
          // Si el aparato cambia de lado, el texto espera a que pase.
          const crossing = !n && !fresh && Math.sign(at.x) !== Math.sign(seat)
          say(step.text, f + (crossing ? b(0.7) : n || i ? 2 : 6), after < 0 ? end : from + shot.steps[n + 1 + after].from, side === 'centro' ? 'arriba' : side, side === 'centro' ? 100 : 124)
        }
      })
    }
    if (shot.kind === 'word') {
      const each = b(shot.each)
      shot.words.forEach((w, n) => {
        const f = from + n * each
        if (n || !fresh) turn += 360
        go(f - (n || !fresh ? b(0.5) : 0), b(1.5), { x: 0, y: 0, z: 0, rx: 4, ry: n % 2 ? 12 : -12, rz: n % 2 ? -3 : 3, s: 1.08 }, 'vuelo')
        show(f + (n || !fresh ? b(0.2) : 0), still(w.screen))
        sound('barrido-largo', f - b(0.5), 0.6); sound('golpe', f + b(0.25), 0.8)
      })
      scenes.push({ kind: 'word', from, frames, dark, mode, words: shot.words.map((w, n) => ({ word: w.word, f: from + n * each, end: from + (n + 1) * each })) })
    }
    if (shot.kind === 'trio') {
      const y = shot.text ? 330 : 40
      go(from - b(0.3), b(1.5), { x: 0, y, z: 0, rx: 5, ry: 0, rz: 0, s: shot.text ? 1.12 : 1.04 })
      show(from + b(0.3), still(shot.screens[1]), 'funde')
      run.crowd.push(...[-1, 1].map((k) => ({ ...still(shot.screens[k + 1]), f: from + b(0.35), end, a: { x: 0, y, z: -140, ry: 0, s: 0.96 }, z: { x: k * (phone ? 520 : 900), y: y + 46, z: -190, ry: k * -20, s: 0.98 } })))
      if (shot.text) say(shot.text, from + b(0.5), end, 'arriba', 112)
      sound('barrido-largo', from, 0.7)
    }
    if (shot.kind === 'wall') {
      const s = phone ? 0.94 : 0.5, gx = (DIM[run.device].w + 62) * s, gy = (DIM[run.device].h + 74) * s, off = shot.text ? 380 : 0
      go(from - b(0.3), b(1.6), { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s })
      show(from + b(0.2), still(shot.screens[0]), 'funde')
      // El del centro pasa de una pantalla a otra con la música.
      for (let n = 2; n < shot.beats - 1; n++) show(from + b(n), still(shot.screens[(n - 1) % shot.screens.length]), 'funde')
      run.tilt.push({ f: from + b(0.2), dur: b(2.4), x: off, y: 0, z: -140, rx: 26, ry: -20, rz: 16 }, { f: from + b(1.6), dur: frames, x: off - 30, y: 0, z: 90, rx: 20, ry: -27, rz: 12 }, { f: end - b(0.5), dur: b(1.1), x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 })
      let k = 1
      for (const c of [-3, -2, -1, 0, 1, 2, 3]) for (const r of [-2, -1, 0, 1, 2]) {
        if (!c && !r) continue
        const shift = c % 2 ? gy / 2 : 0
        run.crowd.push({ ...still(shot.screens[k++ % shot.screens.length]), f: from + b(0.1) + Math.abs(c) * 3, end: end + b(0.4), dim: true, drift: c ? (c % 2 ? -1 : 1) * 1.7 : 0, a: { x: c * gx * 1.7, y: r * gy + shift + Math.sign(c || r) * 900, z: 0, ry: 0, s }, z: { x: c * gx, y: r * gy + shift, z: 0, ry: 0, s } })
      }
      if (shot.text) { say(shot.text, from + b(1), end, 'izquierda', 138); scenes.push({ kind: 'veil', from, frames, mode }) }
      sound('impacto', from, 0.6); sound('barrido-largo', from, 0.8)
    }
    if (shot.kind === 'cloud') {
      scenes.push({ kind: 'cloud', from, frames, dark, pieces: shot.pieces.map((p) => pieces[p]) })
      shot.lines.forEach((t, n) => say(t, from + 3 + (n * frames) / shot.lines.length, from + ((n + 1) * frames) / shot.lines.length, 'centro', 150))
      sound('despega', from, 0.7)
    }
    if (shot.kind === 'beats') {
      const each = b(shot.each)
      const modes = mode === 'vivo' ? ['vivo', 'claro', 'oscuro'] : mode === 'oscuro' ? ['oscuro', 'vivo', 'claro'] : [mode, 'vivo', 'oscuro']
      const list = shot.words.map((word, n) => ({ word, f: from + n * each, end: from + (n + 1) * each, mode: modes[n % 3], dark: DARK.has(modes[n % 3]) }))
      list.slice(1).forEach((w) => grounds.push({ f: w.f, mode: w.mode, how: 'corte' }))
      hits.push(...list.map((w) => w.f))
      list.forEach((w) => sound('impacto', w.f, 0.4))
      scenes.push({ kind: 'beats', from, frames, list })
    }
    if (shot.kind === 'end') {
      const land = from + (run ? b(1) : 4)
      landing = from
      if (run) {
        turn += 180
        go(from - b(0.25), b(1.25), { ...ICON, z: 0, rx: 0, ry: 0, rz: 0, s: phone ? 0.24 : 0.1 }, 'glide')
        run.to = land + 3
        sound('barrido-largo', from - b(0.25), 0.7)
      }
      const around = shot.screens.map((s, n) => ({ ...still(s), device: shot.device, side: n ? 1 : -1 }))
      say(shot.text, land + b(1.25), 1e9, shot.screens.length ? 'entre' : 'cierre', shot.screens.length ? 118 : 132)
      // El botón sale cuando se ha leído el lema, y el dedo lo pulsa en el tiempo siguiente.
      const read = texts.at(-1).at.at(-1), last = time.frames - b(0.5), on = (f) => from + Math.ceil((f - from) / beat) * beat
      const tap = shot.call && Math.round(Math.min(on(Math.max(read + b(1.5), land + b(4))), last)), call = shot.call && tap - b(1.5)
      scenes.push({ kind: 'end', beside: around, from, frames: time.frames + b(1) - from, land, dark, call, tap, text: shot.call })
      sound('impacto', land, 0.9); sound('brillo', land + 2, 0.9)
      if (shot.call) { sound('despega', call, 0.6); sound('toque', tap, 0.9) }
    }
  })

  function leave(gone, f) {
    const p = gone.keys.at(-1).pose
    gone.keys.push({ f: f - b(0.35), dur: b(0.8), ease: 'salida', pose: { ...p, x: p.x * 0.4, y: -1900, rx: p.rx - 35, ry: p.ry + 40, rz: p.rz + 10 } })
    gone.to = f + b(0.5)
    sound('barrido', f - b(0.3), 0.6)
  }
  // La última imagen se queda un golpe más, para que la música se apague con ella.
  const frames = time.frames + b(1)
  return { title: film.title, music: film.music, drop, land: landing, hits, theme: film.theme, brand: { name: film.brand.name, url: film.brand.url, tile: film.brand.tile, icon: stock.icon }, beat, frames, seconds: frames / 60, runs, texts, grounds, sounds, scenes, voices, icon: ICON, shots: time.shots.map(({ kind, from, frames, beats }) => ({ kind, from, frames, beats })) }
}

/** Subtítulos: lo que dice la voz, o lo que pone en pantalla si no habla nadie. */
export function captions(cut, lines) {
  const spoken = cut.voices.flatMap((v) => {
    const line = lines[v.index], zero = v.f / 60, size = (ws) => ws.reduce((n, w) => n + w.text.length + 1, 0)
    const phrases = line.words.reduce((all, w) => { all.at(-1).push(w); if (/[.?!…]$/.test(w.text)) all.push([]); return all }, [[]]).filter((ws) => ws.length)
    // Una frase larga se parte en trozos parecidos: así nunca queda una palabra suelta.
    const groups = phrases.flatMap((ws) => {
      const parts = Math.ceil(size(ws) / 46), share = size(ws) / parts, out = [[]]
      for (const w of ws) { if (out.length < parts && size(out.at(-1)) + w.text.length / 2 > share) out.push([]); out.at(-1).push(w) }
      return out
    })
    return groups.map((words, i) => ({ start: zero + words[0].start, end: zero + (groups[i + 1]?.[0].start ?? words.at(-1).end + 0.3) - 0.02, words }))
  })
  if (spoken.length) return spoken
  return cut.texts.map((t) => ({ start: t.at[0] / 60, end: Math.min(t.end, cut.frames) / 60 - 0.05, words: [{ text: t.text.replace(/\*/g, '') }] }))
}
