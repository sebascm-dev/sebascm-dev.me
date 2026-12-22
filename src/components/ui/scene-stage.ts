// Dónde va cada pieza fija del escenario (prado, árbol de la cigüeña y charco). Módulo puro.
// El suelo del prado y su bajada al río los pinta terrain.ts.

interface Point {
  x: number
  y: number
}

export interface StageBox extends Point {
  width: number
  height: number
}

/** Centro del nido dentro de `tree-nest.webp`, en fracción del lado */
const NEST_IN_TREE = 0.6
/** El mismo lado que la cigüeña en vuelo, para que el despegue no dé un salto de tamaño */
export const STORK_SIZE = 96

/** La escena de tierra solo existe a partir de este ancho (xl) */
export const SCENE_MIN_WIDTH = 1280

/** Borde izquierdo del texto: mide max-w-5xl (1024 px) con px-6 (24 px) */
export const heroTextLeftFor = (viewportWidth: number) => Math.max(24, (viewportWidth - 1024) / 2 + 24)

/** Fracción del alto del prado que su lado derecho deja libre arriba */
const MEADOW_NOTCH = 0.26

/** Caja del prado en coordenadas del Hero, sin scroll */
export function computeMeadow(input: {
  viewportWidth: number
  viewportHeight: number
  /** Borde inferior de los botones, si se conoce */
  actionsBottom: number | null
}): StageBox {
  const heroTextLeft = heroTextLeftFor(Math.max(SCENE_MIN_WIDTH, input.viewportWidth))
  const viewportHeight = Math.max(700, input.viewportHeight)
  const width = Math.round(Math.max(200, Math.min(440, heroTextLeft - 16)))
  const height = Math.round((width * 170) / 220)
  const x = Math.round(Math.max(width / 2 + 8, heroTextLeft * 0.44))
  // Un prado pequeño se acerca más al río, para que la bajada no se haga larga y estrecha
  let y = Math.round(viewportHeight * (0.49 + 0.06 * Math.max(0, Math.min(1, (440 - width) / 220))))
  // Si no cabe en el margen, baja hasta librar los botones: el texto manda
  if (input.actionsBottom != null && x + width / 2 > heroTextLeft - 8) {
    y = Math.max(y, Math.round(input.actionsBottom + 5 + height * (0.5 - MEADOW_NOTCH)))
  }
  return { x, y, width, height }
}

export function computeStage(input: {
  viewportWidth: number
  heroTextLeft: number
  scroll: number
  meadow: StageBox
}) {
  const { viewportWidth, heroTextLeft, scroll, meadow } = input
  const scale = Math.max(0.68, meadow.width / 440)

  // Esquina superior izquierda, algo cortado por el borde y sin meterse en el título
  const size = Math.round(Math.max(190, Math.min(260, heroTextLeft * 0.9)))
  const left = Math.round(Math.max(-size * 0.25, Math.min(heroTextLeft - size - 8, viewportWidth * 0.03)))
  const top = Math.round(scroll - size * 0.1)

  /** Sitúa una pieza por sus coordenadas dentro del sprite del prado (220×170) */
  const onMeadow = (u: number, v: number) => ({
    x: Math.round(meadow.x + (u / 220 - 0.5) * meadow.width),
    y: Math.round(meadow.y + (v / 170 - 0.5) * meadow.height),
  })

  return {
    tree: { x: left + size / 2, y: top + size / 2, width: size, height: size, radius: Math.round(size * 0.3) },
    stork: { x: Math.round(left + size * NEST_IN_TREE), y: Math.round(top + size * NEST_IN_TREE) },
    puddle: { ...onMeadow(100, 130), width: Math.round(104 * scale), height: Math.round(80 * scale) },
  }
}
