import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUnsavedGuard } from '../useUnsavedGuard'

const push = vi.fn()
const router = { push }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

function Page({ dirty }: { dirty: boolean }) {
  useUnsavedGuard(dirty)
  return (
    <>
      <a href="/admin/github?view=repos">Dentro</a>
      <a href="/admin/github" target="_blank" rel="noreferrer">Otra pestaña</a>
      <a href="https://example.com/">Fuera</a>
    </>
  )
}
/** Devuelve si el clic siguió su curso. */
const click = (name: string, init = {}) => fireEvent.click(screen.getByRole('link', { name }), init)
const leaving = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

describe('useUnsavedGuard', () => {
  const confirm = vi.fn()
  // jsdom no sabe navegar: se corta después de que el aviso haya decidido.
  const stop = (event: Event) => event.preventDefault()
  beforeEach(() => {
    push.mockClear()
    confirm.mockReset()
    vi.stubGlobal('confirm', confirm)
  })
  afterEach(() => {
    window.removeEventListener('click', stop)
    vi.unstubAllGlobals()
  })

  it('sin cambios no se mete en nada', () => {
    window.addEventListener('click', stop)
    render(<Page dirty={false} />)
    click('Dentro')
    expect(confirm).not.toHaveBeenCalled()
    expect(leaving()).toBe(false)
  })

  it('con cambios pregunta, y solo sale si se confirma', () => {
    render(<Page dirty />)
    confirm.mockReturnValueOnce(false)
    expect(click('Dentro')).toBe(false)
    expect(push).not.toHaveBeenCalled()
    confirm.mockReturnValueOnce(true)
    click('Dentro')
    expect(push).toHaveBeenCalledWith('/admin/github?view=repos')
  })

  it('no molesta a lo que se abre aparte; de cerrar o salir de la web avisa el navegador', () => {
    window.addEventListener('click', stop)
    render(<Page dirty />)
    click('Otra pestaña')
    click('Dentro', { ctrlKey: true })
    click('Fuera')
    expect(confirm).not.toHaveBeenCalled()
    expect(leaving()).toBe(true)
  })
})
