import type { ProjectStory, Shot } from '../project-story'

export const shot = (caption: string, extra: Partial<Shot> = {}): Shot => ({
  caption, device: 'ordenador', screen: 'Reservar', prepare: 'una cita el martes', avoid: 'el nombre', ...extra,
})

export const story = (extra: Partial<ProjectStory> = {}): ProjectStory => ({
  client: 'Una clínica.',
  quote: { text: 'Me ha cambiado\nel día', role: 'Fisioterapeuta' },
  challenge: 'Todo iba por teléfono.',
  beforeAfter: [{ before: 'Papel | boli', now: 'Un clic' }],
  solution: 'Construí una agenda.',
  scenes: [{ title: 'Reservar sin llamar', text: 'Eliges hora.', shots: [shot('las horas libres'), shot('la confirmación', { device: 'móvil' })] }],
  journey: { steps: ['Entra', 'Elige'], shots: [shot('el email')] },
  process: [],
  results: [],
  status: 'Funciona.',
  technical: { layers: [{ layer: 'Web', tools: 'Next.js' }], decisions: ['Una sola base de datos.'] },
  ...extra,
})
