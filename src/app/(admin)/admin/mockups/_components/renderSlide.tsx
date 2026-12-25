// Turns a slide into pixels. It mounts its own copy of the canvas, off screen
// and at the size of the file, so the result depends neither on the window nor
// on what is selected or half open in the editor.

import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { resolvePixelRatio, type Pose, type Slide } from '@/lib/mockup'
import { embedFonts } from './embedFonts'
import { readyToFlatten } from './Flat'
import { MockupCanvas } from './MockupCanvas'
import { readyToMove } from './Overlays'
import { ProjectorContext, type Projector } from './projector'

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/** The photo of the backdrop, which comes from another site, has not arrived. */
export class PhotoUnavailable extends Error {}
export const NO_PHOTO = 'No se ha podido traer la foto de fondo. Comprueba la conexión.'

/** Backgrounds and masks are not <img> elements: they have to be fetched by hand. */
export async function waitForImages(node: HTMLElement) {
  const urls = new Set<string>()
  for (const element of node.querySelectorAll<HTMLElement>('*')) {
    for (const css of [element.style.background, element.style.maskImage]) {
      for (const [, url] of css.matchAll(/url\("((?:\/|https:)[^"]+)"\)/g)) urls.add(url)
    }
  }
  await Promise.all([
    ...Array.from(node.querySelectorAll('img'), (img) => img.decode()),
    ...Array.from(urls, (url) => {
      const img = new Image()
      img.src = url
      return img.decode().catch((error) => {
        throw url.startsWith('https:') ? new PhotoUnavailable(url) : error
      })
    }),
  ])
}

/**
 * What the exporter copies of the look of each element. It takes letters down
 * to less than a whole px when it finds their size under its name; for the
 * browser it is the same one in capitals.
 */
const lookNames = () => Array.from(getComputedStyle(document.documentElement), (name) => (name === 'font-size' ? 'FONT-SIZE' : name))

/** More than what is lost when a width is written down, in px. */
const HAIR = 0.02

/**
 * Keeps every text as the browser has laid it out. The exporter gives each box
 * the width it has, rounded: with a hair less than its letters need, a line
 * would break once more and an address would lose its end.
 */
function holdTexts(node: HTMLElement) {
  for (const text of node.querySelectorAll<HTMLElement>('.truncate')) if (text.scrollWidth <= text.clientWidth) text.style.overflow = 'visible'
  const widths = Array.from(node.querySelectorAll<HTMLElement>('[data-text-block], [data-text-line]'), (box) => [box, getComputedStyle(box).width] as const)

  const range = document.createRange()
  for (const block of node.querySelectorAll<HTMLElement>('[data-text-line]')) {
    // A single word wider than the block still needs the browser to split it.
    if (block.scrollWidth > block.clientWidth + 1 || (block.textContent ?? '').split(/\s+/).some((word) => word.length > 24)) continue

    const texts: { node: Text; frozen: string }[] = []
    let lineTop: number | null = null
    /** Called for each thing on the line; breaks where the browser did. */
    const place = ({ top, height }: DOMRect) => {
      const last = texts.findLast((text) => text.frozen)
      if (lineTop !== null && top - lineTop > height / 2 && last && !/\n\s*$/.test(last.frozen)) last.frozen = `${last.frozen.trimEnd()}\n`
      lineTop = top
    }

    // Styled words are elements of their own, so the walk crosses them all.
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
    while (walker.nextNode()) {
      const current = walker.currentNode
      if (current instanceof HTMLElement && current.dataset.icon !== undefined) place(current.getBoundingClientRect())
      if (!(current instanceof Text)) continue
      const text = { node: current, frozen: '' }
      texts.push(text)
      // A line starts at the start of a word or right after a hyphen.
      for (const { 0: chunk, index } of current.data.matchAll(/\s+|[^\s-]*-+|[^\s-]+/g)) {
        if (chunk.trim()) {
          range.setStart(current, index)
          range.setEnd(current, index + 1)
          place(range.getBoundingClientRect())
        }
        text.frozen += chunk
      }
    }
    for (const text of texts) text.node.data = text.frozen
    block.style.whiteSpace = 'pre'
  }
  // With breaks of their own they would shrink to the longest line, and drag along what is next to them.
  for (const [box, width] of widths) box.style.width = `calc(${width} + ${HAIR}px)`
}

/** A moment of an animated slide, in ms since it came, and whoever draws its videos. */
export type Still = { moment: number; pose: Pose; reels: { projector: Projector; show: (slide: Slide, at: number) => Promise<void> } }

/**
 * @param host Element inside the studio, so the copy inherits its fonts.
 * @param width Width of the resulting image, in px.
 * @param still Without it, the slide as it was designed.
 */
export async function renderSlide(slide: Slide, host: HTMLElement, width: number, still?: Still): Promise<HTMLCanvasElement> {
  const { state } = slide
  await Promise.all([readyToFlatten(slide), still && readyToMove(slide)])
  const container = document.createElement('div')
  container.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none'
  container.setAttribute('aria-hidden', 'true')
  container.inert = true
  host.appendChild(container)
  const root = createRoot(container)

  try {
    flushSync(() =>
      root.render(
        <ProjectorContext.Provider value={still?.reels.projector ?? null}>
          <MockupCanvas slide={slide} width={state.width} paintWidth={width} empty="blank" pose={still?.pose} flat="tilted" />
        </ProjectorContext.Provider>,
      ),
    )
    const node = container.firstElementChild as HTMLElement
    await waitForImages(node)
    await still?.reels.show(slide, still.moment)
    const fontEmbedCSS = await embedFonts(node)
    await nextFrame()
    holdTexts(node)

    // Loaded on demand: nobody pays for the exporter until the first export.
    const { toCanvas } = await import('html-to-image')
    return await toCanvas(node, {
      pixelRatio: resolvePixelRatio(state.width, width),
      fontEmbedCSS,
      includeStyleProperties: lookNames(),
    })
  } finally {
    root.unmount()
    container.remove()
  }
}
