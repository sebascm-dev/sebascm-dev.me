import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CommandMenuProvider, findCommands } from '../CommandMenu'

vi.mock('@/app/actions/auth', () => ({ logout: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/admin' }))

const commands = [
  { group: 'Páginas', label: 'GitHub · Análisis', words: 'racha lenguajes' },
  { group: 'Acciones', label: 'Cerrar sesión', words: 'salir' },
  { group: 'Fichas', label: 'Tienda de Cerámica', words: 'borrador' },
]
const labels = (query: string) => findCommands(commands, query).map(({ label }) => label)

describe('findCommands', () => {
  it('no mira tildes ni mayúsculas', () => {
    expect(labels('CERAMICA')).toEqual(['Tienda de Cerámica'])
    expect(labels('análisis')).toEqual(labels('analisis'))
  })
  it('pide todas las palabras, en cualquier orden, también las del grupo', () => {
    expect(labels('ceramica ficha')).toEqual(['Tienda de Cerámica'])
    expect(labels('cerámica github')).toEqual([])
  })
  it('encuentra por sinónimos y lo enseña todo sin escribir nada', () => {
    expect(labels('salir')).toEqual(['Cerrar sesión'])
    expect(labels('  ')).toHaveLength(3)
  })
})

describe('CommandMenuProvider', () => {
  beforeEach(() => {
    // jsdom no trae los diálogos modales ni el desplazamiento.
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
    Element.prototype.scrollIntoView = vi.fn()
    Element.prototype.scrollTo = vi.fn() as typeof Element.prototype.scrollTo
  })
  const show = () => {
    render(<CommandMenuProvider projects={[{ id: 4, title: 'Reservas', published: true }]}>Panel</CommandMenuProvider>)
    act(() => void fireEvent.keyDown(window, { key: 'k', ctrlKey: true }))
    return screen.getByRole('combobox', { name: 'Buscar en el panel' })
  }
  const selected = () => screen.getByRole('option', { selected: true }).textContent

  it('se abre con Ctrl K, se recorre con las flechas y vuelve al principio al escribir', () => {
    const search = show()
    const first = selected()
    fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(selected()).not.toBe(first)
    fireEvent.keyDown(search, { key: 'ArrowUp' })
    expect(selected()).toBe(first)
    fireEvent.change(search, { target: { value: 'reservas' } })
    expect(screen.getByRole('option', { selected: true })).toHaveAttribute('href', '/admin/projects/4')
  })

  it('dice que no hay nada cuando nada coincide', () => {
    fireEvent.change(show(), { target: { value: 'zzz' } })
    expect(screen.getByRole('status')).toHaveTextContent('Nada coincide con «zzz».')
  })
})
