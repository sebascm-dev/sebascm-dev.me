// Tablón de madera clavado en la orilla con el nombre de un proyecto. Se monta con las tres
// piezas de sign.webp (extremo, tramo que se repite y extremo) para cualquier largo de nombre.

const SPRITE = '/images/scene/sign.webp'
export const SIGN_HEIGHT = 24
/** Lado en pantalla de cada pieza (8 px de arte) */
const PIECE = 16
const CHAR_WIDTH = 6.6

const middlePieces = (name: string) => Math.max(1, Math.ceil((name.length * CHAR_WIDTH - 12) / PIECE))

export const signWidth = (name: string) => PIECE * (middlePieces(name) + 2)

/** Hueco (px) entre dos tablones vecinos: a lo ancho y a lo alto */
const GAP_X = 6
const GAP_Y = 2

export interface SignBox {
  /** Centro donde querría estar: en la vertical de su punto */
  x: number
  top: number
  width: number
  height: number
}

/**
 * Aparta los tablones que se taparían. De izquierda a derecha, cada uno deja sitio a los que
 * coinciden en altura; al volver, los que se salen por la derecha empujan a sus vecinos hacia
 * la izquierda. Devuelve el centro de cada uno, en el mismo orden en que llegan.
 */
export function spreadSigns(boxes: SignBox[], maxX: number): number[] {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].x - boxes[b].x)
  const xs = boxes.map((box) => box.x)
  const sameLevel = (a: SignBox, b: SignBox) => a.top < b.top + b.height + GAP_Y && b.top < a.top + a.height + GAP_Y
  const apart = (a: SignBox, b: SignBox) => (a.width + b.width) / 2 + GAP_X

  order.forEach((i, k) => {
    for (const j of order.slice(0, k)) {
      if (sameLevel(boxes[i], boxes[j])) xs[i] = Math.max(xs[i], xs[j] + apart(boxes[i], boxes[j]))
    }
  })
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k]
    xs[i] = Math.min(xs[i], maxX - boxes[i].width / 2)
    for (const j of order.slice(k + 1)) {
      if (sameLevel(boxes[i], boxes[j])) xs[i] = Math.min(xs[i], xs[j] - apart(boxes[i], boxes[j]))
    }
  }
  return xs
}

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
