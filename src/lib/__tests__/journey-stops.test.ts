import { describe, expect, it } from 'vitest'
import type { HeroPoint } from '@/lib/github/hero'
import { journeyStops } from '../journey-stops'

const OWN = 'https://portfolio.example'
const point = (sites: Record<string, string>) =>
  ({ newRepos: Object.keys(sites), repoSites: sites }) as unknown as HeroPoint

describe('journeyStops', () => {
  it('pone primero los proyectos publicados y luego las webs, de la más nueva a la más antigua', () => {
    const stops = journeyStops(
      [{ slug: 'uno', title: 'Uno', coverUrl: null }],
      [point({ vieja: 'https://vieja.example' }), point({ nueva: 'https://nueva.example' })],
      OWN
    )
    expect(stops.map(({ key }) => key)).toEqual(['uno', 'nueva', 'vieja'])
    expect(stops[0]).toMatchObject({ href: '/proyectos/uno', external: false })
    expect(stops[1]).toMatchObject({ href: 'https://nueva.example', external: true })
  })

  it('no repite un proyecto que ya tiene ficha ni enseña el propio portfolio', () => {
    const stops = journeyStops(
      [{ slug: 'mi-web', title: 'Mi web', coverUrl: null }],
      [point({ 'miweb.com': 'https://miweb.example', portfolio: `${OWN}/` })],
      OWN
    )
    expect(stops.map(({ key }) => key)).toEqual(['mi-web'])
  })

  it('deja sin enlace lo que no está en línea y se salta los repositorios sin web', () => {
    const sinWeb = { newRepos: ['suelto'], repoSites: {} } as unknown as HeroPoint
    const stops = journeyStops([], [sinWeb, point({ electricsound: 'https://caida.example' })], OWN)
    expect(stops).toHaveLength(1)
    expect(stops[0].href).toBeUndefined()
  })

  it('no pasa de cinco paradas', () => {
    const sites = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`web${i}`, `https://w${i}.example`]))
    expect(journeyStops([], [point(sites)], OWN)).toHaveLength(5)
  })
})
