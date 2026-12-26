// El paisaje de la ficha: hierba, senda, claro y lo que crece alrededor. Llega ya pintado en el HTML, sin esperar
// a JavaScript; la luz de la hora y los animales los pone PlotLife.

import type { CSSProperties } from 'react'
import { ALONG, AROUND, EDGE, STRETCH, type GroveTheme, type Prop } from '@/lib/project-plot'
import styles from './plot.module.css'

/** Tramos de senda con cosas; en una ficha más larga, el resto es senda y hierba */
const STRETCHES = 5
/** Dónde empieza el primero, por debajo del claro */
const FIRST = 300

export function Piece({ prop, index, shift = 0, fromRight = false, along }: { prop: Prop; index: number; shift?: number; fromRight?: boolean; along?: 'path' | 'stop' }) {
  const { src, x, y, width, height, sways, cell, turn, wideOnly } = prop
  return (
    <span
      data-plot-along={along}
      className={`${styles.prop} ${sways ? styles.sways : ''} ${wideOnly ? styles.wide : ''} ${fromRight ? styles.edge : ''}`}
      style={{
        ['--at-x' as string]: x - width / 2,
        ['--at-y' as string]: y - height / 2 + shift,
        ['--w' as string]: width,
        ['--h' as string]: height,
        backgroundImage: `url(${src})`,
        backgroundSize: `${(cell?.count ?? 1) * 100}% 100%`,
        backgroundPosition: cell ? `${(cell.index / (cell.count - 1)) * 100}% 0` : undefined,
        rotate: turn ? `${turn}deg` : undefined,
        // Cada uno a su ritmo
        animationDuration: sways ? `${5.4 + (index % 5) * 0.7}s` : undefined,
        animationDelay: sways ? `${(index % 6) * 0.45}s` : undefined,
      } as CSSProperties}
    />
  )
}

export default function PlotScene({ theme }: { theme: GroveTheme }) {
  return (
    <>
      <div aria-hidden="true" className={styles.ground}>
        <div className={styles.path} style={{ backgroundImage: `url(/images/plots/path-${theme}.webp)` }} />
      </div>
      <div aria-hidden="true" className={styles.scenery}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-plot-art="" src={`/images/plots/plot-${theme}.webp`} alt="" width={368} height={446} fetchPriority="high" className={styles.art} />
        {/* La luz de la noche va por tramos: planta a planta serían decenas de filtros a la vez */}
        {Array.from({ length: STRETCHES }, (_, stretch) => (
          <div key={stretch} data-plot-art="" className={styles.stretch}>
            {ALONG[theme].map((prop, i) => (
              <Piece key={i} prop={prop} index={stretch * 3 + i} shift={FIRST + stretch * STRETCH} along="path" />
            ))}
            {EDGE[theme].map((prop, i) => (
              <Piece key={`edge-${i}`} prop={prop} index={stretch + i * 2} shift={stretch * STRETCH} fromRight />
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

/** Lo que va por encima de la captura: el musgo, los pliegues y las copas de los árboles */
export function PlotFront({ theme }: { theme: GroveTheme }) {
  return (
    <div aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img data-plot-art="" src={`/images/plots/plot-${theme}-front.webp`} alt="" width={368} height={446} className={`${styles.art} ${styles.front}`} />
      <div data-plot-art="" className={styles.around}>
        {AROUND[theme].map((prop, i) => (
          <Piece key={i} prop={prop} index={i} />
        ))}
      </div>
    </div>
  )
}
