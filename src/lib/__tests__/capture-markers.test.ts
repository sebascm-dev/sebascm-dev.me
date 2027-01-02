import { describe, expect, it } from 'vitest'
import { captureMarkers, fillMarkers } from '../capture-markers'

describe('huecos del texto', () => {
  const text = 'Uno\n<!-- CAPTURA: elegir [hora] || En móvil · Pantalla: Reservas -->\nDos\n<!--CAPTURA: la semana-->'

  it('los lista y rellena solo el que toca', () => {
    expect(captureMarkers(text)).toEqual([
      { caption: 'elegir [hora]', notes: ['En móvil', 'Pantalla: Reservas'] },
      { caption: 'la semana', notes: [] },
    ])
    const filled = fillMarkers(text, new Map([[0, 'https://r2/a b.webp']]))
    expect(filled).toContain('![elegir hora](https://r2/a%20b.webp)')
    expect(captureMarkers(filled).map(({ caption }) => caption)).toEqual(['la semana'])
  })
})
