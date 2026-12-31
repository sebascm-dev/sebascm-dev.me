import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PageHeader } from '../ui/Page'

describe('PageHeader', () => {
  it('says where one is and how it is going', () => {
    render(<PageHeader title="Mockups" status={<span role="status">Guardando…</span>} actions={<button>Exportar</button>} />)

    expect(screen.getByRole('heading', { name: 'Mockups' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'sebascm.dev' })).toHaveAttribute('href', '/admin')
    expect(screen.getByRole('status')).toHaveTextContent('Guardando…')
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeInTheDocument()
  })

  it('has a way back only when it hangs from another page or is asked for one', () => {
    const { rerender } = render(<PageHeader title="Proyectos" />)
    expect(screen.queryByRole('link', { name: /Volver/ })).not.toBeInTheDocument()

    rerender(<PageHeader title="Mockups" back />)
    expect(screen.getByRole('link', { name: 'Volver a Inicio' })).toHaveAttribute('href', '/admin')

    rerender(<PageHeader title="Ficha" parent={{ href: '/admin/projects', label: 'Proyectos' }} back />)
    expect(screen.getByRole('link', { name: 'Volver a Proyectos' })).toHaveAttribute('href', '/admin/projects')
  })
})
