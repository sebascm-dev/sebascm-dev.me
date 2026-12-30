import { AbsoluteFill, OffthreadVideo, staticFile } from 'remotion'
import { cameraAt, clamp, mix, mouseAt, out, pop, smooth, window01 } from './motion.js'

// Dónde descansa cada aparato en el lienzo de 1920 × 1080. Debajo queda sitio para los subtítulos.
const PLACES = {
  ordenador: { size: { width: 1600, height: 900 }, scale: 0.9, x: 960, y: 500, bar: 44 },
  móvil: { size: { width: 390, height: 844 }, scale: 1.04, x: 1330, y: 484, bar: 0 },
}

const seenBy = (device) => ({ width: (device === 'móvil' ? 1000 : 1920) / PLACES[device].scale, height: 1080 / PLACES[device].scale })

/** En una cortina o una continuación, el encuadre es el que dejó la escena anterior: así casan las dos imágenes. */
const inherited = (scene, before) =>
  (scene.transition === 'wipe' || scene.continues) && before?.kind === 'screen' && before.device === scene.device
    ? cameraAt(before.events, PLACES[scene.device].size, seenBy(scene.device), 1e6)
    : undefined

export function Screen({ scene, before, film, t, seconds, total }) {
  const phone = scene.device === 'móvil'
  const place = PLACES[scene.device]
  const { size, scale } = place
  const cam = cameraAt(scene.events, size, seenBy(scene.device), t, inherited(scene, before))
  const z = scale * cam.z
  const close = clamp((cam.z - 1) / 0.6)
  // Entrada en perspectiva y un balanceo leve que se apaga al acercarse, para leer sin distracción.
  const land = scene.still ? 1 : out(seconds / 1.3)
  const sway = (1 - close) * (phone ? 1 : 0.55)
  const tilt = {
    x: (1 - land) * 16 + Math.sin(seconds * 0.55) * 1.2 * sway * (scene.still ? 0 : 1),
    y: (1 - land) * (phone ? -34 : -12) + (phone ? -9 * (1 - close) : 0) + Math.sin(seconds * 0.42 + 1) * 2 * sway * (scene.still ? 0 : 1),
  }
  const at = { x: place.x + (phone ? close * 70 : 0), y: place.y }
  const mouse = mouseAt(scene.events, scene.start, t)
  const clicks = scene.events.filter((e) => e.type === 'click')
  return (
    <>
    {phone && (
      // La misma escena, desenfocada, llena de luz el hueco que deja el móvil.
      // Sobresale del lienzo para que no se vea su borde al entrar y salir.
      <AbsoluteFill style={{ opacity: 0.62, left: -520, width: 2960 }}>
        <OffthreadVideo src={staticFile(scene.video)} muted style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(46px) brightness(.62) saturate(1.35)', transform: 'scale(1.2)' }} />
        <AbsoluteFill style={{ background: `linear-gradient(90deg, ${film.theme.dark}d9, ${film.theme.dark}40 75%)` }} />
      </AbsoluteFill>
    )}
    <AbsoluteFill style={{ perspective: 2300, perspectiveOrigin: `${at.x}px 45%` }}>
      <div style={{ position: 'absolute', left: at.x, top: at.y + (1 - land) * 130, transformStyle: 'preserve-3d', transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${z}) translate(${-cam.x}px, ${-cam.y}px)`, transformOrigin: '0 0', width: size.width, height: size.height }}>
        {phone ? <Phone size={size} /> : <Bar height={place.bar} theme={film.theme} size={size} />}
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: phone ? 52 : '0 0 18px 18px', background: '#000' }}>
          <OffthreadVideo src={staticFile(scene.video)} muted style={{ width: '100%', height: '100%', display: 'block' }} />
          {scene.events.filter((e) => e.type === 'focus').map((e, i) => <Spot key={i} e={e} t={t} size={size} z={cam.z} accent={film.theme.accent} />)}
          {clicks.map((e, i) => <Ripple key={i} e={e} t={t} z={cam.z} color={film.theme.accent} touch={phone} />)}
        </div>
        {phone && <Island />}
        {!phone && <Pointer at={mouse} z={cam.z} press={clicks.reduce((p, e) => Math.max(p, window01(t, e.t - 0.06, 0.24, 0.08)), 0)} shown={scene.pointer ? smooth((seconds - 0.3) / 0.4) : 0} />}
      </div>
      <Notes scene={scene} film={film} t={t} seconds={seconds} total={total} phone={phone} />
    </AbsoluteFill>
    </>
  )
}

export function Bar({ height, size, theme }) {
  return (
    <>
      <div style={{ position: 'absolute', left: 0, right: 0, top: -height, bottom: 0, borderRadius: 18, boxShadow: `0 60px 130px -20px #000c, 0 20px 50px #0008, 0 0 140px ${theme.accent}1f` }} />
      <div style={{ position: 'absolute', left: 0, top: -height, width: size.width, height: height + 1, borderRadius: '18px 18px 0 0', background: 'linear-gradient(#26302f, #1b2423)', boxShadow: 'inset 0 1.5px 0 #ffffff2e', display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 20 }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: '50%', background: c }} />)}
        <span style={{ position: 'absolute', left: '50%', top: 9, width: 460, height: height - 18, marginLeft: -230, borderRadius: 9, background: '#ffffff12' }} />
      </div>
    </>
  )
}

function Phone({ size }) {
  return (
    <>
      <div style={{ position: 'absolute', inset: -14, borderRadius: 66, background: 'linear-gradient(135deg, #59615f, #171b1b 28%, #0b0d0d 70%, #4a5250)', boxShadow: '0 70px 120px -20px #000d, 0 20px 50px #0009' }} />
      <div style={{ position: 'absolute', inset: -10, borderRadius: 62, background: '#050606' }} />
      <div style={{ position: 'absolute', left: -17, top: size.height * 0.2, width: 4, height: 60, borderRadius: 3, background: '#2f3635' }} />
      <div style={{ position: 'absolute', right: -17, top: size.height * 0.25, width: 4, height: 92, borderRadius: 3, background: '#2f3635' }} />
    </>
  )
}
const Island = () => <div style={{ position: 'absolute', left: '50%', top: 11, width: 112, height: 32, marginLeft: -56, borderRadius: 20, background: '#000' }} />

/** Oscurece lo demás y enmarca lo que se está contando. */
function Spot({ e, t, size, z, accent }) {
  const seconds = e.seconds ?? 2.4
  const k = window01(t, e.t, seconds, 0.32)
  if (k <= 0) return null
  const grow = mix(26, 9, out((t - e.t) / 0.45))
  const b = { x: e.box.x - grow, y: e.box.y - grow, w: e.box.w + grow * 2, h: e.box.h + grow * 2 }
  const under = b.y < 60 / z
  return (
    <div style={{ position: 'absolute', inset: 0, opacity: k }}>
      <div style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, borderRadius: 14, boxShadow: `0 0 0 ${size.width * 2}px #03090a8c, inset 0 0 0 ${2.6 / Math.sqrt(z)}px ${accent}, 0 0 46px ${accent}77` }} />
      {e.text && (
        <div style={{ position: 'absolute', left: clamp(b.x + b.w / 2, 150 / z, size.width - 150 / z), top: under ? b.y + b.h + 14 / z : b.y - 14 / z, transform: `translate(-50%, ${under ? 0 : -100}%) scale(${pop((t - e.t - 0.08) / 0.6)})`, transformOrigin: under ? '50% 0' : '50% 100%', padding: `${8 / z}px ${17 / z}px`, borderRadius: 30, background: accent, color: '#04110f', fontWeight: 650, fontSize: 25 / z, whiteSpace: 'nowrap', boxShadow: '0 8px 24px #0008' }}>
          {e.text}
        </div>
      )}
    </div>
  )
}

function Ripple({ e, t, z, color, touch }) {
  const k = (t - e.t) / 0.62
  if (k < -0.25 || k > 1) return null
  const r = (touch ? 30 : 38) / Math.sqrt(z)
  return (
    <>
      {touch && <div style={{ position: 'absolute', left: e.x - r * 0.6, top: e.y - r * 0.6, width: r * 1.2, height: r * 1.2, borderRadius: '50%', background: '#ffffff70', opacity: 1 - clamp(k), transform: `scale(${1 - 0.2 * clamp(k)})` }} />}
      {k > 0 && <div style={{ position: 'absolute', left: e.x - r, top: e.y - r, width: r * 2, height: r * 2, borderRadius: '50%', border: `${3.4 / z}px solid ${color}`, opacity: 1 - smooth(k), transform: `scale(${0.25 + out(k) * 1.05})` }} />}
    </>
  )
}

function Pointer({ at, z, press, shown }) {
  const s = (1.55 / Math.sqrt(z)) * (1 - press * 0.16)
  return (
    <svg width="28" height="32" viewBox="0 0 28 32" style={{ position: 'absolute', left: at.x - 3 * s, top: at.y - 2 * s, transform: `scale(${s})`, transformOrigin: '0 0', opacity: shown, filter: 'drop-shadow(0 3px 5px #0009)' }}>
      <path d="M3 2v22.5l5.6-5.2 3.7 8.7 4.2-1.8-3.7-8.5h7.7z" fill="#0b0f10" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

/** Rótulo de la escena y fichas que entran con la voz. En móvil ocupan el hueco de la izquierda. */
function Notes({ scene, film, t, seconds, total, phone }) {
  const notes = scene.events.filter((e) => e.type === 'note')
  const gone = smooth((total - seconds) / 0.35)
  if (phone)
    return (
      <div style={{ position: 'absolute', left: 170, top: 0, bottom: 130, width: 800, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26, opacity: gone }}>
        {scene.heading && <Words text={scene.heading} at={seconds - 0.35} size={104} />}
        {scene.text && <div style={{ fontSize: 34, lineHeight: 1.35, color: '#ffffffb8', opacity: smooth((seconds - 0.9) / 0.5), maxWidth: 680 }}>{scene.text}</div>}
        {notes.map((n, i) => <Note key={i} n={n} t={t} theme={film.theme} />)}
      </div>
    )
  const side = (n) => (mouseAt(scene.events, scene.start, n.t + 0.5).x > 800 ? { left: 90 } : { right: 90 })
  return (
    <>
      {scene.heading && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 22, display: 'flex', justifyContent: 'center', opacity: window01(seconds, 0.5, Math.min(3.6, total - 0.7), 0.35) }}>
          <div style={{ padding: '9px 24px 10px', borderRadius: 40, background: '#06100fe6', boxShadow: `inset 0 0 0 1.5px ${film.theme.accent}66, 0 12px 34px #0008`, fontSize: 27, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 13 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: film.theme.accent, boxShadow: `0 0 16px ${film.theme.accent}` }} />
            {scene.heading}
          </div>
        </div>
      )}
      {notes.map((n, i) => (
        <div key={i} style={{ position: 'absolute', bottom: 175, ...side(n) }}><Note n={n} t={t} theme={film.theme} solo /></div>
      ))}
    </>
  )
}

function Note({ n, t, theme, solo }) {
  const k = n.seconds ? window01(t, n.t, n.seconds, 0.3) : smooth((t - n.t) / 0.3)
  if (k <= 0 && solo) return null
  return (
    <div style={{ width: 'fit-content', maxWidth: 640, padding: '22px 30px 24px', borderRadius: 26, background: 'linear-gradient(140deg, #13201fF2, #081110F2)', boxShadow: '0 30px 70px #000a, inset 0 0 0 1.5px #ffffff24', opacity: k, transform: `translateY(${(1 - pop((t - n.t) / 0.75)) * 46}px)`, display: 'flex', gap: 20, alignItems: 'stretch' }}>
      <span style={{ width: 6, borderRadius: 6, background: theme.accent, boxShadow: `0 0 20px ${theme.accent}88` }} />
      <div>
        <div style={{ fontSize: 36, fontWeight: 650, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{n.title}</div>
        {n.text && <div style={{ fontSize: 26, color: '#ffffffb5', lineHeight: 1.35, marginTop: 6 }}>{n.text}</div>}
      </div>
    </div>
  )
}

/** Titular que sube palabra a palabra desde detrás de su propia línea. */
export function Words({ text, at, size, align = 'left', weight = 650, moments, accent }) {
  return (
    <div style={{ fontSize: size, fontWeight: weight, letterSpacing: '-0.045em', lineHeight: 1.04, textAlign: align, textWrap: 'balance' }}>
      {text.split(' ').map((word, i, all) => {
        const k = (at - (moments?.[i] ?? i * 0.07)) / 0.75
        return (
          <span key={i} style={{ display: 'inline-block', overflow: 'hidden', verticalAlign: 'top', padding: '0.06em 0.05em 0.16em 0', margin: '0 0.17em -0.1em 0' }}>
            <span style={{ display: 'inline-block', transform: `translateY(${(1 - out(k)) * 115}%) rotate(${(1 - out(k)) * 7}deg)`, transformOrigin: '0 100%', color: accent && i === all.length - 1 ? accent : undefined }}>{word}</span>
          </span>
        )
      })}
    </div>
  )
}
