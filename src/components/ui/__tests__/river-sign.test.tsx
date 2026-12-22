import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RiverSign, { SIGN_HEIGHT, signWidth, spreadSigns } from '../RiverSign'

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
