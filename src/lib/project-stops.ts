// El texto de una ficha, por escenas, y sus capturas: cada una se queda junto a lo que explica y se pinta en su
// propia parada de la senda (components/plot/PlotFlight). Módulo puro.

import type { Element, ElementContent, Root, RootContent } from 'hast'
import { captionInComment, imageHref } from './capture-markers'

export type StopShape = 'wide' | 'tall'

export interface Picture {
  url: string
  alt: string
  /** Subida desde el panel: se puede servir optimizada */
  own: boolean
}

interface Row {
  nodes: RootContent[]
  /** Las que enseñan lo que cuenta ese texto, en orden: pasan una tras otra mientras se lee */
  pictures: Picture[]
}

interface Images {
  slug: string
  title: string
  content: string[]
  mockups: string[]
}

const isElement = (node: RootContent, ...names: string[]) => node.type === 'element' && names.includes(node.tagName)
const isBlank = (node: RootContent) => node.type === 'text' && !node.value.trim()

/** Las imágenes de un párrafo que no lleva nada más */
function loneImages(node: RootContent): Element[] {
  if (node.type !== 'element') return []
  if (node.tagName === 'img') return [node]
  if (node.tagName !== 'p') return []
  const content = node.children.filter((child) => !isBlank(child) && !isElement(child, 'br'))
  return content.length > 0 && content.every((child) => isElement(child, 'img')) ? (content as Element[]) : []
}

/** Divide el texto en filas: las capturas van con lo que se cuenta justo antes, o después si abren el apartado */
export function planStops(blocks: RootContent[], { slug, title, content, mockups }: Images): Row[] {
  const used = new Set(blocks.flatMap(loneImages).map((image) => imageHref(String(image.properties.src))))
  const unused = (url: string) => !used.has(imageHref(url))
  const spare = content.filter(unused)
  /** De la dirección del texto a la de la imagen guardada */
  const own = new Map([...content, ...mockups].map((url) => [imageHref(url), url]))
  const rows: Row[] = [{ nodes: [], pictures: [] }]
  const put = (picture: Picture) => rows.at(-1)!.pictures.push(picture)

  for (const node of blocks) {
    if (isBlank(node)) continue
    const images = loneImages(node)
    if (images.length > 0) {
      for (const { properties } of images) {
        const url = String(properties.src)
        // Se borró desde el panel y el texto aún la nombra
        const saved = own.get(imageHref(url))
        if (!saved && url.includes(`/proyectos/${slug}/`)) continue
        put({ url: saved ?? url, alt: String(properties.alt || `Captura de ${title}`), own: Boolean(saved) })
      }
      continue
    }
    if (node.type === 'comment') {
      const marker = captionInComment(node.value)
      const url = marker !== null && spare.shift()
      if (url) put({ url, alt: marker!, own: true })
      continue
    }
    const { pictures, nodes } = rows.at(-1)!
    // Si solo está el título, lo que sigue también es suyo
    const opens = nodes.length > 0 && nodes.every((block) => isElement(block, 'h1', 'h2', 'h3'))
    if (isElement(node, 'h1', 'h2', 'h3') ? nodes.length > 0 && !opens : nodes.length > 0 && pictures.length > 0 && !opens) rows.push({ nodes: [], pictures: [] })
    rows.at(-1)!.nodes.push(node)
  }

  // Los mockups no dicen dónde van: se reparten por los apartados que se han quedado sin captura
  const loose = rows.filter(({ nodes }) => nodes.length === 0).flatMap(({ pictures }) => pictures)
  const left = [...loose, ...[...spare, ...mockups.filter(unused)].map((url): Picture => ({ url, alt: `Captura de ${title}`, own: true }))]
  const free = rows.filter(({ nodes, pictures }) => pictures.length === 0 && nodes.length > 0 && !nodes.some((node) => isElement(node, 'details')))
  // El primero queda junto a la portada
  const places = free.length > left.length ? free.slice(1) : free
  const count = Math.min(left.length, places.length)
  for (let i = 0; i < count; i++) places[Math.floor(((i + 0.5) * places.length) / count)].pictures.push(left.shift()!)
  const written = rows.filter(({ nodes }) => nodes.length > 0)
  if (left.length > 0) written.push({ nodes: [], pictures: left })
  return written
}

/** Junto a la portada, con sus capturas, o con el valle de fondo */
export type SceneKind = 'home' | 'shots' | 'view'
export type Side = 'left' | 'right'

export interface Scene {
  kind: SceneKind
  pictures: Picture[]
  hasWords: boolean
  /** Dónde va el texto */
  side: Side
}

/** Apartados que se leen sin moverse de la portada; los demás ya van de camino */
const HOME_ROWS = 2

/** Complemento de rehype: deja el texto entero en un recorrido (`plot-flight`), con cada apartado en su panel.
 * `collect` recibe las escenas, una por panel */
export function rehypeStops({ images, collect }: { images: Images; collect: (scenes: Scene[]) => void }) {
  return (root: Root) => {
    const rows = planStops(root.children, images)
    const written = rows.filter(({ nodes, pictures }) => nodes.length > 0 || pictures.length > 0)
    const firstShots = written.findIndex(({ pictures }) => pictures.length > 0)
    let away = 0
    // La portada ocupa la primera fila, con la introducción
    let row = 2
    const scenes = written.map(({ nodes, pictures }, i): Scene => {
      const kind = pictures.length > 0 ? 'shots' : i < HOME_ROWS && (firstShots < 0 || i < firstShots) ? 'home' : 'view'
      return { kind, pictures, hasWords: nodes.length > 0, side: kind === 'home' || away++ % 2 ? 'right' : 'left' }
    })
    const panels = written.map(({ nodes, pictures }, i): Element => {
      const rowsTaken = Math.max(1, pictures.length)
      const style = `--row:${row};--rows:${rowsTaken}`
      row += rowsTaken
      const copy: Element = {
        type: 'element', tagName: 'div', properties: { dataPlotCopy: '' }, children: nodes as ElementContent[],
      }
      const viewport: Element = {
        type: 'element', tagName: 'div', properties: { dataPlotCopyFrame: '' }, children: [copy],
      }
      return {
        type: 'element', tagName: 'div', properties: { dataPlotWords: scenes[i].kind, dataSide: scenes[i].side, style },
        children: nodes.length ? [viewport] : [],
      }
    })
    collect(scenes)
    root.children = [{ type: 'element', tagName: 'plot-flight', properties: {}, children: panels }]
  }
}
