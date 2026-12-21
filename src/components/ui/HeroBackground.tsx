/**
 * Fondo compartido entre el Hero del portfolio y la pantalla de acceso (/login):
 * cuadrícula sutil con pulso lento de opacidad y fundidos superior/inferior en #0a0a0a.
 */
export default function HeroBackground() {
  return (
    <>
      <div aria-hidden="true" className="hero-grid-bg absolute inset-0 pointer-events-none" />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-24 pointer-events-none z-10"
        style={{ background: 'linear-gradient(to bottom, #0a0a0a, rgba(10,10,10,0))' }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[40%] pointer-events-none z-10"
        style={{ background: 'linear-gradient(to top, #0a0a0a, rgba(10,10,10,0))' }}
      />
    </>
  )
}
