import type { CSSProperties } from 'react'
import styles from './login.module.css'

export type Position = { x: number; y: number; angle: number; scale: number; jitter: number }

// Se llama al escribir, nunca durante el render. Los glifos existentes conservan su posición.
export function scatter(previous: Position[], count: number) {
  const points = previous.slice(0, Math.min(count, 128))
  while (points.length < Math.min(count, 128)) {
    let x = 0
    let y = 0
    for (let attempt = 0; attempt < 18; attempt++) {
      const candidateX = Math.random() * 84 - 42
      const candidateY = Math.random() * 78 - 39
      if (Math.abs(candidateX) < 31 && Math.abs(candidateY) < 16) continue
      x = candidateX
      y = candidateY
      if (points.every((other) => Math.hypot(other.x - x, other.y - y) > 9)) break
    }
    points.push({
      x,
      y,
      angle: Math.random() * 140 - 70,
      scale: 0.75 + Math.random() * 1.25,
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
