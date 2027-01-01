import { expect, it } from 'vitest'
import { captureMarkers } from '@/lib/capture-markers'
import { projectGallery, projectSummary } from '@/lib/public-project'
import { composeContent, shotMarker } from '../project-story'
import { shot, story } from './story-fixture'

it('compone una ficha breve y prepara las capturas en el orden de la galería', () => {
  const content = composeContent(story())
  expect(projectSummary(content)).toEqual({ challenge: 'Todo iba por teléfono.', solution: 'Construí una agenda.', result: 'La agenda ya funciona.' })
  expect(captureMarkers(content).map(({ caption }) => caption)).toEqual(['las horas libres', 'la confirmación'])
  expect(content).not.toContain('cuenta de prueba')
})

it('sin resultado acreditado no deja un apartado vacío', () => {
  const content = composeContent(story({ result: '' }))
  expect(content).not.toContain('El resultado')
  expect(projectSummary(content).result).toBe('')
})

it('mantiene los datos privados y el código HTML fuera del resumen', () => {
  expect(projectSummary('## El reto\nContactar con ana@clinica.es\n## La solución\nUn calendario.\n## Panel interno\nNo público.')).toEqual({ challenge: '', solution: 'Un calendario.', result: '' })
})

it('las notas no cierran el comentario de captura antes de tiempo', () => {
  const marker = shotMarker(shot('la --> agenda || semanal', { avoid: 'a --> b' }))
  expect(marker.match(/-->/g)).toHaveLength(1)
  expect(captureMarkers(marker)[0].caption).toBe('la – agenda | semanal')
})

it('recupera el recorrido de una ficha antigua y solo titula imágenes registradas', () => {
  const content = '## El reto\nReservar. Respetar horarios. Avisar al paciente.\n## Lo que construí\nUna app.\n### Reserva\nElige una hora.\n![Horas libres](/hora.webp)\n![Otra](/otra.webp)\n<!-- ![Notas](/hora.webp) -->'
  expect(projectSummary(content)).toEqual({ challenge: 'Respetar horarios. Avisar al paciente.', solution: 'Elige una hora.', result: '' })
  expect(projectGallery(null, null, ['/hora.webp'], content)).toEqual([{ kind: 'image', src: '/hora.webp', label: 'Horas libres' }])
})
