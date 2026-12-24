// Turns a slide into pixels. It mounts its own copy of the canvas, off screen
// and at the size of the file, so the result depends neither on the window nor
// on what is selected or half open in the editor.

import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { resolvePixelRatio, type Slide } from '@/lib/mockup'
import { embedFonts } from './embedFonts'
import { MockupCanvas } from './MockupCanvas'

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/** Background images are not <img> elements: they have to be fetched by hand. */
async function waitForImages(node: HTMLElement) {
  const urls = new Set<string>()
  for (const element of node.querySelectorAll<HTMLElement>('*')) {
    for (const [, url] of element.style.background.matchAll(/url\("(\/[^"]+)"\)/g)) urls.add(url)
  }
  await Promise.all([
    ...Array.from(node.querySelectorAll('img'), (img) => img.decode()),
    ...Array.from(urls, (url) => {
      const img = new Image()
      img.src = url
      return img.decode()
    }),
  ])
}

/**
 * Turns the line breaks the browser chose into real ones. The exporter rounds
 * font sizes down, enough to pull a word up a line; this way it cannot.
 */
function freezeLines(node: HTMLElement) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  const texts: Text[] = []
  while (walker.nextNode()) texts.push(walker.currentNode as Text)
  for (const text of texts) {
    const parent = text.parentElement!
    if (getComputedStyle(parent).whiteSpace !== 'pre-wrap') continue
    const range = document.createRange()
    const { data } = text
    let frozen = ''
    let lineTop: number | null = null
    // A line starts at the start of a word or right after a hyphen.
    for (const { 0: chunk, index } of data.matchAll(/\s+|[^\s-]*-+|[^\s-]+/g)) {
      if (chunk.trim()) {
        range.setStart(text, index)
        range.setEnd(text, index + 1)
        const { top, height } = range.getBoundingClientRect()
        if (lineTop !== null && top - lineTop > height / 2 && !/\n\s*$/.test(frozen)) frozen = `${frozen.trimEnd()}\n`
        lineTop = top
      }
      frozen += chunk
    }
    // A single word wider than the block still needs the browser to split it.
    if (parent.scrollWidth > parent.clientWidth + 1 || data.split(/\s+/).some((word) => word.length > 24)) continue
    text.data = frozen
    parent.style.whiteSpace = 'pre'
  }
}

/**
 * @param host Element inside the studio, so the copy inherits its fonts.
 * @param width Width of the resulting image, in px.
 */
export async function renderSlide(slide: Slide, host: HTMLElement, width: number): Promise<HTMLCanvasElement> {
  const { state } = slide
  const container = document.createElement('div')
  container.style.cssText = 'position:fixed;left:-20000px;top:0;pointer-events:none'
  container.setAttribute('aria-hidden', 'true')
  container.inert = true
  host.appendChild(container)
  const root = createRoot(container)

  try {
    flushSync(() => root.render(<MockupCanvas slide={slide} width={state.width} paintWidth={width} empty="blank" />))
    const node = container.firstElementChild as HTMLElement
    await waitForImages(node)
    const hasText = (!state.hideText && state.texts.length > 0) || state.watermarkEnabled
    const fontEmbedCSS = hasText ? await embedFonts(node) : ''
    await nextFrame()
    if (hasText) freezeLines(node)

    // Loaded on demand: nobody pays for the exporter until the first export.
    const { toCanvas } = await import('html-to-image')
    return await toCanvas(node, {
      pixelRatio: resolvePixelRatio(state.width, width),
      fontEmbedCSS,
    })
  } finally {
    root.unmount()
    container.remove()
  }
}
