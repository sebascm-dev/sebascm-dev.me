// Árboles del claro: rodean la losa y salpican el resto del césped, cada uno de una especie. Buscan sitio
// después que los proyectos, sin tapar letras, capturas ni agua. Módulo puro, en coordenadas del Hero.

import type { Box } from './grove'
import { groveBox, type GrovePlacement, type GroveSpace } from './grove-layout'
import { nearestOnRiver } from './river-geometry'

export type TreeKind = 'pine' | 'olive' | 'orange'

export interface Tree {
  kind: TreeKind
  /** Centro de la copa */
  x: number
  y: number
  /** Lado del dibujo */
  size: number
}

/** Lado de cada dibujo a dos píxeles de pantalla por píxel de arte, como el resto de la escena */
export const TREE_SIZES: Record<TreeKind, number> = { pine: 144, olive: 144, orange: 128 }
/** Lo que ocupa la copa dentro de su dibujo */
const CROWN = 0.45
/** En ventanas pequeñas menguan, pero solo hasta aquí: más chicos parecerían matas */
const SCALES = [1, 0.86, 0.74, 0.62]
const STEP = 12
const TEXT_AIR = 12
/** Orilla que se respeta, en medias anchuras de agua desde el eje */
const BANK = 1.4
/** Por debajo va la firma del pie */
const FOOT = 64

const gapTo = (box: Box, x: number, y: number) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.left - box.width), Math.max(box.top - y, 0, y - box.top - box.height))

/** ¿Cabe aquí una copa de este radio? */
function fits(x: number, y: number, radius: number, { width, height, texts, pond, path, labels }: GroveSpace, places: GrovePlacement[], trees: Tree[]) {
  if (y < radius * 0.8 || y + radius > height - FOOT || x + radius * 0.45 > width) return false
  if (texts.some((box) => gapTo(box, x, y) < radius + TEXT_AIR)) return false
  if (gapTo(pond, x, y) < radius * 0.55) return false
  if (labels.some((label) => Math.hypot(x - label.x, y - label.y) < radius + label.radius * 0.5)) return false
  // Puede asomarse a la hierba de un sitio, pero no a lo que hay que ver
  if (places.some(({ pool, text }) => gapTo(pool, x, y) < radius + 16 || gapTo(text, x, y) < radius + 6)) return false
  if (trees.some((tree) => Math.hypot(x - tree.x, y - tree.y) < (radius + tree.size * CROWN) * 0.94)) return false
  const hit = path && nearestOnRiver(path, x, y)
  return !hit || hit.distance > hit.half * BANK + radius * 0.8
}

/** El mejor sitio para un árbol según `rate`, con el dibujo tan grande como quepa; null si no hay */
function plant(kind: TreeKind, area: Box, space: GroveSpace, places: GrovePlacement[], trees: Tree[], rate: (x: number, y: number, radius: number) => number): Tree | null {
  for (const scale of SCALES) {
    const size = Math.round((TREE_SIZES[kind] * scale) / 2) * 2
    let best: Tree | null = null
    let top = -Infinity
    for (let y = area.top; y <= area.top + area.height; y += STEP) {
      for (let x = area.left; x <= area.left + area.width; x += STEP) {
        const score = rate(x, y, size * CROWN)
        if (score > top && fits(x, y, size * CROWN, space, places, trees)) {
          top = score
          best = { kind, x: Math.round(x), y: Math.round(y), size }
        }
      }
    }
    if (best) return best
  }
  return null
}

export function plantTrees(space: GroveSpace, places: GrovePlacement[]): Tree[] {
  const trees: Tree[] = []
  const add = (tree: Tree | null) => tree && trees.push(tree)
  const slab = places.find(({ kind }) => kind.theme === 'slab')
  if (slab) {
    const box = groveBox(slab)
    const center = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    const area = { left: box.left - 170, top: box.top - 170, width: box.width + 340, height: box.height + 340 }
    const angles: number[] = []
    for (const kind of ['olive', 'pine', 'orange'] as const) {
      const tree = plant(kind, area, space, places, trees, (x, y, radius) => {
        const angle = Math.atan2(y - center.y, x - center.x)
        const turn = Math.min(Math.PI * 0.62, ...angles.map((other) => Math.abs(Math.atan2(Math.sin(angle - other), Math.cos(angle - other)))))
        // Arrimado a la losa y cada uno por su lado: la rodean, no hacen fila
        return turn * 3 - Math.max(0, gapTo(box, x, y) - radius * 0.7) / 14
      })
      if (!tree) continue
      add(tree)
      angles.push(Math.atan2(tree.y - center.y, tree.x - center.x))
    }
  }
  // Y dos sueltos por la escena: en el claro entre el nombre y el estanque, y al otro lado del río
  const { width, height, path, pond } = space
  const meadow = { left: width * 0.5, top: 0, width: Math.max(0, pond.left - width * 0.5), height: height * 0.4 }
  add(plant('pine', meadow, space, places, trees, (x, y, radius) => Math.min(gapTo(pond, x, y), 90 + radius) / 30 - y / height))
  if (path) {
    const bank = { left: width * 0.55, top: height * 0.35, width: width * 0.45, height: height * 0.65 }
    add(plant('orange', bank, space, places, trees, (x, y, radius) => {
      const hit = nearestOnRiver(path, x, y)
      const isAcross = hit && hit.flowX * (y - hit.y) - hit.flowY * (x - hit.x) < 0
      // Con la copa entera en tierra: si solo cabe encima del agua, no se planta
      if (!hit || !isAcross || hit.distance < hit.half * BANK + radius * 1.1) return -Infinity
      return Math.min(hit.distance, 170) / 40 + x / width
    }))
  }
  return trees
}
