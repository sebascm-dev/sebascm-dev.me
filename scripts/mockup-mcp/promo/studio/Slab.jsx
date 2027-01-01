import { Img, OffthreadVideo, Sequence, staticFile } from 'remotion'
import { clamp, DIM, EASE, mix, pop, smooth } from './space.js'

/** Chrome dibuja a tamaño 1 lo que está en perspectiva. Esta cara se pinta `k` veces más grande y se encoge al colocarla: así no se ve borrosa de cerca. */
export function Face({ w, h, k = 1, transform = '', style, children }) {
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, width: w * k, height: h * k, transformOrigin: '0 0', transform: `${transform} scale(${1 / k})`, ...style, ...(style?.borderRadius && { borderRadius: style.borderRadius * k }) }}>
      <div style={{ position: 'relative', width: w, height: h, zoom: k }}>{children}</div>
    </div>
  )
}
/** Cuánto hay que agrandar algo que se verá a escala s. */
export const crisp = (s) => clamp(Math.ceil(s * 2.4) / 2, 1, 6)
const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 > 150 }
const fill = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }

/** Barra de estado del móvil, pintada con el color que tiene la app justo debajo. */
function Status({ color = '#ffffff' }) {
  const ink = light(color) ? '#0a0d12' : '#ffffff'
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 55, background: color, color: ink }}>
      <span style={{ position: 'absolute', left: 0, width: 136, top: 18, textAlign: 'center', fontSize: 16.5, fontWeight: 620, letterSpacing: '-0.01em' }}>9:41</span>
      <svg width="68" height="14" viewBox="0 0 68 14" style={{ position: 'absolute', right: 30, top: 21 }} fill={ink}>
        {[0, 1, 2, 3].map((i) => <rect key={i} x={i * 4.7} y={9 - i * 2.6} width="3.1" height={3.4 + i * 2.6} rx="0.9" />)}
        <path d="M31.5 3.1c2.2 0 4.3.9 5.8 2.4l1.1-1.1A9.8 9.8 0 0 0 31.500 1.500a9.800 9.800 0 0 0-6.900 2.900l1.100 1.100a8.200 8.200 0 0 1 5.800-2.400Zm0 3.500c1.300 0 2.500.5 3.400 1.400l1.100-1.100a6.400 6.400 0 0 0-9 0l1.100 1.100c.9-.9 2.100-1.400 3.400-1.400Zm2.100 2.700a3 3 0 0 0-4.200 0l2.100 2.100 2.100-2.100Z" />
        <rect x="43.500" y="1.500" width="20" height="10.500" rx="3.200" fill="none" stroke={ink} strokeOpacity=".4" />
        <rect x="45" y="3" width="17" height="7.500" rx="2" /><rect x="64.800" y="5" width="1.400" height="3.600" rx=".7" opacity=".45" />
      </svg>
    </div>
  )
}

/** La presentación de la app: su color, su icono y su nombre, dentro de la propia pantalla. */
function Splash({ film, f, from, d }) {
  const k = EASE.land((f - from) / 34), { brand, theme } = film
  const color = brand.tile ?? '#ffffff', ink = light(color) ? theme.ink : '#ffffff'
  const letters = [...brand.name]
  return (
    <div style={{ ...fill, background: color, clipPath: k < 1 ? `circle(${k * 62}% at 50% 50%)` : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: d.w * 0.036 }}>
      {brand.icon && <Img src={staticFile(brand.icon)} style={{ width: d.w * 0.3, height: d.w * 0.3, objectFit: 'contain', transform: `scale(${pop((f - from - 1) / 46)}) rotate(${(1 - pop((f - from - 1) / 60)) * -14}deg)` }} />}
      <div style={{ fontSize: Math.min(d.w * 0.062, (d.w * 0.86) / (letters.length * 0.56)), fontWeight: 680, letterSpacing: '-0.045em', color: ink, whiteSpace: 'pre' }}>
        {letters.map((c, i) => { const e = EASE.land((f - from - 13 - i * 1.3) / 24); return <span key={i} style={{ display: 'inline-block', opacity: e, transform: `translateY(${(1 - e) * 0.7}em)`, filter: e < 0.97 ? `blur(${(1 - e) * 2.4}px)` : undefined }}>{c}</span> })}
      </div>
    </div>
  )
}

function Content({ screen, film, f, d }) {
  if (screen.type === 'splash') return <Splash film={film} f={f} from={screen.f} d={d} />
  const bar = screen.bars?.findLast((b) => b.f <= f - screen.f)?.color ?? screen.bars?.[0]?.color ?? screen.bar
  const style = { position: 'absolute', left: 0, top: d.top, width: d.w, height: d.h - d.top, display: 'block' }
  return (
    <div style={{ ...fill, background: bar }}>
      {screen.type === 'video'
        ? <Sequence from={screen.f} layout="none"><OffthreadVideo src={staticFile(screen.src)} muted endAt={screen.frames} style={style} /></Sequence>
        : <Img src={staticFile(screen.src)} style={style} />}
      {d.top === 54 && <Status color={bar} />}
    </div>
  )
}

/** Dedo: se acerca, aprieta y suelta una onda. */
function Touch({ touch, f, d, accent }) {
  const k = f - touch.f
  if (k < -20 || k > 34 + (touch.path?.length ?? 0)) return null
  const held = touch.path?.length ?? 0, p = touch.path?.findLast((q) => q.f <= f) ?? touch
  const come = EASE.land((k + 20) / 20), press = smooth((k + 5) / 5) * (1 - smooth((k - 3 - held) / 9)), wave = clamp((k - held) / 30), r = d.top === 54 ? 23 : 26
  const x = p.x + (1 - come) * 34, y = d.top + p.y + (1 - come) * 60
  return (
    <>
      {k >= held && <div style={{ position: 'absolute', left: x - r * 2.2, top: y - r * 2.2, width: r * 4.4, height: r * 4.4, borderRadius: '50%', background: `radial-gradient(circle, ${accent}00 42%, ${accent}66 70%, ${accent}00 72%)`, transform: `scale(${EASE.land(wave)})`, opacity: 1 - wave }} />}
      <div style={{ position: 'absolute', left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: '50%', background: `radial-gradient(circle at 36% 30%, #ffffffd9, ${accent}99 70%)`, boxShadow: `0 6px 18px #0005, inset 0 0 0 2px #ffffffd0`, opacity: come * (1 - smooth((k - held - 12) / 14)), transform: `scale(${mix(1.5, 1, come) * (1 - press * 0.24)})` }} />
    </>
  )
}

export function Screen({ screens, film, f, d, touches = [] }) {
  const live = screens.filter((s) => s.f <= f), now = live.at(-1), before = live.at(-2)
  if (!now) return null
  const span = now.how === 'desliza' ? 30 : 16, k = now.how === 'corte' ? 1 : (f - now.f) / span, e = now.how === 'desliza' ? EASE.glide(k) : smooth(k)
  return (
    <>
      {before && k < 1 && <div style={{ ...fill, transform: now.how === 'desliza' ? `translateX(${-e * 30}%)` : undefined }}><Content screen={before} film={film} f={f} d={d} /></div>}
      <div style={{ ...fill, ...(now.how === 'desliza' ? { transform: `translateX(${(1 - e) * 100}%)` } : { opacity: e }) }}><Content screen={now} film={film} f={f} d={d} /></div>
      {touches.map((t) => <Touch key={t.f} touch={t} f={f} d={d} accent={film.theme.accent} />)}
    </>
  )
}

/** Canto de metal: capas apiladas que se recogen en los bordes, como el marco de un móvil de verdad. */
function Edge({ d, layers, turn }) {
  const out = d.bezel + 2, half = d.deep / 2
  const shine = `linear-gradient(${118 + turn * 1.3}deg, #a9b0b8 0%, #4a4f57 16%, #2a2d33 38%, #646a73 52%, #24272c 70%, #8d949d 92%)`
  return Array.from({ length: layers }, (_, i) => {
    const z = -half + (d.deep * i) / (layers - 1), v = Math.abs(z / half), inset = d.bezel ? 5 * (1 - (1 - v ** 5) ** 0.5) : 0
    const mid = v < 0.3 && d.bezel
    return (
      <div key={i} style={{ position: 'absolute', inset: -out + inset, borderRadius: d.r + out - inset, background: shine, filter: `brightness(${1.12 - v * 0.35})`, transform: `translateZ(${z}px)` }}>
        {mid && [[-3.2, 128, 30], [-3.2, 190, 58], [-3.2, 262, 58]].map(([left, top, height]) => <span key={top} style={{ position: 'absolute', left: left - inset, top, width: 5, height, borderRadius: 2, background: '#6c727b' }} />)}
        {mid && <span style={{ position: 'absolute', right: -3.2 - inset, top: 222, width: 5, height: 94, borderRadius: 2, background: '#50555d' }} />}
      </div>
    )
  })
}

function Back({ d }) {
  const out = d.bezel - 2, half = d.deep / 2
  const lens = (left, top) => (
    <span key={left + '-' + top} style={{ position: 'absolute', left, top, width: 62, height: 62, borderRadius: '50%', background: 'radial-gradient(circle at 38% 32%, #6f86a6 0%, #1b2534 16%, #05070b 46%, #10141b 62%, #3c424b 66%, #878e98 72%, #2b2f36 80%)', boxShadow: '0 3px 9px #000a' }} />
  )
  return (
    <>
      <div style={{ position: 'absolute', inset: -out, borderRadius: d.r + out, background: 'linear-gradient(128deg, #565c66, #33373e 42%, #23262b 78%, #3d424a)', transform: `translateZ(${-half - 0.6}px) rotateY(180deg)`, backfaceVisibility: 'hidden' }} />
      {[2, 5, 8, 11].map((z) => <div key={z} style={{ position: 'absolute', right: 2, top: 2, width: 166, height: 172, borderRadius: 46, background: 'linear-gradient(130deg, #6a717b, #343840 60%, #4b5058)', transform: `translateZ(${-half - z}px) rotateY(180deg)`, backfaceVisibility: 'hidden' }}>{z === 11 && <>{lens(14, 14)}{lens(14, 94)}{lens(90, 54)}<span style={{ position: 'absolute', left: 112, top: 22, width: 20, height: 20, borderRadius: '50%', background: 'radial-gradient(circle, #fff6dd, #b9ae93)' }} /></>}</div>)}
    </>
  )
}

/** El aparato entero: canto, trasera, cristal y pantalla. */
export function Slab({ device, pose, children, shade = 0.42, plain = false, dim = 0, bare = false }) {
  const d = DIM[device], phone = device === 'móvil', turn = ((pose.ry % 360) + 540) % 360 - 180
  const seen = Math.abs(Math.sin((pose.ry * Math.PI) / 180)) + Math.abs(Math.sin((pose.rx * Math.PI) / 180))
  // Más capas cuanto más se ve el canto, para que no se noten los escalones.
  const layers = plain ? 7 : Math.round(clamp((d.deep * pose.s * seen) / 1.1, 8, 84)), half = d.deep / 2
  return (
    <div style={{ position: 'absolute', left: -d.w / 2, top: -d.h / 2, width: d.w, height: d.h, transformStyle: 'preserve-3d', transform: `translate3d(${pose.x}px, ${pose.y}px, ${pose.z}px) rotateX(${pose.rx}deg) rotateY(${pose.ry}deg) rotateZ(${pose.rz}deg) scale3d(${pose.s}, ${pose.s}, ${pose.s})` }}>
      {!bare && shade > 0 && <div style={{ position: 'absolute', inset: phone ? '30px 6px -34px' : '40px 20px -46px', borderRadius: 70, background: '#02060c', opacity: shade, filter: `blur(${phone ? 34 : 50}px)`, transform: `translate3d(18px, 34px, ${-half - 46}px)` }} />}
      {!bare && <Edge d={d} layers={layers} turn={turn} />}
      {!bare && phone && !plain && Math.abs(turn) > 80 && <Back d={d} />}
      <Face w={d.w + d.bezel * 2} h={d.h + d.bezel * 2} k={plain ? 1.5 : crisp(pose.s)} transform={`translate3d(${-d.bezel}px, ${-d.bezel}px, ${half + 0.4}px)`} style={{ borderRadius: d.r + d.bezel, background: bare ? 'transparent' : phone ? '#050608' : '#e9edf2', backfaceVisibility: 'hidden' }}>
        {!bare && <div style={{ ...fill, borderRadius: d.r + d.bezel, boxShadow: 'inset 0 0 0 1.6px #ffffff30' }} />}
        <div style={{ position: 'absolute', inset: d.bezel, borderRadius: bare ? 0 : d.r, overflow: 'hidden' }}>
          {children}
          {!phone && <Chrome />}
          {phone && !bare && <div style={{ position: 'absolute', left: '50%', bottom: 7, width: 132, height: 4.6, marginLeft: -66, borderRadius: 4, background: '#0a0d12', opacity: 0.82 }} />}
          {phone && !bare && <div style={{ position: 'absolute', left: '50%', top: 11, width: 116, height: 33, marginLeft: -58, borderRadius: 20, background: '#000' }} />}
          {dim > 0 && <div style={{ ...fill, background: '#03070d', opacity: dim }} />}
          {!bare && <div style={{ ...fill, background: `linear-gradient(112deg, #ffffff00 ${34 + turn * 0.9}%, #ffffff1f ${44 + turn * 0.9}%, #ffffff0a ${52 + turn * 0.9}%, #ffffff00 ${62 + turn * 0.9}%)` }} />}
        </div>
      </Face>
    </div>
  )
}

const Chrome = () => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 44, background: 'linear-gradient(#fbfcfd, #eef1f5)', boxShadow: 'inset 0 -1px 0 #0001', display: 'flex', alignItems: 'center', gap: 9, paddingLeft: 18 }}>
    {['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: '50%', background: c }} />)}
    <span style={{ position: 'absolute', left: '50%', top: 8, width: 420, height: 28, marginLeft: -210, borderRadius: 9, background: '#dfe4ea' }} />
  </div>
)
