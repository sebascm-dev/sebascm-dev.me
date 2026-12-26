import type { Element, RootContent } from 'hast'
import { describe, expect, it } from 'vitest'
import { captureMarkers, fillMarkers, imageHref } from '../capture-markers'
import { planStops, rehypeStops, type Scene } from '../project-stops'

const node = (tagName: string, children: Element['children'] = [], properties = {}): Element => ({ type: 'element', tagName, properties, children })
const words = (value: string) => node('p', [{ type: 'text', value }])
const title = (value: string) => node('h3', [{ type: 'text', value }])
const image = (src: string, alt = '') => node('p', [node('img', [], { src, alt })])
const gap = (value: string): RootContent => ({ type: 'comment', value: ` CAPTURA: ${value} ` })

const plan = (blocks: RootContent[], content: string[] = [], mockups: string[] = []) =>
  planStops(blocks, { slug: 'fisio', title: 'App Fisio', content, mockups }).map(({ nodes, pictures }) => ({
    text: nodes.map((block) => (block as Element).tagName).join(' '),
    pictures: pictures.map(({ url }) => url).join(' '),
  }))

describe('capturas junto al texto', () => {
  it('cada imagen se queda con el apartado que la precede', () => {
    expect(plan([title('Reservas'), words('…'), image('a.webp'), title('Agenda'), words('…'), image('b.webp')], ['a.webp', 'b.webp'])).toEqual([
      { text: 'h3 p', pictures: 'a.webp' },
      { text: 'h3 p', pictures: 'b.webp' },
    ])
  })

  it('las que van seguidas acompañan juntas al mismo texto', () => {
    expect(plan([title('Reservas'), words('…'), image('a.webp'), gap('la confirmación'), words('Después'), image('c.webp')], ['a.webp', 'b.webp', 'c.webp'])).toEqual([
      { text: 'h3 p', pictures: 'a.webp b.webp' },
      { text: 'p', pictures: 'c.webp' },
    ])
  })

  it('las subidas sueltas ocupan los huecos, en orden, con su descripción', () => {
    const rows = planStops([title('Reservas'), words('…'), gap('elegir hora || En móvil'), title('Agenda'), words('…'), gap('la semana')], { slug: 'fisio', title: 'App', content: ['a.webp'], mockups: [] })
    expect(rows.map(({ pictures }) => pictures)).toEqual([[{ url: 'a.webp', alt: 'elegir hora', own: true }], []])
  })

  it('los mockups van a los apartados sin captura, y el primero se deja junto a la portada', () => {
    const text = [title('Cliente'), words('…'), title('Reto'), words('…'), title('Solución'), words('…'), image('a.webp')]
    expect(plan(text, ['a.webp'], ['m.webp'])).toEqual([
      { text: 'h3 p', pictures: '' },
      { text: 'h3 p', pictures: 'm.webp' },
      { text: 'h3 p', pictures: 'a.webp' },
    ])
  })

  it('sin texto, forman una última escena', () => {
    expect(plan([], [], ['1', '2', '3'])).toEqual([{ text: '', pictures: '1 2 3' }])
  })

  it('no enseña una captura borrada que el texto aún nombra, pero sí una de fuera', () => {
    expect(plan([words('…'), image('https://r2/proyectos/fisio/vieja.webp'), image('https://otra.com/x.png')])).toEqual([{ text: 'p', pictures: 'https://otra.com/x.png' }])
  })

  it('encuentra la suya aunque el nombre lleve espacios o paréntesis', () => {
    const url = 'https://r2/proyectos/fisio/captura (1) año.webp'
    expect(plan([words('…'), image(imageHref(url))], [url])).toEqual([{ text: 'p', pictures: url }])
  })
})

describe('recorridos', () => {
  it('las escenas seguidas van en un solo vuelo, y lo que no lleva capturas se queda en la página', () => {
    const flights: Scene[][] = []
    const root = { type: 'root' as const, children: [title('Cliente'), words('…'), title('Reservas'), words('…'), image('a.webp'), image('b.webp'), title('Agenda'), words('…'), image('c.webp'), title('Estado'), words('…')] }
    rehypeStops({ images: { slug: 'x', title: 'X', content: ['a.webp', 'b.webp', 'c.webp'], mockups: [] }, collect: (scenes) => flights.push(scenes) - 1 })(root)
    expect(root.children.map((child) => (child as Element).tagName)).toEqual(['h3', 'p', 'plot-flight', 'h3', 'p'])
    expect(flights[0].map(({ pictures }) => pictures.length)).toEqual([2, 1])
    const panels = (root.children[2] as Element).children as Element[]
    expect(panels.map(({ properties }) => [properties.dataSide, properties.style])).toEqual([['right', '--row:1;--rows:2'], ['left', '--row:3;--rows:1']])
  })
})

describe('huecos del texto', () => {
  const text = 'Uno\n<!-- CAPTURA: elegir [hora] || En móvil · Pantalla: Reservas -->\nDos\n<!--CAPTURA: la semana-->'

  it('los lista y rellena solo el que toca', () => {
    expect(captureMarkers(text)).toEqual([{ caption: 'elegir [hora]', notes: ['En móvil', 'Pantalla: Reservas'] }, { caption: 'la semana', notes: [] }])
    const filled = fillMarkers(text, new Map([[0, 'https://r2/a b.webp']]))
    expect(filled).toContain('![elegir hora](https://r2/a%20b.webp)')
    expect(captureMarkers(filled).map(({ caption }) => caption)).toEqual(['la semana'])
  })
})
