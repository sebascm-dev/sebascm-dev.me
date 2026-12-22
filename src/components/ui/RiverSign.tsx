// Tablón de madera clavado en la orilla con el nombre de un proyecto. Se monta con las tres
// piezas de sign.webp (extremo, tramo que se repite y extremo) para cualquier largo de nombre.

const SPRITE = '/images/scene/sign.webp'
export const SIGN_HEIGHT = 24
/** Lado en pantalla de cada pieza (8 px de arte) */
const PIECE = 16
const CHAR_WIDTH = 6.6

const middlePieces = (name: string) => Math.max(1, Math.ceil((name.length * CHAR_WIDTH - 12) / PIECE))

export const signWidth = (name: string) => PIECE * (middlePieces(name) + 2)

/** `y` es la línea base del texto */
export default function RiverSign({ x, y, name }: { x: number; y: number; name: string }) {
  const left = Math.round(x - signWidth(name) / 2)
  const top = Math.round(y - 16)
  const pieces = [0, ...Array.from({ length: middlePieces(name) }, () => 1), 2]

  return (
    <g>
      {pieces.map((piece, i) => (
        <svg
          key={i}
          x={left + i * PIECE}
          y={top}
          width={PIECE}
          height={SIGN_HEIGHT}
          viewBox={`${piece * 8} 0 8 12`}
          preserveAspectRatio="none"
        >
          <image href={SPRITE} width={24} height={12} style={{ imageRendering: 'pixelated' }} />
        </svg>
      ))}
      <text x={x} y={y} textAnchor="middle" fontSize="11" fontWeight="bold" fontFamily="monospace" fill="#3b2414">
        {name}
      </text>
    </g>
  )
}
