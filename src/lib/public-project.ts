import { findLeaks } from './ai/privacy'
import { imageHref } from './capture-markers'

function trimWords(text: string, limit: number) {
  if (text.length <= limit) return text
  const head = text.slice(0, limit + 1)
  const period = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '))
  if (period >= limit * 0.4) return head.slice(0, period + 1)
  const space = head.lastIndexOf(' ')
  return head.slice(0, space > 0 ? space : limit).trimEnd() + '…'
}

/** La ficha pública usa texto plano y se limita a los apartados editoriales. */
export function publicCopy(value: string | null | undefined, limit: number) {
  const clean = (value ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^\n]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^\n)]*\)/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/[^\s]+/gi, '')
    .replace(/[*_]+/g, '')
    .replace(/\s+/g, ' ').trim()
  return findLeaks(clean).length ? '' : trimWords(clean, limit)
}

export function projectSummary(markdown: string | null | undefined) {
  const sections = new Map<string, string>()
  let active: string | undefined
  let walkthrough: string | undefined
  for (const line of (markdown ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const title = line.match(/^#{1,6}\s+(.+?)\s*$/)?.[1]
    if (title) {
      if (active === 'lo que construí' && line.startsWith('### ')) walkthrough = title.toLowerCase()
      active = title.trim().toLowerCase()
      continue
    }
    if (active && line.trim() && !line.trimStart().startsWith('<')) {
      sections.set(active, [sections.get(active), line].filter(Boolean).join(' '))
    }
  }
  const challenge = sections.get('el problema') ?? sections.get('el reto') ?? sections.get('reto')
  // En las fichas antiguas la primera frase suele repetir la presentación.
  const constraints = walkthrough && challenge?.split(/(?<=[.!?])\s+/).slice(1, 3)
  return {
    challenge: publicCopy(constraints && constraints.length === 2 ? constraints.join(' ') : challenge, 285),
    solution: publicCopy(sections.get('la solución') ?? sections.get('solución') ?? (walkthrough && sections.get(walkthrough)) ?? sections.get('lo que construí'), 285),
    result: publicCopy(sections.get('el resultado'), 195),
  }
}

export function publicProjectLink(value: string | null | undefined) {
  if (!value) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password) return undefined
    if (/^(?:localhost|127\.|0\.|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.|\[|admin\.|internal\.)/i.test(url.hostname) || /\.(?:local|internal)$/i.test(url.hostname)) return undefined
    if (/\/(?:admin\w*|dashboard|private|internal|backoffice|auth|api|panel)\b/i.test(decodeURIComponent(url.pathname)) || findLeaks(decodeURIComponent(url.pathname)).length) return undefined
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return undefined
  }
}

export type GalleryItem = { kind: 'image' | 'video'; src: string; label: string }

export function projectGallery(cover: string | null | undefined, video: string | null | undefined, images: string[], content?: string | null) {
  const items: GalleryItem[] = []
  if (cover) items.push({ kind: 'image', src: cover, label: 'Portada' })
  if (video) items.push({ kind: 'video', src: video, label: 'Vídeo de presentación' })
  const captures = [...new Set(images)].filter((url) => url !== cover)
  const captions = new Map<string, string>()
  const markdown = (content ?? '').replace(/<!--[\s\S]*?-->/g, '')
  for (const [, caption, url] of markdown.matchAll(/!\[([^\]\n]+)\]\(([^)\n]+)\)/g)) {
    captions.set(imageHref(url), publicCopy(caption, 72))
  }
  captures.forEach((src, index) => items.push({ kind: 'image', src, label: captions.get(imageHref(src)) || `Captura ${index + 1}` }))
  return items
}
