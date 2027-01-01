import type { ProjectStory, Shot } from '../project-story'

export const shot = (caption: string, extra: Partial<Shot> = {}): Shot => ({
  caption, device: 'ordenador', screen: 'Reservar', prepare: 'una cita el martes', avoid: 'el nombre', ...extra,
})

export const story = (extra: Partial<ProjectStory> = {}): ProjectStory => ({
  challenge: 'Todo iba por teléfono.',
  solution: 'Construí una agenda.',
  result: 'La agenda ya funciona.',
  shots: [shot('las horas libres'), shot('la confirmación', { device: 'móvil' })],
  videoBeats: ['Elige hora con la cuenta de prueba.', 'Muestra la confirmación.'],
  ...extra,
})
