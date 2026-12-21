import type { CSSProperties } from 'react'
import styles from './login.module.css'

export type Position = { x: number; y: number; angle: number; scale: number; jitter: number }

// Se llama al escribir, nunca durante el render. Los glifos existentes conservan su posición.
// Elige siempre el punto con mayor separación respecto a los ya presentes (y dentro de márgenes
// seguros) para que al escribir rápido ningún carácter quede oculto encima de otro o recortado.
export function scatter(previous: Position[], count: number) {
  const target = Math.min(count, 128)
  const points = previous.slice(0, target)
  while (points.length < target) {
    let bestX = -32
    let bestY = -24
    let bestMinDist = -1

    for (let attempt = 0; attempt < 28; attempt++) {
      const candidateX = Math.random() * 76 - 38
      const candidateY = Math.random() * 68 - 34
      // Dejamos libre la franja central donde convergen las letras y se muestra el Gmail arriba
      if (Math.abs(candidateX) < 28 && candidateY > -22 && candidateY < 14) continue

      const minDist = points.length
        ? Math.min(...points.map((other) => Math.hypot(other.x - candidateX, other.y - candidateY)))
        : 999

      if (minDist > bestMinDist) {
        bestMinDist = minDist
        bestX = candidateX
        bestY = candidateY
      }
      if (minDist > 12) break
    }

    points.push({
      x: bestX,
      y: bestY,
      angle: Math.random() * 120 - 60,
      scale: 0.8 + Math.random() * 0.85,
      jitter: Math.random(),
    })
  }
  return points
}

interface Props {
  positions: Position[]
  text?: string
  mode: 'loose' | 'line' | 'above' | 'ring'
}

export default function Glyphs({ positions, text, mode }: Props) {
  const count = positions.length
  if (!count) return null

  return (
    <div
      aria-hidden="true"
      className={styles.glyphs}
      data-mode={mode}
      data-kind={text === undefined ? 'stars' : 'email'}
      style={{ '--count': count } as CSSProperties}
    >
      {positions.map((point, i) => {
        const theta = (2 * Math.PI * i) / count
        return (
          <span
            key={i}
            style={{
              '--x': point.x + 'cqw',
              '--y': point.y + 'cqh',
              '--angle': point.angle + 'deg',
              '--scale': point.scale,
              '--jitter': point.jitter,
              '--offset': i - (count - 1) / 2,
              '--rx': Math.sin(theta),
              '--ry': -Math.cos(theta),
            } as CSSProperties}
          >
            {text === undefined ? '*' : text[i]}
          </span>
        )
      })}
    </div>
  )
}
