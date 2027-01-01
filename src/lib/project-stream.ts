import type { Guide } from './project-editor'

export type GenerateFromRepoResult = {
  success: boolean
  title?: string
  description?: string
  features?: string[]
  techStack?: string[]
  status?: string
  liveUrl?: string | null
  periodStart?: string | null
  periodEnd?: string | null
  content?: string
  guide?: Guide
  /** Lo que ha cambiado la revisión de privacidad y lo que conviene mirar antes de publicar */
  notices?: string[]
}

export type LiveCopy = Partial<Record<'title' | 'description' | 'challenge' | 'solution' | 'result', string>>
export type ProjectEvent =
  | { type: 'reading'; files: number }
  | { type: 'writing'; copy: LiveCopy }
  | { type: 'planning' }
  | { type: 'reviewing' }
  | { type: 'done'; result: GenerateFromRepoResult }
  | { type: 'error'; message: string }

export async function readProjectStream(response: Response, notify: (event: ProjectEvent) => void) {
  if (!response.ok || !response.body) throw new Error('No se pudo iniciar la generación.')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) throw new Error('La generación se interrumpió. Vuelve a intentarlo.')
      buffer += value
      const lines = buffer.split('\n')
      buffer = lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line) as ProjectEvent
        if (event.type === 'error') throw new Error(event.message)
        notify(event)
        if (event.type === 'done') return
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
