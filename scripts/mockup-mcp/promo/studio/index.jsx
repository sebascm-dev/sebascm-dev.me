import '@fontsource-variable/geist'
import { useEffect, useState } from 'react'
import { AbsoluteFill, Composition, continueRender, delayRender, registerRoot, useCurrentFrame } from 'remotion'
import { Ground } from './Ground.jsx'
import { BEHIND, punch, Scene } from './Scenes.jsx'
import { smooth } from './space.js'
import { Run } from './Stage.jsx'
import { Line } from './Type.jsx'

const FONT = "'Geist Variable', sans-serif"

function Promo({ film }) {
  const f = useCurrentFrame()
  const [ready] = useState(() => delayRender('Fuentes'))
  useEffect(() => { Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`, 'áéñ¿Aa'))).then(() => continueRender(ready)) }, [ready])
  if (!film) return null
  return (
    <AbsoluteFill style={{ background: '#000', fontFamily: FONT, overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: `scale(${punch(film, f)})` }}>
        <Ground film={film} f={f} />
        {film.scenes.filter((s) => BEHIND.has(s.kind)).map((s) => <Scene key={s.from + s.kind} scene={s} film={film} f={f} />)}
        {film.runs.map((r) => <Run key={r.from} run={r} film={film} f={f} />)}
        {film.scenes.filter((s) => !BEHIND.has(s.kind)).map((s) => <Scene key={s.from + s.kind} scene={s} film={film} f={f} />)}
        {film.texts.map((t, i) => <Line key={i} line={t} film={film} f={f} />)}
      </AbsoluteFill>
      <AbsoluteFill style={{ background: '#000', opacity: smooth((f - film.frames + 22) / 20) }} />
    </AbsoluteFill>
  )
}

registerRoot(() => (
  <Composition id="promo" component={Promo} calculateMetadata={({ props }) => ({ durationInFrames: Math.max(1, props.film?.frames ?? 1) })} fps={60} width={1920} height={1080} durationInFrames={1} defaultProps={{}} />
))
