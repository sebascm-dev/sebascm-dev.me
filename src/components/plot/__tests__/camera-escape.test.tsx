import { fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PlotOverlay from '../PlotOverlay'
import { returnToHero } from '../camera'

describe('PlotOverlay Escape y protección contra doble history.back()', () => {
  let backSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.useFakeTimers()
    backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    vi.stubGlobal('matchMedia', () => ({
      matches: true, // reduced motion -> fallback inmediato sin animación
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })

  afterEach(() => {
    vi.runAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete document.documentElement.dataset.dive
  })

  it('no cierra la ficha ni hace history.back() al pulsar Escape con un <dialog open> abierto', () => {
    const { container } = render(
      <PlotOverlay>
        <dialog open>
          <button type="button">Cerrar zoom</button>
        </dialog>
      </PlotOverlay>
    )

    fireEvent.keyDown(container.querySelector('dialog')!, { key: 'Escape' })
    expect(backSpy).not.toHaveBeenCalled()

    container.querySelector('dialog')!.removeAttribute('open')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(backSpy).toHaveBeenCalledOnce()
  })

  it('ignora llamadas repetidas a returnToHero() para no sacar al usuario de la web', () => {
    returnToHero()
    returnToHero()
    returnToHero()
    expect(backSpy).toHaveBeenCalledOnce()

    // Pasado el margen de seguridad se vuelve a permitir una navegación nueva.
    vi.advanceTimersByTime(350)
    returnToHero()
    expect(backSpy).toHaveBeenCalledTimes(2)
  })
})
