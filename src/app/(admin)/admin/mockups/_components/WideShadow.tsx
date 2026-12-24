import { clipAround, type ShadowLayer } from '@/lib/mockup'

type Props = {
  layers: ShadowLayer[]
  /** Box that casts it, in on-screen px. It fills the closest positioned one. */
  width: number
  height: number
  radius: number
  /** Pixels of the screen or of the file per on-screen px. */
  density: number
}

/** The layers of a shadow that a box-shadow would cut short, drawn as blurred boxes. */
export function WideShadow({ layers, width, height, radius, density }: Props) {
  return (
    // Like a box-shadow, it leaves out what is behind the box: it may be glass.
    // The hole is a pixel smaller, or the seam would show.
    <div className="absolute inset-0 pointer-events-none" style={{ clipPath: clipAround({ width, height, radius, inset: 1 / density }) }}>
      {layers.map(({ x, y, blur, spread, color }, i) => (
        <div
          key={i}
          className="absolute"
          style={{ inset: -spread, borderRadius: Math.max(0, radius + spread), background: color, transform: `translate(${x}px, ${y}px)`, filter: `blur(${blur / 2}px)` }}
        />
      ))}
    </div>
  )
}
