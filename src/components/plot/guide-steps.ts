// Cómo anda el patito que hace de guía: columnas y filas de duckling-sheet.webp. Módulo puro.

export const DUCK_CELL = 42
export const WALK_FRAMES = 6
export const SITTING = 6
const DIRECTIONS = 16

/** Columna de la hoja: 0 mira hacia abajo, 4 a la derecha, 8 arriba y 12 a la izquierda */
export function heading(dx: number, dy: number): number {
  return (Math.round((Math.atan2(dx, dy) / (Math.PI * 2)) * DIRECTIONS) + DIRECTIONS) % DIRECTIONS
}

/** Se gira poco a poco, por el lado corto */
export function turnTowards(from: number, to: number): number {
  const gap = (to - from + DIRECTIONS) % DIRECTIONS
  if (gap === 0) return from
  return (from + (gap <= DIRECTIONS / 2 ? 1 : -1) + DIRECTIONS) % DIRECTIONS
}
