// Los huecos que deja la IA en el texto de un proyecto: `<!-- CAPTURA: lo que se ve || notas para sacarla -->`. Al
// renderizar no se ven; cada uno se cambia por su imagen al subirla desde el panel. Módulo puro.

const MARKER = /<!--\s*CAPTURA:\s*(.*?)\s*-->/g

export interface CaptureMarker {
  /** Pasa a ser el texto alternativo de la imagen: es público */
  caption: string
  /** Cómo sacarla: solo se lee en el panel */
  notes: string[]
}

function parseMarker(text: string): CaptureMarker {
  const [caption, notes = ''] = text.split('||')
  return { caption: caption.trim(), notes: notes.split(' · ').map((note) => note.trim()).filter(Boolean) }
}

/** Los huecos que quedan por rellenar, en orden */
export const captureMarkers = (content: string): CaptureMarker[] => [...content.matchAll(MARKER)].map((match) => parseMarker(match[1]))

/** Lo que se ve en el hueco de un comentario ya leído */
export function captionInComment(comment: string): string | null {
  const text = comment.match(/^\s*CAPTURA:\s*(.*?)\s*$/)?.[1]
  return text === undefined ? null : parseMarker(text).caption
}

/** La dirección tal y como puede ir en markdown: el nombre del archivo puede traer espacios o paréntesis */
export function imageHref(url: string): string {
  let plain = url
  try {
    plain = decodeURI(url)
  } catch {
    // Lleva un % suelto: se deja como está
  }
  return encodeURI(plain).replaceAll('(', '%28').replaceAll(')', '%29')
}

/** Pone cada imagen en su hueco; `urls` va por número de hueco */
export function fillMarkers(content: string, urls: Map<number, string>): string {
  let index = -1
  return content.replace(MARKER, (marker, text: string) => {
    const url = urls.get(++index)
    return url ? `![${parseMarker(text).caption.replace(/[[\]]/g, '')}](${imageHref(url)})` : marker
  })
}
