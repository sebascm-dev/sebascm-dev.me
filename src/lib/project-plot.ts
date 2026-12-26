// El paisaje de la ficha de un proyecto: en qué sitio de la ribera está y qué crece a su alrededor. Todo se mide
// en píxeles de arte desde la esquina de la captura; en pantalla cada uno ocupa `--px`. Módulo puro.

import { groveKinds, type GroveTheme } from '@/components/ui/grove-theme'

export type { GroveTheme }

/** Captura en la ficha, con la misma proporción que en el Hero para que la cámara encaje una en la otra */
export const COVER = { width: 192, height: 120 }
/** Dibujos de cerca (make-plot-closeups): cuánto miden y dónde cae en ellos la captura */
export const PLOT_ART = { width: 368, height: 446, left: 88, top: 88 }
/** Senda que baja junto al texto */
export const PATH_ART = { width: 104, height: 320 }

interface Described {
  slug: string
  title: string
  description: string | null
}

/** El mismo sitio que tiene en el Hero; los que ya no salen allí, el que mejor les va */
export function plotTheme(project: Described, recent: Described[]): GroveTheme {
  const shown = recent.some(({ slug }) => slug === project.slug) ? recent : [project]
  const kinds = groveKinds(shown.map(({ title, description }) => ({ title, summary: description ?? undefined })))
  return kinds[shown.findIndex(({ slug }) => slug === project.slug)].theme
}

export interface Prop {
  src: string
  /** Centro, en píxeles de arte desde la esquina de la captura */
  x: number
  y: number
  width: number
  height: number
  /** Se mece con el aire */
  sways?: boolean
  /** Fotograma, en las hojas con varios dibujos */
  cell?: { index: number; count: number }
  turn?: number
  /** En pantallas estrechas taparía el texto */
  wideOnly?: boolean
}

const tree = (kind: 'pine' | 'olive' | 'orange', x: number, y: number, size = kind === 'orange' ? 128 : 144): Prop => ({
  src: `/images/scene/tree-${kind}-near.webp`, x, y, width: size, height: size, sways: true,
})
const wide = (prop: Prop): Prop => ({ ...prop, wideOnly: true })
const bush = (x: number, y: number, size = 52): Prop => ({ src: '/images/scene/bush.webp', x, y, width: size, height: Math.round(size * 0.9), sways: true })
const rocks = (x: number, y: number, size = 46): Prop => ({ src: '/images/scene/rock-cluster.webp', x, y, width: size, height: Math.round(size * 0.8) })
const flowers = (x: number, y: number, index: number, size = 24): Prop => ({
  src: '/images/scene/flowers-bank.webp', x, y, width: size, height: size, sways: true, cell: { index, count: 4 },
})
const reeds = (x: number, y: number, index: number, size = 38): Prop => ({
  src: '/images/scene/reeds-bank.webp', x, y, width: size, height: size, sways: true, cell: { index, count: 4 },
})
const lilypad = (x: number, y: number, turn: number, size = 40): Prop => ({
  src: '/images/scene/lilypad.webp', x, y, width: size, height: Math.round(size * 0.81), turn,
})

/** Lo que rodea la captura: los mismos vecinos que en el Hero. El texto empieza en x = 240 */
export const AROUND: Record<GroveTheme, Prop[]> = {
  slab: [tree('orange', 118, -78), wide(tree('olive', -52, 190)), wide(tree('pine', 172, 264)), wide(tree('pine', -78, -46)), flowers(-34, 74, 1)],
  blanket: [tree('orange', -70, -40), wide(tree('olive', 186, -92)), flowers(-32, 96, 0), flowers(-24, 128, 2, 20), wide(bush(-46, 172, 48)), wide(flowers(196, 184, 1)), wide(rocks(34, 198, 30))],
  raft: [tree('pine', -78, -52), reeds(-42, 40, 0), reeds(-46, 66, 2, 34), lilypad(-26, 104, -12, 34), lilypad(212, 34, 138, 28), wide(reeds(222, 96, 1)), wide(rocks(222, -22, 36)), wide(bush(-58, 172, 46)), wide(flowers(186, 178, 1))],
}

/** Lo que se va encontrando por la senda; se repite cada `STRETCH` píxeles de arte */
export const STRETCH = 520
export const ALONG: Record<GroveTheme, Prop[]> = {
  slab: [tree('orange', -34, 96), rocks(164, 74), flowers(150, 142, 1), tree('pine', 178, 250), bush(-6, 262), flowers(28, 318, 3), tree('olive', -40, 420), rocks(162, 404, 38), flowers(180, 462, 0)],
  blanket: [flowers(20, 40, 0), tree('olive', 176, 112), bush(-14, 130), flowers(158, 214, 2), flowers(144, 236, 1, 20), tree('orange', -38, 300), rocks(164, 330, 36), flowers(22, 414, 3), tree('pine', 180, 460), bush(-10, 482, 44)],
  raft: [reeds(30, 36, 0), tree('pine', -38, 118), reeds(166, 96, 2), rocks(178, 180), lilypad(78, 214, 40, 30), bush(-8, 262), reeds(164, 300, 1), reeds(32, 340, 3), tree('olive', 184, 410), flowers(0, 452, 2), lilypad(112, 470, 190, 26)],
}

/** Captura de cada parada de la senda, y lo que su dibujo sobresale por cada lado */
export const STOP_SIZE = { wide: { width: 144, height: 90 }, tall: { width: 74, height: 128 } }
export const STOP_ART = 48

/** Se cuenta desde la esquina de arriba a la izquierda, salvo que diga lo contrario */
type Neighbour = Prop & { right?: boolean; below?: boolean }
const right = (prop: Prop): Neighbour => ({ ...prop, right: true })
const below = (prop: Neighbour): Neighbour => ({ ...prop, below: true })

/** Lo que acompaña a cada parada: van rotando para que no haya dos iguales seguidas. A la derecha, nada alto: por ahí
 * pasa el guía (components/plot/PlotGuide) */
export const BESIDE: Record<GroveTheme, Neighbour[][]> = {
  slab: [
    [wide(tree('olive', -46, -30, 104)), right(flowers(26, 20, 1)), below(right(rocks(30, 22, 38)))],
    [wide(tree('orange', -44, -22, 92)), right(flowers(26, 22, 3)), below(bush(-26, 14, 44))],
    [below(wide(tree('pine', -50, 20, 104))), right(flowers(24, 52, 0, 20)), bush(24, -22, 40)],
  ],
  blanket: [
    [wide(tree('orange', -46, -26, 92)), below(flowers(-20, 6, 2)), right(flowers(24, 18, 0, 20))],
    [below(wide(tree('olive', -48, 24, 104))), right(flowers(22, 26, 1)), right(below(flowers(18, 14, 3, 20)))],
    [bush(-26, -14, 46), right(below(rocks(30, 20, 36))), below(flowers(20, 26, 0))],
  ],
  raft: [
    [reeds(-30, 14, 0), right(lilypad(34, 26, 30, 28)), below(right(reeds(30, 10, 2)))],
    [right(reeds(32, 8, 1)), below(lilypad(-24, 10, 150, 32)), below(reeds(-38, 30, 3))],
    [below(rocks(-36, 26, 36)), right(below(lilypad(24, 22, 80, 30))), right(reeds(34, -6, 0))],
  ],
}

/** Copas que asoman por el borde derecho de la pantalla. Aquí `x` se cuenta desde ese borde */
export const EDGE: Record<GroveTheme, Prop[]> = {
  slab: [tree('olive', 38, 6), bush(4, 178, 46), tree('orange', 34, 330)],
  blanket: [bush(2, 22, 50), tree('pine', 34, 214), tree('orange', 36, 418)],
  raft: [tree('orange', 36, 10), bush(4, 190, 46), tree('pine', 34, 340)],
}
