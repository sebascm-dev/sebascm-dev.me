/**
 * Fondo compartido entre el Hero del portfolio y la pantalla de acceso (/login):
 * cuadrícula sutil con pulso lento de opacidad y fundidos superior/inferior en #0a0a0a.
 *
 * `grid={false}` quita la cuadrícula y deja solo los fundidos. Lo usa la portada:
 * sus líneas rectas y planas pelean con la perspectiva cenital de la escena y se
 * transparentan a través del nombre. También acorta el fundido inferior (`fadeHeight`):
 * con el alto completo oscurece los tablones del río hasta no leerse.
 */
export default function HeroBackground({ grid = true, fadeHeight = '40%', fadeClassName = '' }: {
  grid?: boolean
  fadeHeight?: string
  fadeClassName?: string
}) {
  return (
    <>
      {grid && <div aria-hidden="true" className="hero-grid-bg absolute inset-0 pointer-events-none" />}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-24 pointer-events-none z-10"
        style={{ background: 'linear-gradient(to bottom, #0a0a0a, rgba(10,10,10,0))' }}
      />
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 pointer-events-none z-10 ${fadeClassName}`}
        style={{ height: fadeHeight, background: 'linear-gradient(to top, #0a0a0a, rgba(10,10,10,0))' }}
      />
    </>
  )
}
