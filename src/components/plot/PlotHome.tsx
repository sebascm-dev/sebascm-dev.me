// La portada: el sitio que el proyecto tiene en el Hero, visto de cerca, y la primera parada del vuelo. Llega ya
// pintada en el HTML; sus árboles, que tienen altura, los pone PlotFlight.

import Image from 'next/image'
import { AROUND, isTree, PLOT_ART, type GroveTheme } from '@/lib/project-plot'
import { COVER_IMAGE } from './cover-image'
import PlotPiece from './PlotPiece'
import { PlotCritters } from './PlotLife'
import styles from './plot.module.css'

export default function PlotHome({ theme, title, coverUrl }: { theme: GroveTheme; title: string; coverUrl: string | null }) {
  const art = { 'data-plot-art': '', alt: '', width: PLOT_ART.width, height: PLOT_ART.height }
  return (
    <header data-plot-first="" className={styles.home}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img {...art} src={`/images/plots/plot-${theme}.webp`} fetchPriority="high" className={styles.art} />
      <div data-plot-cover="" className={`${styles.cover} ${styles[theme] ?? ''} ${coverUrl ? '' : styles.bare}`}>
        {coverUrl && <Image {...COVER_IMAGE} src={coverUrl} alt={`Portada de ${title}`} fill priority className="object-cover object-top" />}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img {...art} src={`/images/plots/plot-${theme}-front.webp`} className={styles.art} />
      <div aria-hidden="true" data-plot-art="" className={styles.around}>
        {AROUND[theme].map((prop, i) =>
          isTree(prop) ? (
            // Su sombra, en el suelo
            <span key={i} className={`${styles.shade} ${prop.wideOnly ? styles.wide : ''}`} style={{ ['--at-x' as string]: prop.x - prop.width / 2 + 8, ['--at-y' as string]: prop.y - prop.height / 2 + 14, ['--w' as string]: prop.width }} />
          ) : (
            <PlotPiece key={i} prop={prop} index={i} />
          )
        )}
      </div>
      <h1 data-plot-sign="" className={styles.sign} style={{ ['--letters' as string]: Math.max(8, title.length) }}>
        {title}
      </h1>
      <PlotCritters theme={theme} />
    </header>
  )
}
