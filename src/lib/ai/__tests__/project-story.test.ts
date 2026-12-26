import { describe, expect, it } from 'vitest'
import { captureMarkers } from '@/lib/capture-markers'
import { composeContent, shotMarker } from '../project-story'
import { shot, story } from './story-fixture'

describe('del guion al texto de la ficha', () => {
  const content = composeContent(story())

  it('cada escena lleva sus capturas justo detrás, en orden', () => {
    expect(content).toMatch(/### Reservar sin llamar\n\nEliges hora\.\n\n<!-- CAPTURA: las horas libres .*-->\n\n<!-- CAPTURA: la confirmación .*-->\n\n## Así lo vive su cliente/)
    expect(captureMarkers(content)[1]).toEqual({ caption: 'la confirmación', notes: ['En móvil', 'Pantalla: Reservar', 'Prepara: una cita el martes', 'Que no se vea: el nombre'] })
  })
  it('se salta los apartados sin nada que contar', () => {
    expect(content).not.toMatch(/Cómo trabajamos|Resultados/)
    const bare = composeContent(story({ quote: null, journey: null }))
    expect(bare).not.toMatch(/Así lo vive|\n>/)
  })
  it('una barra o un salto de línea no rompen la tabla ni la cita', () => {
    expect(content).toContain('| Papel / boli | Un clic |')
    expect(content).toContain('> Me ha cambiado el día\n>\n> — Fisioterapeuta')
  })
  it('nada de lo que escriba la IA cierra el comentario antes de tiempo', () => {
    const marker = shotMarker(shot('la --> agenda || semanal', { avoid: 'a --> b' }))
    expect(marker.match(/-->/g)).toHaveLength(1)
    expect(captureMarkers(marker)[0].caption).toBe('la – agenda | semanal')
  })
})
