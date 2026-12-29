// Una parada de la senda: otra captura del proyecto en su propia losa, manta o balsa, junto al texto que la explica.

import Image from 'next/image'
import { BESIDE, STOP_ART, STOP_SIZE, type GroveTheme } from '@/lib/project-plot'
import type { Picture, StopShape } from '@/lib/project-stops'
import PlotPiece from './PlotPiece'
import styles from './plot.module.css'

/** Lo que ocupa con la cámara encima, que es cuando se lee */
const SIZES = { wide: '(min-width: 1024px) 43vw, (min-width: 640px) and (orientation: landscape) 43vw, 86vw', tall: '(min-width: 1024px) 27vw, (min-width: 640px) and (orientation: landscape) 27vw, 55vw' }

export default function PlotStop({ picture, theme, shape, index }: { picture: Picture; theme: GroveTheme; shape: StopShape; index: number }) {
  const { width, height } = STOP_SIZE[shape]
  const look = index % 2 ? 'b' : 'a'
  const art = { className: styles.stopArt, alt: '', width: width + STOP_ART * 2, height: height + STOP_ART * 2, loading: 'lazy' as const }
  const file = `/images/plots/stop-${theme}-${shape}-${look}`
  return (
    <figure
      data-plot-stop=""
      className={styles.stop}
      style={{ ['--w' as string]: width, ['--h' as string]: height }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...art} data-plot-art="" src={`${file}.webp`} alt="" />
      <div data-plot-print="" className={`${styles.print} ${styles[theme] ?? ''}`}>
        <div data-plot-paint="" className={styles.paint}>
        {picture.own ? (
          <Image src={picture.url} alt={picture.alt} fill sizes={SIZES[shape]} quality={90} className="object-cover object-top" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture.url} alt={picture.alt} loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
        )}
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...art} data-plot-art="" src={`${file}-front.webp`} alt="" />
      <div aria-hidden="true" data-plot-art="" className={styles.around}>
        {BESIDE[theme][index % BESIDE[theme].length].map(({ right, below, ...prop }, i) => (
          <PlotPiece key={i} prop={{ ...prop, x: prop.x + (right ? width : 0), y: prop.y + (below ? height : 0) }} index={index + i} />
        ))}
      </div>
    </figure>
  )
}
