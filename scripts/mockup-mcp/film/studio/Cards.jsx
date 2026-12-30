import { AbsoluteFill, OffthreadVideo, staticFile } from 'remotion'
import { Bar, Words } from './Screen.jsx'
import { clamp, mix, out, pop, smooth } from './motion.js'

/** La web detrás del título: tumbada y a oscuras, hasta que la voz la presenta. */
function Behind({ scene, film, seconds, reveal }) {
  if (!scene.video) return null
  const r = smooth(reveal)
  const phone = scene.device === 'móvil'
  if (phone) return <AbsoluteFill><OffthreadVideo src={staticFile(scene.video)} muted style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(26px) brightness(.45) saturate(1.2)', transform: 'scale(1.1)' }} /></AbsoluteFill>
  return (
    <AbsoluteFill style={{ perspective: 2100 }}>
      <div style={{ position: 'absolute', left: 960, top: mix(560, 500, r), width: 1600, height: 900, marginLeft: -800, marginTop: -450, transformStyle: 'preserve-3d', transform: `rotateX(${mix(46, 0, r)}deg) rotateZ(${mix(-19, 0, r)}deg) scale(${mix(1.36 + seconds * 0.012, 0.9, r)})`, filter: `blur(${(1 - r) * 5}px) brightness(${mix(0.62, 1, r)})` }}>
        <Bar height={44} size={{ width: 1600, height: 900 }} theme={film.theme} />
        <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: '0 0 18px 18px' }}>
          <OffthreadVideo src={staticFile(scene.video)} muted style={{ width: '100%', height: '100%', display: 'block' }} />
        </div>
      </div>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, ${film.theme.dark}b0 0%, ${film.theme.dark}40 75%)`, opacity: 1 - r }} />
    </AbsoluteFill>
  )
}

export function Title({ scene, film, t, seconds }) {
  const cue = scene.events?.find((e) => e.type === 'camera')?.t
  const reveal = cue === undefined ? 0 : (t - cue) / 1.5
  const away = smooth(reveal * 1.7)
  return (
    <AbsoluteFill>
      <Behind scene={scene} film={film} seconds={seconds} reveal={clamp(reveal)} />
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingBottom: 110, opacity: 1 - away, transform: `translateY(${-away * 90}px) scale(${1 + away * 0.06})` }}>
        <div style={{ maxWidth: 1450 }}><Words text={scene.heading ?? film.title} at={seconds - 0.35} size={138} align="center" accent={film.theme.accent} /></div>
        {scene.text && <div style={{ marginTop: 26, fontSize: 40, color: '#ffffffc4', opacity: smooth((seconds - 1.1) / 0.6), transform: `translateY(${(1 - out((seconds - 1.1) / 0.8)) * 24}px)` }}>{scene.text}</div>}
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

/** Explica una idea sin pantalla: cada ficha entra cuando se nombra. */
export function Cards({ scene, film, t, seconds }) {
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', gap: 60, paddingBottom: 120 }}>
      {scene.heading && <div style={{ maxWidth: 1400 }}><Words text={scene.heading} at={seconds - 0.3} size={92} align="center" /></div>}
      <div style={{ display: 'flex', gap: 30, perspective: 1600 }}>
        {scene.items.map((item, i) => {
          const k = (t - item.t) / 0.85
          return (
            <div key={i} style={{ width: Math.min(420, 1660 / scene.items.length - 30), padding: '38px 36px 42px', borderRadius: 34, background: 'linear-gradient(150deg, #172625F2, #091211F2)', boxShadow: '0 40px 90px #0009, inset 0 0 0 1.5px #ffffff22', opacity: smooth(k * 2.4), transform: `translateY(${(1 - pop(k)) * 90}px) rotateX(${(1 - out(k)) * -28}deg)` }}>
              <div style={{ width: 62, height: 62, borderRadius: 20, display: 'grid', placeItems: 'center', background: film.theme.accent, color: '#04110f', fontSize: 32, fontWeight: 700 }}>{i + 1}</div>
              <div style={{ marginTop: 26, fontSize: 42, fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.1 }}>{item.title}</div>
              {item.text && <div style={{ marginTop: 12, fontSize: 27, lineHeight: 1.38, color: '#ffffffb5' }}>{item.text}</div>}
            </div>
          )
        })}
      </div>
    </AbsoluteFill>
  )
}

export function End({ scene, film, seconds }) {
  return (
    <AbsoluteFill>
      {scene.video && (
        <AbsoluteFill>
          <OffthreadVideo src={staticFile(scene.video)} muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1.12 - Math.min(seconds, 8) * 0.008})`, filter: 'blur(9px) brightness(.5)' }} />
          <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, ${film.theme.dark}a0 0%, ${film.theme.dark}30 80%)` }} />
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingBottom: 100 }}>
        <div style={{ width: mix(0, 120, out((seconds - 0.2) / 0.8)), height: 6, borderRadius: 6, background: film.theme.accent, boxShadow: `0 0 34px ${film.theme.accent}`, marginBottom: 34 }} />
        <div style={{ maxWidth: 1500 }}><Words text={scene.heading ?? film.title} at={seconds - 0.4} size={132} align="center" /></div>
        {scene.text && <div style={{ marginTop: 22, fontSize: 42, color: '#ffffffcc', opacity: smooth((seconds - 1.1) / 0.6) }}>{scene.text}</div>}
        <div style={{ display: 'flex', gap: 16, marginTop: 44 }}>
          {scene.chips.map((c, i) => <span key={c} style={{ padding: '13px 27px 14px', borderRadius: 40, fontSize: 29, fontWeight: 550, background: '#0a1615d9', boxShadow: `inset 0 0 0 1.5px ${film.theme.accent}70`, opacity: smooth((seconds - 1.3 - i * 0.11) / 0.3), transform: `scale(${pop((seconds - 1.3 - i * 0.11) / 0.7)})` }}>{c}</span>)}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}
