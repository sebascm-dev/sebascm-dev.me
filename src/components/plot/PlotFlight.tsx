// El tramo de la ficha que se recorre volando: las capturas repartidas por el valle y el texto de cada una. Lo mueve
// FlightCamera con el scroll. Con los movimientos reducidos no hay vuelo: se ve en dos columnas, texto y capturas.

import type { ReactNode } from 'react'
import type { GroveTheme } from '@/lib/project-plot'
import type { Scene, StopShape } from '@/lib/project-stops'
import FlightCamera from './FlightCamera'
import { planFlight } from './flight-path'
import { CANOPIES, CLOUDS, SPARKS } from './flight-woods'
import PlotStop from './PlotStop'
import styles from './flight.module.css'

/** Copias del bosque alrededor de la cámara: las que caben a la vista */
const COPIES = [-1, 0, 1]
const SWALLOWS = [{ x: 0, y: 0 }, { x: -46, y: 26 }, { x: 40, y: 38 }]

/** Un punto de luz y su halo */
const spark = ([x, y]: readonly [number, number]) =>
  [`0 calc(0.5 * var(--px)) #f4ffc4`, `calc(7 * var(--px)) calc(2.5 * var(--px)) rgb(204 255 96 / 0.55)`].map((light) => `calc(${x} * var(--px)) calc(${y} * var(--px)) ${light}`).join(',')

interface Props {
  scenes: Scene[]
  theme: GroveTheme
  shapes: Record<string, StopShape>
  /** Número de su primera captura en la ficha */
  first: number
  /** Los textos, uno por escena */
  children: ReactNode
}

export default function PlotFlight({ scenes, theme, shapes, first, children }: Props) {
  const plan = scenes.map(({ pictures, hasWords }) => ({ shapes: pictures.map(({ url }) => shapes[url] ?? 'wide'), hasWords }))
  const { shots, end } = planFlight(plan)
  const pictures = scenes.flatMap((scene) => scene.pictures)
  return (
    <section data-plot-flight="" className={styles.flight} style={{ ['--length' as string]: (end + 1).toFixed(3) }}>
      <div data-flight-stage="" className={styles.stage}>
        <div data-flight-world="" className={styles.world}>
          <div aria-hidden="true" data-flight-land="" className={styles.land}>
            <canvas className={styles.earth} />
            {COPIES.flatMap((copy) => [
              ...CANOPIES.map(({ src, x, y, z, width, height }, i) => (
                <span
                  key={`tree-${copy}-${i}`}
                  data-flight-high={z}
                  data-x={x}
                  data-y={y + copy * 640}
                  data-plot-art=""
                  className={styles.canopy}
                  style={{ ['--w' as string]: width, ['--h' as string]: height, backgroundImage: `url(${src})` }}
                />
              )),
              ...CLOUDS.map(({ x, y, z, size, cell }, i) => (
                <span
                  key={`cloud-${copy}-${i}`}
                  data-flight-high={z}
                  data-x={x}
                  data-y={y + copy * 640}
                  className={styles.cloud}
                  style={{ ['--w' as string]: size, ['--h' as string]: size * 0.625, backgroundPosition: `${cell * 50}% 0` }}
                />
              )),
              ...SPARKS.map(({ z, dots }, i) => (
                <span
                  key={`sparks-${copy}-${i}`}
                  className={styles.sparks}
                  style={{ transform: `translate3d(0, calc(${copy * 640} * var(--px)), calc(${z} * var(--px)))`, ['--dots' as string]: dots.map(spark).join(',') }}
                />
              )),
            ])}
          </div>
          {pictures.map((picture, i) => (
            <div
              key={`${picture.url}-${i}`}
              data-flight-shot=""
              className={`${styles.shot} ${i % 2 ? styles.mirrored : ''}`}
              style={{ ['--at-x' as string]: shots[i].x - shots[i].width / 2, ['--at-y' as string]: shots[i].y - shots[i].height / 2, ['--row' as string]: i + 1 }}
            >
              <PlotStop picture={picture} theme={theme} shape={plan.flatMap((scene) => scene.shapes)[i]} index={first + i} />
            </div>
          ))}
          <div aria-hidden="true" data-flight-guide="" className={styles.guide} />
          <div aria-hidden="true" data-flight-flock="" className={styles.flock}>
            {SWALLOWS.map(({ x, y }, i) => (
              <span key={i} data-plot-art="" className={styles.swallow} style={{ ['--at-x' as string]: x, ['--at-y' as string]: y, animationDelay: `${i * -0.13}s` }} />
            ))}
          </div>
        </div>
        <div aria-hidden="true" className={styles.dusk} />
        <div aria-hidden="true" data-flight-fog="" className={styles.fog} />
        <div aria-hidden="true" data-flight-bars="" className={styles.bars} />
        {children}
      </div>
      <FlightCamera plan={plan} theme={theme} />
    </section>
  )
}
