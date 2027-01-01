import { AbsoluteFill, Img, random, staticFile } from 'remotion'
import { skin } from './Ground.jsx'
import { crisp, Face, Screen, Slab } from './Slab.jsx'
import { Giant } from './Type.jsx'
import { clamp, DIM, EASE, LENS, mix, pop, smooth } from './space.js'

/** Aros que salen del centro con cada golpe. Dan pulso a un texto solo. */
function Pulse({ film, f, from, color }) {
  const n = Math.floor((f - from) / film.beat)
  return [0, 1, 2, 3].map((i) => {
    const at = from + (n - i) * film.beat, k = (f - at) / (film.beat * 4)
    if (at < from || k > 1) return null
    return <div key={i} style={{ position: 'absolute', left: 960 - 900, top: 540 - 900, width: 1800, height: 1800, borderRadius: '50%', border: `${3 - k * 2}px solid ${color}`, opacity: (1 - k) * 0.34, transform: `scale(${0.16 + EASE.land(k) * 0.98})` }} />
  })
}

// Huecos alrededor del texto: nunca encima. [x, y, profundidad, giro]
const SLOTS = [[-640, -330, 80, 14], [650, -310, -60, -16], [-720, 90, 260, 18], [730, 110, 200, -18], [-420, 400, -40, 10], [470, 400, 90, -10], [20, -440, -200, 3], [60, 470, -160, -3], [-980, -140, -320, 24], [990, 330, -300, -22]]

/** Piezas reales de la app flotando a distintas distancias. */
function Floating({ pieces, f, from, end, soft }) {
  const t = f - from
  return (
    <AbsoluteFill style={{ perspective: LENS }}>
      <div style={{ position: 'absolute', left: 960, top: 540, transformStyle: 'preserve-3d', transform: `rotateY(${Math.sin(t / 70) * 5}deg) translateZ(${t * 0.9}px)` }}>
        {pieces.filter(Boolean).map((p, i) => {
          const [x, y, z, turn] = SLOTS[i % SLOTS.length], k = EASE.land((t - i * 4) / 44), gone = EASE.salida((f - end + 16) / 16)
          const s = Math.min(560 / p.box.w, 330 / p.box.h), far = Math.abs(z) > 180 ? 5 : 0, blur = soft ? 7 : far
          return (
            <div key={i} style={{ position: 'absolute', left: -p.box.w / 2, top: -p.box.h / 2, width: p.box.w, height: p.box.h, transformStyle: 'preserve-3d', transform: `translate3d(${x * (0.35 + 0.65 * k) * (1 + gone * 0.7)}px, ${y * (0.35 + 0.65 * k) * (1 + gone * 0.7) + Math.sin(f / 40 + i * 2) * 12}px, ${z - (1 - k) * 900}px) rotateY(${turn}deg) rotateX(${Math.sin(f / 52 + i) * 5}deg) rotateZ(${(random('g' + i) - 0.5) * 10}deg) scale(${s})` }}>
              <Face w={p.box.w} h={p.box.h} k={crisp(s)} style={{ borderRadius: Math.max(p.radius, 12), overflow: 'hidden', background: '#fff', opacity: smooth(k * 1.6) * (1 - gone) * (soft ? 0.5 : 1), filter: blur ? `blur(${blur}px)` : undefined, boxShadow: '0 40px 80px -14px #03101c66' }}>
                <Img src={staticFile(p.file)} style={{ width: '100%', height: '100%', display: 'block' }} />
              </Face>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

function Hook({ scene, film, f }) {
  return <>
    <Pulse film={film} f={f} from={scene.from} color={scene.dark ? film.theme.soft : film.theme.accent} />
    {scene.pieces.length > 0 && <Floating pieces={scene.pieces} f={f} from={scene.from} end={scene.from + scene.frames} soft />}
  </>
}

function Pains({ scene, film, f }) {
  const n = scene.items.length, w = Math.min(470, 1560 / n), end = scene.from + scene.frames
  return (
    <AbsoluteFill style={{ perspective: LENS }}>
      <div style={{ position: 'absolute', left: 960, top: scene.titled ? 620 : 540, transformStyle: 'preserve-3d', transform: `rotateX(${8 + Math.sin(f / 50) * 2}deg) rotateY(${Math.sin(f / 60) * 7}deg)` }}>
        {scene.items.map((it, i) => {
          const k = (f - it.f) / 44, e = pop(k), x = (i - (n - 1) / 2) * (w + 46), fall = EASE.salida((f - end + 20 - i * 3) / 22)
          const [glass, ink, edge] = scene.dark ? ['linear-gradient(150deg, #ffffff24, #ffffff0a)', '#fff', '#ffffff3d'] : ['#ffffff', film.theme.ink, '#ffffff']
          return (
            <div key={i} style={{ position: 'absolute', left: -w / 2, top: -w / 2, width: w, height: w, borderRadius: 58, background: glass, boxShadow: `0 50px 90px -30px #0008, inset 0 0 0 1.6px ${edge}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 34, color: ink, opacity: smooth(k * 3.4) * (1 - fall * 0.6), transform: `translate3d(${x}px, ${(1 - e) * 260 + fall * 1100}px, ${(1 - e) * -500}px) rotateX(${(1 - e) * 50}deg) rotateZ(${(i - (n - 1) / 2) * 3 + fall * (i % 2 ? -38 : 42)}deg)` }}>
              <div style={{ width: w * 0.37, height: w * 0.37, color: scene.dark ? film.theme.soft : film.theme.accent, transform: `rotate(${Math.sin((f - it.f) / 3.2) * 9 * Math.exp(-Math.max(0, f - it.f - 8) / 26)}deg)` }} dangerouslySetInnerHTML={{ __html: it.svg }} />
              <div style={{ fontSize: Math.min(58, (w * 0.84) / (it.text.length * 0.5)), fontWeight: 620, letterSpacing: '-0.045em' }}>{it.text}</div>
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

const Word = ({ scene, film, f }) => scene.words.map((w) => f >= w.f - 6 && f < w.end + 4 && <Giant key={w.f} word={w.word} f={f} from={w.f - 4} end={w.end} color={scene.dark ? '#ffffffeb' : film.theme.accent} />)
const Beats = ({ scene, film, f }) => scene.list.map((w) => f >= w.f && f < w.end && <Giant key={w.f} word={w.word} f={f} from={w.f - 5} end={1e9} size={Math.min(330, 1700 / (w.word.length * 0.53))} color={w.dark ? '#fff' : film.theme.ink} />)
const Cloud = ({ scene, f }) => <Floating pieces={scene.pieces} f={f} from={scene.from} end={scene.from + scene.frames} />

/** Sombra del color del fondo para que el texto se lea sobre el muro de pantallas. */
function Veil({ scene, film, f }) {
  const { base } = skin(film.theme, scene.mode), k = smooth((f - scene.from - 14) / 30) * (1 - smooth((f - scene.from - scene.frames - 2) / 14))
  return <AbsoluteFill style={{ opacity: k, background: `linear-gradient(90deg, ${base} 22%, ${base}e0 38%, ${base}00 66%)` }} />
}

function End({ scene, film, f }) {
  const { brand, theme, icon } = film, k = f - scene.land, size = 236, tile = brand.tile ?? '#fff'
  const e = pop(k / 46), touch = f - scene.tap, press = smooth((touch + 5) / 6) * (1 - smooth((touch - 2) / 12)), call = scene.call ? pop((f - scene.call) / 44) : 0
  if (k < -2) return null
  const ring = (at, color) => { const r = (k - at) / 46; return r > 0 && r < 1 && <div key={at} style={{ position: 'absolute', left: 960 + icon.x - 420, top: 540 + icon.y - 420, width: 840, height: 840, borderRadius: '50%', border: `${10 * (1 - r)}px solid ${color}`, opacity: (1 - r) * 0.7, transform: `scale(${0.2 + EASE.land(r) * 0.9})` }} /> }
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ perspective: LENS }}>
        <div style={{ position: 'absolute', left: 960, top: 540, transformStyle: 'preserve-3d' }}>
          {scene.beside.map((s) => {
            const r = EASE.land((k - 6) / 60), phone = s.device === 'móvil'
            return <Slab key={s.side} device={s.device} shade={0.3} pose={{ x: s.side * mix(1500, phone ? 800 : 1150, r), y: 210 + Math.sin(f / 48 + s.side) * 10, z: -120, rx: 10, ry: s.side * mix(-80, -30, r) + Math.sin(f / 60) * 2, rz: s.side * 11, s: phone ? 1.12 : 0.7 }}><Screen screens={[{ ...s, f: 0, how: 'corte' }]} film={film} f={f} d={DIM[s.device]} /></Slab>
          })}
        </div>
      </AbsoluteFill>
      {ring(0, theme.accent)}{ring(7, theme.soft)}
      <div style={{ position: 'absolute', left: 960 + icon.x - size / 2, top: 540 + icon.y - size / 2, width: size, height: size, borderRadius: 58, background: tile, display: 'grid', placeItems: 'center', overflow: 'hidden', boxShadow: `0 40px 80px -18px ${theme.deep}99, inset 0 0 0 1.5px #ffffff70`, opacity: smooth((k + 2) / 5), transform: `scale(${mix(0.45, 1, e)}) rotate(${(1 - e) * 24}deg)` }}>
        {brand.icon ? <Img src={staticFile(brand.icon)} style={{ width: '86%', height: '86%', objectFit: 'contain' }} /> : <span style={{ fontSize: 130, fontWeight: 800, letterSpacing: '-0.06em', color: theme.accent }}>{brand.name[0]}</span>}
        <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(112deg, #fff0 ${k * 2.2 - 50}%, #ffffffa6 ${k * 2.2 - 32}%, #fff0 ${k * 2.2 - 14}%)` }} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 540 + icon.y + 148, textAlign: 'center', fontSize: 44, fontWeight: 620, letterSpacing: '-0.035em', color: scene.dark ? '#fff' : theme.ink, opacity: smooth((k - 14) / 20), transform: `translateY(${(1 - EASE.land((k - 14) / 34)) * 26}px)` }}>{brand.name}</div>
      {scene.call && f >= scene.call && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: scene.beside.length ? 866 : 808, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 34, opacity: smooth((f - scene.call) / 10) }}>
          <div style={{ position: 'relative', padding: '26px 54px 28px', borderRadius: 60, background: `linear-gradient(100deg, ${theme.accent}, ${theme.deep} 190%)`, color: '#fff', fontSize: 44, fontWeight: 640, letterSpacing: '-0.03em', boxShadow: `0 26px 54px -14px ${theme.accent}b0, inset 0 1.5px 0 #ffffff5c`, transform: `translateY(${(1 - call) * 60}px) scale(${1 - press * 0.07})` }}>
            {scene.text}
            {touch > -24 && touch < 40 && <span style={{ position: 'absolute', right: 40 + (1 - EASE.land((touch + 24) / 24)) * -120, top: 34 + (1 - EASE.land((touch + 24) / 24)) * 130, width: 58, height: 58, borderRadius: '50%', background: 'radial-gradient(circle at 36% 30%, #ffffffe6, #ffffff70 70%)', boxShadow: '0 8px 22px #0006', opacity: smooth((touch + 24) / 10) * (1 - smooth((touch - 14) / 16)), transform: `scale(${1 - press * 0.25})` }} />}
          </div>
          {brand.url && <span style={{ fontSize: 42, fontWeight: 560, letterSpacing: '-0.03em', color: scene.dark ? '#ffffffd9' : theme.ink, opacity: smooth((f - scene.call - 10) / 20) * 0.8 }}>{brand.url}</span>}
        </div>
      )}
    </AbsoluteFill>
  )
}

const KINDS = { hook: Hook, pains: Pains, word: Word, beats: Beats, cloud: Cloud, veil: Veil, end: End }
export const BEHIND = new Set(['hook', 'word', 'cloud', 'pains'])
export function Scene({ scene, film, f }) {
  const Kind = KINDS[scene.kind]
  if (!Kind || f < scene.from - 8 || f > scene.from + scene.frames + 18) return null
  return <Kind scene={scene} film={film} f={f} />
}
export const punch = (film, f) => film.shots.reduce((n, s) => (['reveal', 'wall', 'beats', 'end'].includes(s.kind) && f >= s.from ? n + 0.022 * Math.exp(-clamp(f - s.from, 0, 400) / 7) : n), 1)
