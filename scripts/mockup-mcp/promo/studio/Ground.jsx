import { AbsoluteFill, staticFile } from 'remotion'
import { EASE, mix, smooth } from './space.js'

const wave = (t, speed, phase) => Math.sin(t * speed + phase)
const blend = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('')

/** Los cuatro fondos salen de los colores de la marca. */
export function skin(theme, mode) {
  const { accent, deep, soft, paper } = theme
  return {
    claro: { base: paper, blobs: [[blend(paper, accent, 0.2), 78], [blend(paper, soft, 0.3), 60], ['#ffffff', 62]] },
    suave: { base: blend(paper, accent, 0.24), blobs: [[blend(paper, accent, 0.42), 80], [blend(paper, soft, 0.5), 58], [blend(paper, accent, 0.1), 60]] },
    vivo: { base: accent, blobs: [[blend(accent, deep, 0.85), 82], [blend(accent, '#ffffff', 0.42), 54], [blend(accent, soft, 0.72), 46]] },
    oscuro: { base: blend(deep, '#020408', 0.72), blobs: [[blend(deep, accent, 0.34), 62], [blend(deep, '#020408', 0.5), 70], [blend(deep, soft, 0.2), 40]] },
  }[mode]
}

function Skin({ theme, mode, t }) {
  const { base, blobs } = skin(theme, mode)
  const spots = [
    [20 + wave(t, 0.5, 0) * 16, 14 + wave(t, 0.38, 1) * 14],
    [86 + wave(t, 0.44, 2) * 12, 84 + wave(t, 0.52, 4) * 14],
    [66 + wave(t, 0.36, 5) * 20, 22 + wave(t, 0.46, 3) * 18],
  ]
  return <AbsoluteFill style={{ background: blobs.map(([c, size], i) => `radial-gradient(circle at ${spots[i][0]}% ${spots[i][1]}%, ${c} 0%, ${c}00 ${size}%)`).join(',') + ',' + base }} />
}

/** Cada fondo entra encima del anterior: en círculo desde donde se ha tocado, o barriendo de lado. */
export function Ground({ film, f }) {
  const t = f / 60, live = film.grounds.filter((g) => g.f <= f)
  const shown = live.slice(-2).filter((g, i, all) => i === all.length - 1 || f - all.at(-1).f < 50)
  return (
    <AbsoluteFill>
      {shown.map((g) => {
        const k = g.how === 'corte' ? 1 : EASE.glide((f - g.f) / (g.how === 'iris' ? 40 : 34))
        const clip = k >= 1 ? undefined : g.how === 'iris' ? `circle(${k * 2300}px at ${960 + g.x}px ${540 + g.y}px)` : `inset(0 ${(1 - k) * 100}% 0 0)`
        return <AbsoluteFill key={g.f} style={{ clipPath: clip }}><Skin theme={film.theme} mode={g.mode} t={t + 3} /></AbsoluteFill>
      })}
      <AbsoluteFill style={{ backgroundImage: `url(${staticFile('grano.png')})`, opacity: 0.055, mixBlendMode: 'overlay' }} />
    </AbsoluteFill>
  )
}
export const fade = smooth
