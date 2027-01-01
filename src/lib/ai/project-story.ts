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
  /** Vacío si ni el código ni las notas acreditan nada: entonces no se publica el apartado */
  result: string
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
  challenge: text('El problema: qué le costaba al negocio en su día a día, nunca la dificultad de programarlo. Máximo 45 palabras y 280 caracteres'),
  solution: text('La solución: qué hace ahora cada persona, el negocio y su cliente. Máximo 45 palabras y 280 caracteres'),
  result: text('El resultado: qué ha mejorado según las notas o, si no lo dicen, qué funciona ya. Vacío si no consta nada. Máximo 30 palabras y 190 caracteres'),
  shots: list(SHOT, 'De cinco a ocho pantallas públicas distintas si existen. Si hay menos, no inventes vistas. Deja la lista vacía si no hay vistas seguras.', 0, 8),
  videoBeats: list(text('Una escena en formato «acción concreta sobre el control real | frase exacta de voz en off». Datos ficticios y sin rutas internas.'), 'Guion de 45 segundos con inicio, decisión, acción y resultado, solo para el editor', 4, 6),
})

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()
const inComment = (value: string) => oneLine(value).replaceAll('||', '|').replace(/--+/g, '–').replaceAll('>', '')

export function shotMarker({ caption, device, screen, prepare, avoid }: Shot): string {
  const notes = [device === 'móvil' ? 'En móvil' : 'En ordenador', 'Pantalla: ' + screen, 'Prepara: ' + prepare, 'Que no se vea: ' + avoid]
  return '<!-- CAPTURA: ' + inComment(caption) + ' || ' + notes.map(inComment).join(' · ') + ' -->'
}

export function composeContent({ challenge, solution, result, shots }: ProjectStory): string {
  const sections = [['El problema', challenge], ['La solución', solution], ['El resultado', result]]
    .filter(([, value]) => value.trim())
    .map(([title, value]) => `## ${title}\n\n${oneLine(value)}`)
  return [...sections, ...shots.slice(0, 8).map(shotMarker)].join('\n\n')
}
