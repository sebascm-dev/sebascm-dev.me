import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RiverBoats from '../RiverBoats'
import RiverSign, { SIGN_HEIGHT, signWidth, spreadSigns } from '../RiverSign'
import { advanceBoat, boatPose, initialDistances } from '../river-boats'
import { buildRiverPath } from '../river-geometry'

// Un cauce recto de derecha a izquierda, como sale del estanque
const path = buildRiverPath(
  Array.from({ length: 41 }, (_, i) => ({ x: i * 25, y: 500 })),
  20,
  null
)

describe('barquitos', () => {
  it('salen repartidos y al llegar al final vuelven al principio', () => {
    expect(initialDistances(3, 900)).toEqual([105, 405, 705])
    expect(advanceBoat(100, 1, 900)).toBe(116)
    expect(advanceBoat(899, 1, 900)).toBe(0)
  })

  it('van por el cauce mirando hacia donde baja', () => {
    const pose = boatPose(path, 100, 0)!
    expect(pose.y).toBeCloseTo(500, 0)
    expect(Math.abs(pose.angle)).toBeCloseTo(90, 0)
    expect(boatPose(path, path.total + 1, 0)).toBeNull()
  })

  it('son adorno: ni enlazan ni llevan texto', () => {
    const { container } = render(<RiverBoats path={path} />)
    expect(screen.getAllByTestId('river-boat')).toHaveLength(3)
    expect(container.querySelector('a')).toBeNull()
    expect(container).toHaveTextContent('')
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('tablones', () => {
  it('crecen por tramos enteros para que quepa el nombre', () => {
    for (const name of ['a', 'electricsound', 'condadopadelacademy.com']) {
      expect(signWidth(name) % 16).toBe(0)
      expect(signWidth(name)).toBeGreaterThanOrEqual(name.length * 6.6 + 20)
    }
  })

  it('se apartan solo cuando se taparían', () => {
    const box = (x: number, top: number) => ({ x, top, width: 100, height: SIGN_HEIGHT })
    // Lejos a lo ancho o a lo alto: se quedan en la vertical de su punto
    expect(spreadSigns([box(100, 0), box(300, 0)], 1000)).toEqual([100, 300])
    expect(spreadSigns([box(100, 0), box(140, 40)], 1000)).toEqual([100, 140])
    // Montados: el de la derecha se corre, lleguen en el orden que lleguen
    expect(spreadSigns([box(140, 10), box(100, 0)], 1000)).toEqual([206, 100])
    // Contra el borde derecho, es el de la izquierda el que se aparta
    expect(spreadSigns([box(900, 0), box(940, 0)], 1000)).toEqual([844, 950])
  })

  it('monta las piezas seguidas y escribe el nombre encima', () => {
    const { container } = render(
      <svg>
        <RiverSign x={200} y={100} name="electricsound" />
      </svg>
    )
    const pieces = [...container.querySelectorAll('svg svg')]
    expect(pieces).toHaveLength(signWidth('electricsound') / 16)
    expect(pieces[0]).toHaveAttribute('viewBox', '0 0 8 12')
    expect(pieces.at(-1)).toHaveAttribute('viewBox', '16 0 8 12')
    expect(pieces[0]).toHaveAttribute('height', String(SIGN_HEIGHT))
    expect(screen.getByText('electricsound')).toBeInTheDocument()
  })
})
