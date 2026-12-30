import '@fontsource-variable/geist'
import { AbsoluteFill, Audio, continueRender, delayRender, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { useEffect, useState } from 'react'
import { Backdrop } from './Backdrop.jsx'
import { Captions } from './Captions.jsx'
import { Cards, End, Title } from './Cards.jsx'
import { Screen } from './Screen.jsx'
import { clamp, smooth } from './motion.js'

export const FONT = "'Geist Variable', sans-serif"
const KINDS = { title: Title, screen: Screen, cards: Cards, end: End }

/** Cómo entra una escena y cómo se aparta la anterior. */
function passage(kind, enter, leave) {
  const e = smooth(enter), l = smooth(leave)
  const style = { opacity: 1, transform: '', filter: '' }
  if (e < 1) {
    if (kind.in === 'glide') Object.assign(style, { opacity: smooth(enter * 1.6), transform: `translateX(${(1 - e) * 420}px) scale(${0.94 + e * 0.06})` })
    if (kind.in === 'dive') Object.assign(style, { opacity: smooth(enter * 1.5), transform: `scale(${0.72 + e * 0.28})`, filter: `blur(${(1 - e) * 10}px)` })
    if (kind.in === 'fade') style.opacity = e
    if (kind.in === 'wipe') style.clipPath = `inset(0 ${(1 - e) * 100}% 0 0)`
  }
  if (l > 0) {
    if (kind.out === 'glide') Object.assign(style, { opacity: 1 - smooth(leave * 1.5), transform: `translateX(${-l * 420}px) scale(${1 - l * 0.06})` })
    if (kind.out === 'dive') Object.assign(style, { opacity: 1 - smooth(leave * 1.4), transform: `scale(${1 + l * 0.5})`, filter: `blur(${l * 12}px)` })
    if (kind.out === 'fade') style.opacity = 1
  }
  return style
}

function Scene({ scene, before, next, film, overlap }) {
  const { fps } = useVideoConfig()
  const seconds = useCurrentFrame() / fps
  const total = scene.frames / fps
  const Kind = KINDS[scene.kind]
  const enter = scene.first ? 1 : seconds / overlap
  const leave = next ? (seconds - (total - overlap)) / overlap : 0
  const style = passage({ in: scene.transition, out: next?.transition }, clamp(enter), clamp(leave))
  return (
    <AbsoluteFill>
      <AbsoluteFill style={style}>
        <Kind scene={scene} before={before} film={film} t={seconds - film.lead} seconds={seconds} total={total} />
      </AbsoluteFill>
      {scene.transition === 'wipe' && enter < 1 && (
        <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${smooth(enter) * 100}%`, width: 5, marginLeft: -2, background: film.theme.accent, boxShadow: `0 0 60px 16px ${film.theme.accent}88`, opacity: Math.sin(Math.PI * clamp(enter)) }} />
      )}
    </AbsoluteFill>
  )
}

export function Film({ props: film = {} }) {
  const { fps, durationInFrames } = useVideoConfig()
  const frame = useCurrentFrame()
  const [ready] = useState(() => delayRender('Fuentes'))
  useEffect(() => {
    Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${FONT}`, 'áéñ¿Aa'))).then(() => continueRender(ready))
  }, [ready])
  if (!film.scenes) return null
  // La música baja mientras se habla y sube en los huecos.
  const music = (f) => {
    const t = f / fps
    const talk = Math.max(...film.scenes.map((s) => {
      const from = s.from / fps + film.lead
      return Math.min(smooth((t - from + 0.35) / 0.35), smooth((from + s.voice - t + 0.5) / 0.5))
    }))
    return (0.62 - 0.36 * talk) * smooth(t / 0.8) * smooth((durationInFrames / fps - t) / 1.8)
  }
  return (
    <AbsoluteFill style={{ background: film.theme.dark, fontFamily: FONT, color: '#fff', overflow: 'hidden' }}>
      <Backdrop theme={film.theme} t={frame / fps} />
      {film.scenes.map((scene, i) => (
        <Sequence key={i} from={scene.from} durationInFrames={scene.frames} name={`${i + 1} ${scene.kind}`}>
          <Scene scene={scene} before={film.scenes[i - 1]} next={film.scenes[i + 1]} film={film} overlap={film.overlap} />
        </Sequence>
      ))}
      {film.captions && <Captions film={film} />}
      <AbsoluteFill style={{ background: '#000', opacity: Math.max(1 - smooth(frame / fps / 0.5), 1 - smooth((durationInFrames - 1 - frame) / fps / 0.7)) }} />
      {film.scenes.map((s, i) => (
        <Sequence key={i} from={s.from + Math.round(film.lead * fps)} layout="none"><Audio src={staticFile(s.audio)} /></Sequence>
      ))}
      {film.sounds.map((s, i) => (
        <Sequence key={i} from={Math.max(0, s.from)} layout="none"><Audio src={staticFile(s.file)} volume={s.volume} /></Sequence>
      ))}
      {film.music && <Audio src={staticFile(film.music)} volume={music} />}
    </AbsoluteFill>
  )
}
