import { describe, expect, it } from 'vitest'
import { journeyStops, MAX_STOPS, type StopProject } from '../journey-stops'

const project = (slug: string, extra: Partial<StopProject> = {}): StopProject => ({
  slug, title: slug, description: null, coverUrl: null, status: null, ...extra,
})

describe('journeyStops', () => {
  it('enseña lo que dice la ficha del panel, en el orden recibido', () => {
    const stops = journeyStops([
      project('uno', { title: 'Uno', description: 'Qué es', coverUrl: '/uno.webp' }),
      project('dos'),
    ])
    expect(stops).toEqual([
      { key: 'uno', title: 'Uno', summary: 'Qué es', image: '/uno.webp', href: '/proyectos/uno', building: false },
      { key: 'dos', title: 'dos', summary: undefined, image: undefined, href: '/proyectos/dos', building: false },
    ])
  })

  it('marca los que siguen en desarrollo', () => {
    expect(journeyStops([project('obra', { status: 'En desarrollo' })])[0].building).toBe(true)
  })

  it('no pasa del máximo de paradas', () => {
    expect(journeyStops(Array.from({ length: 9 }, (_, i) => project(`p${i}`)))).toHaveLength(MAX_STOPS)
  })
})
