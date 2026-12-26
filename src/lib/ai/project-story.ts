// El guion de una ficha: lo que devuelve la IA, por piezas, y cómo se convierte en el markdown que se guarda. Al montarlo
// aquí, cada parte lleva su captura en su sitio y las tablas y los apartados salen siempre bien. Módulo puro.

export interface Shot {
  /** Lo que se ve; es público, sale como texto alternativo */
  caption: string
  device: 'ordenador' | 'móvil'
  /** Las notas para sacarla solo se leen en el panel */
  screen: string
  prepare: string
  avoid: string
}

export interface ProjectStory {
  client: string
  quote: { text: string; role: string | null } | null
  challenge: string
  beforeAfter: { before: string; now: string }[]
  solution: string
  scenes: { title: string; text: string; shots: Shot[] }[]
  journey: { steps: string[]; shots: Shot[] } | null
  process: string[]
  results: string[]
  status: string
  technical: { layers: { layer: string; tools: string }[]; decisions: string[] }
}

const text = (description: string) => ({ type: 'string', description })
const list = (items: object, description: string, minItems: number, maxItems: number) => ({ type: 'array', items, description, minItems, maxItems })
const object = (properties: Record<string, object>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })

const SHOT = object({
  caption: text('Qué se ve en la captura, en menos de 12 palabras. Es público'),
  device: { type: 'string', enum: ['ordenador', 'móvil'], description: 'El que use de verdad quien la ve' },
  screen: text('A qué pantalla hay que ir y cómo se llega, con las palabras que se leen en la aplicación'),
  prepare: text('Qué datos de ejemplo inventados y qué estado dejar en pantalla para que se entienda sola'),
  avoid: text('Qué hay que quitar, cambiar o recortar para que no salga nada privado'),
})

export const STORY_SCHEMA = object({
  client: text('Qué tipo de negocio es y a quién atiende, en 2-3 frases y sin nombres'),
  quote: { anyOf: [object({ text: text('Opinión literal del cliente'), role: { type: ['string', 'null'], description: 'Su cargo, nunca su nombre' } }), { type: 'null' }] },
  challenge: text('El problema del día a día, en 3-5 frases'),
  beforeAfter: list(object({ before: text('Cómo se hacía'), now: text('Cómo se hace') }), 'Tareas concretas comparadas', 3, 6),
  solution: text('La solución en conjunto, en primera persona, 3-4 frases'),
  scenes: list(
    object({
      title: text('El beneficio en menos de 7 palabras'),
      text: text('3-5 frases: qué se puede hacer, cómo se usa paso a paso y qué se gana'),
      shots: list(SHOT, 'Las capturas que enseñan justo lo que cuenta el texto, en orden', 1, 3),
    }),
    'El recorrido por lo que hace la aplicación, de lo más a lo menos importante', 5, 9,
  ),
  journey: { anyOf: [object({ steps: list(text('Un paso, en una frase'), 'De principio a fin', 4, 7), shots: list(SHOT, 'Momentos del recorrido que no salgan ya en las escenas', 0, 2) }), { type: 'null' }] },
  process: list(text('Un paso del trabajo con el cliente'), 'Solo si lo cuentan las notas; si no, vacío', 0, 5),
  results: list(text('Un resultado real'), 'Solo si lo cuentan las notas; si no, vacío', 0, 5),
  status: text('Qué funciona ya y qué falta, en 2-3 frases'),
  technical: object({
    layers: list(object({ layer: text('Capa'), tools: text('Tecnologías, separadas por comas') }), 'Stack agrupado', 2, 7),
    decisions: list(text('Una decisión interesante, en una frase'), 'Nada de seguridad ni de detalles internos', 3, 5),
  }),
})

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()
const cell = (value: string) => oneLine(value).replaceAll('|', '/')
const inComment = (value: string) => oneLine(value).replaceAll('||', '|').replace(/--+/g, '–').replaceAll('>', '')

/** El hueco de una captura: lo público y, tras `||`, las notas para sacarla (ver capture-markers) */
export function shotMarker({ caption, device, screen, prepare, avoid }: Shot): string {
  const notes = [device === 'móvil' ? 'En móvil' : 'En ordenador', `Pantalla: ${screen}`, `Prepara: ${prepare}`, `Que no se vea: ${avoid}`]
  return `<!-- CAPTURA: ${inComment(caption)} || ${notes.map(inComment).join(' · ')} -->`
}

const table = (head: [string, string], rows: [string, string][]) =>
  [head, ['---', '---'], ...rows].map(([a, b]) => `| ${cell(a)} | ${cell(b)} |`).join('\n')
const bullets = (items: string[]) => items.map((item) => `- ${oneLine(item)}`).join('\n')
const steps = (items: string[]) => items.map((item, i) => `${i + 1}. ${oneLine(item)}`).join('\n')

export function composeContent(story: ProjectStory): string {
  const { client, quote, challenge, beforeAfter, solution, scenes, journey, process, results, status, technical } = story
  return [
    '## El cliente', client,
    quote && `> ${oneLine(quote.text)}${quote.role ? `\n>\n> — ${oneLine(quote.role)}` : ''}`,
    '## El reto', challenge,
    beforeAfter.length > 0 && '## Antes y después',
    beforeAfter.length > 0 && table(['Antes', 'Ahora'], beforeAfter.map(({ before, now }) => [before, now])),
    '## Lo que construí', solution,
    ...scenes.flatMap(({ title, text: body, shots }) => [`### ${oneLine(title)}`, body.trim(), ...shots.map(shotMarker)]),
    ...(journey ? ['## Así lo vive su cliente', steps(journey.steps), ...journey.shots.map(shotMarker)] : []),
    process.length > 0 && '## Cómo trabajamos', process.length > 0 && steps(process),
    results.length > 0 && '## Resultados', results.length > 0 && bullets(results),
    '## Estado del proyecto', status,
    '## Para perfiles técnicos',
    '<details>\n<summary><strong>Ver detalles técnicos</strong></summary>',
    table(['Capa', 'Tecnologías'], technical.layers.map(({ layer, tools }) => [layer, tools])),
    bullets(technical.decisions),
    '</details>',
  ].filter(Boolean).join('\n\n')
}
