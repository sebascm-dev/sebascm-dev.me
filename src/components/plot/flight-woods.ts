// Lo que hay en el valle que sobrevuela la cámara. Se repite cada PERIOD, igual que la senda. Módulo puro.

import type { Prop } from '@/lib/project-plot'

/** Con altura: al pasar la cámara, lo alto se mueve más que el suelo */
export interface Canopy extends Prop {
  z: number
}

const near = (kind: 'pine' | 'olive' | 'orange', x: number, y: number, z: number, size: number): Canopy => ({
  src: `/images/scene/tree-${kind}-near.webp`, x, y, z, width: size, height: size,
})

/** Altura de los árboles de la portada, por orden */
export const HOME_TREES = [34, 56, 70, 44]

/** `y` va de 0 a -640. Las capturas están en (-92, 0) y (92, -320) */
export const CANOPIES: Canopy[] = [
  near('olive', 206, -30, 46, 150),
  near('pine', -236, -88, 84, 158),
  near('orange', 158, -150, 34, 122),
  near('pine', -142, -176, 118, 150),
  near('olive', 262, -238, 130, 160),
  near('orange', -196, -296, 50, 124),
  near('pine', 252, -396, 92, 156),
  near('olive', 150, -476, 58, 144),
  near('olive', -206, -452, 104, 158),
  near('orange', -222, -536, 38, 116),
  near('pine', 240, -590, 140, 164),
]

/** El resto del bosque, a los lados: se pinta plano en el suelo */
export const FOREST: Prop[] = Array.from({ length: 34 }, (_, i) => {
  const roll = (n: number) => Math.abs(Math.sin((i + 1) * 91.7 + n * 47.3) * 9973) % 1
  const kind = ['pine', 'olive', 'olive', 'orange', 'pine'][i % 5]
  const size = Math.round((kind === 'orange' ? 104 : 124) + roll(3) * 44)
  return { src: `/images/scene/tree-${kind}-near.webp`, x: (i % 2 ? 1 : -1) * (330 + roll(1) * 700), y: -Math.round((i + roll(2)) * (640 / 34)), width: size, height: size }
})

const flora = (file: string, x: number, y: number, size: number, index?: number): Prop => ({
  src: `/images/scene/${file}.webp`, x, y, width: size, height: Math.round(size * (file === 'rock-cluster' ? 0.8 : file === 'bush' ? 0.9 : 1)), cell: index === undefined ? undefined : { index, count: 4 },
})

/** Lo pequeño, pegado al suelo */
export const FLORA: Prop[] = [
  flora('flowers-bank', 104, -8, 24, 1), flora('rock-cluster', 128, 52, 40), flora('bush', 118, -84, 46), flora('flowers-bank', -44, -112, 22, 3),
  flora('flowers-bank', -28, -204, 26, 0), flora('rock-cluster', 62, -214, 34), flora('bush', -96, -250, 48), flora('flowers-bank', -118, -338, 24, 2),
  flora('rock-cluster', -132, -392, 42), flora('flowers-bank', 34, -440, 24, 1), flora('bush', 60, -520, 46), flora('flowers-bank', -62, -508, 24, 3), flora('flowers-bank', 92, -584, 26, 0),
]

export interface Cloud {
  x: number
  y: number
  z: number
  size: number
  cell: number
}
export const CLOUDS: Cloud[] = [
  { x: -250, y: -60, z: 330, size: 330, cell: 0 },
  { x: 230, y: -210, z: 420, size: 380, cell: 1 },
  { x: -120, y: -390, z: 500, size: 300, cell: 2 },
  { x: 330, y: -520, z: 370, size: 340, cell: 0 },
]

/** Luciérnagas de cada capa, repartidas por el tramo que se repite */
export const SPARKS = [22, 58].map((z, layer) => ({
  z,
  dots: Array.from({ length: 11 }, (_, i) => {
    const roll = (n: number) => Math.abs(Math.sin((i + 1 + layer * 20) * 53.1 + n * 31.7) * 7919) % 1
    return [Math.round((roll(1) - 0.5) * 460), -Math.round((i + roll(2)) * (640 / 11))] as const
  }),
}))
