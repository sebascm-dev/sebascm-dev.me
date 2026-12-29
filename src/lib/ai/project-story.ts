export interface Shot {
  caption: string
  device: 'ordenador' | 'móvil'
  screen: string
  prepare: string
  avoid: string
}

export interface ProjectStory {
  challenge: string
  solution: string
  shots: Shot[]
  videoBeats: string[]
}

const text = (description: string) => ({ type: 'string', description })
const list = (items: object, description: string, minItems: number, maxItems: number) => ({ type: 'array', items, description, minItems, maxItems })
const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })

const SHOT = object({
  caption: text('Descripción pública, en menos de 12 palabras'),
  device: { type: 'string', enum: ['ordenador', 'móvil'] },
  screen: text('Cómo abrir la vista pública que se debe mostrar'),
  prepare: text('Qué datos ficticios y estado de ejemplo preparar'),
  avoid: text('Datos privados que se deben ocultar sin recortar el diseño original'),
})

export const STORY_SCHEMA = object({
  challenge: text('Qué complicaba la tarea y qué condición debía respetarse. Aporta información distinta del resumen. Máximo 210 caracteres'),
  solution: text('En primera persona, explica qué decisión tomaste para resolver esa dificultad, cómo funciona y qué cambia para quien lo usa. Máximo 270 caracteres'),
  shots: list(SHOT, 'De cinco a ocho pantallas públicas distintas si existen. Si hay menos, no inventes vistas. Deja la lista vacía si no hay vistas seguras.', 0, 8),
  videoBeats: list(text('Una escena en formato «acción concreta sobre el control real | frase exacta de voz en off». Datos ficticios y sin rutas internas.'), 'Guion de 45 segundos con inicio, decisión, acción y resultado, solo para el editor', 4, 6),
})

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()
const inComment = (value: string) => oneLine(value).replaceAll('||', '|').replace(/--+/g, '–').replaceAll('>', '')

export function shotMarker({ caption, device, screen, prepare, avoid }: Shot): string {
  const notes = [device === 'móvil' ? 'En móvil' : 'En ordenador', 'Pantalla: ' + screen, 'Prepara: ' + prepare, 'Que no se vea: ' + avoid]
  return '<!-- CAPTURA: ' + inComment(caption) + ' || ' + notes.map(inComment).join(' · ') + ' -->'
}

export function composeContent({ challenge, solution, shots }: ProjectStory): string {
  return ['## El reto', oneLine(challenge), '## La solución', oneLine(solution), ...shots.slice(0, 8).map(shotMarker)].filter(Boolean).join('\n\n')
}
