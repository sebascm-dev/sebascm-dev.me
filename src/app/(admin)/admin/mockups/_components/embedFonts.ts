// Fonts for the export. The image is drawn from an SVG that cannot see the
// page's fonts, so they travel inside it as data URLs. Two things would go
// wrong with the exporter's own embedding: it drops the metric-adjusted
// fallback faces next/font measures with, and it draws without waiting for the
// embedded files, so the first export of every font came out in the system one.

type Used = { family: string; weight: string; style: string; stack: string[] }

const unquote = (family: string) => family.trim().replace(/^["']|["']$/g, '')

function collect(node: HTMLElement) {
  const fonts = new Map<string, Used>()
  const characters = new Set<number>()
  for (const element of node.querySelectorAll<HTMLElement>('*')) {
    const text = Array.from(element.childNodes, (child) => (child.nodeType === Node.TEXT_NODE ? child.textContent : '')).join('')
    if (!text.trim()) continue
    const { fontFamily, fontWeight: weight, fontStyle: style, textTransform } = getComputedStyle(element)
    const stack = fontFamily.split(',').map(unquote)
    fonts.set(`${style} ${weight} ${stack[0]}`, { family: stack[0], weight, style, stack })
    for (const char of textTransform === 'uppercase' ? text + text.toUpperCase() : text) characters.add(char.codePointAt(0)!)
  }
  return { fonts: [...fonts.values()], characters }
}

/** Whether a face covers any of the characters; one without a range covers all. */
function covers(range: string, characters: Set<number>): boolean {
  if (!range) return true
  return range.split(',').some((part) => {
    const [, from, to] = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part.trim()) ?? []
    if (!from) return true
    const low = parseInt(from.replace(/\?/g, '0'), 16)
    const high = parseInt(to ?? from.replace(/\?/g, 'F'), 16)
    for (const code of characters) if (code >= low && code <= high) return true
    return false
  })
}

const files = new Map<string, Promise<string>>()

function dataUrl(url: string): Promise<string> {
  let file = files.get(url)
  if (!file) {
    file = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`font ${response.status}`)
        return response.blob()
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(blob)
          })
      )
    // A failed download must be retried by the next export.
    file.catch(() => files.delete(url))
    files.set(url, file)
  }
  return file
}

async function buildCss(fonts: Used[], characters: Set<number>): Promise<string> {
  const families = new Set(fonts.flatMap((font) => font.stack))
  const faces: Promise<string>[] = []
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue // Stylesheets injected by browser extensions cannot be read.
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule) || !families.has(unquote(rule.style.getPropertyValue('font-family')))) continue
      if (!covers(rule.style.getPropertyValue('unicode-range'), characters)) continue
      const url = /url\(["']?([^"')]+)["']?\)/.exec(rule.cssText)
      faces.push(
        url
          ? dataUrl(new URL(url[1], sheet.href ?? document.baseURI).href).then((data) => rule.cssText.replace(url[0], `url("${data}")`), () => '')
          : Promise.resolve(rule.cssText)
      )
    }
  }
  return (await Promise.all(faces)).join('\n')
}

const PROBE = { width: 480, row: 40 }

/** Draws one line per font and returns the pixels of each line. */
async function probe(fonts: Used[], css: string): Promise<string[]> {
  const ns = 'http://www.w3.org/2000/svg'
  const height = PROBE.row * fonts.length
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('width', String(PROBE.width))
  svg.setAttribute('height', String(height))
  const style = document.createElementNS(ns, 'style')
  style.textContent = css
  svg.append(style)
  fonts.forEach((font, i) => {
    const line = document.createElementNS(ns, 'text')
    line.textContent = 'Hamburgefonstiv 0123'
    line.setAttribute('y', String(PROBE.row * i + 28))
    line.setAttribute('style', `font: ${font.style} ${font.weight} 24px "${font.family}", monospace`)
    svg.append(line)
  })
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = PROBE.width
  canvas.height = PROBE.row
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  return fonts.map((_, i) => {
    context.clearRect(0, 0, PROBE.width, PROBE.row)
    context.drawImage(image, 0, -PROBE.row * i)
    return canvas.toDataURL()
  })
}

/**
 * Returns the @font-face rules the node needs, with their files inside, once
 * the browser has really decoded them: until then an SVG using them is drawn
 * with the fallback font. Gives up after three seconds rather than never.
 */
export async function embedFonts(node: HTMLElement): Promise<string> {
  const { fonts, characters } = collect(node)
  if (fonts.length === 0) return ''
  const sample = String.fromCodePoint(...characters)
  await Promise.allSettled(fonts.map((font) => document.fonts.load(`${font.style} ${font.weight} 16px "${font.family}"`, sample)))
  await document.fonts.ready

  const css = await buildCss(fonts, characters)
  const missing = await probe(fonts, '')
  const deadline = performance.now() + 3000
  while (performance.now() < deadline) {
    const drawn = await probe(fonts, css)
    if (drawn.every((line, i) => line !== missing[i])) break
    await new Promise((resolve) => setTimeout(resolve, 40))
  }
  return css
}
