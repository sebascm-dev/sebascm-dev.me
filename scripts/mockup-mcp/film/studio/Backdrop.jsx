import { AbsoluteFill, random, staticFile } from 'remotion'

const wave = (t, speed, phase) => Math.sin(t * speed + phase)

/** Fondo vivo con los colores del proyecto. El grano evita las bandas al comprimir. */
export function Backdrop({ theme, t }) {
  const blobs = [
    [theme.deep, 30 + wave(t, 0.21, 0) * 14, 24 + wave(t, 0.17, 1) * 12, 78],
    [theme.accent + '58', 82 + wave(t, 0.19, 2) * 10, 72 + wave(t, 0.23, 4) * 14, 52],
    [theme.soft + '3c', 12 + wave(t, 0.16, 5) * 10, 88 + wave(t, 0.2, 3) * 8, 44],
  ]
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: blobs.map(([c, x, y, s]) => `radial-gradient(circle at ${x}% ${y}%, ${c} 0%, transparent ${s}%)`).join(',') }} />
      {Array.from({ length: 26 }, (_, i) => {
        const depth = 0.4 + random('d' + i) * 1.4, size = 3 + depth * 5
        const x = (random('x' + i) * 2100 + t * 9 * depth) % 2100 - 90
        const y = 1160 - ((random('y' + i) * 1240 + t * 16 * depth) % 1240)
        return <div key={i} style={{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: '50%', background: i % 4 ? theme.accent : theme.soft, opacity: 0.1 + 0.16 * (0.5 + 0.5 * wave(t, 0.9, i)), filter: `blur(${Math.max(0, depth - 0.9) * 3}px)` }} />
      })}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 45%, #000000a0 120%)' }} />
      <AbsoluteFill style={{ backgroundImage: `url(${staticFile('grain.png')})`, opacity: 0.07, mixBlendMode: 'overlay' }} />
    </AbsoluteFill>
  )
}
