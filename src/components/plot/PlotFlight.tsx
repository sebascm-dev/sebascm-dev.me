// La ficha entera es un solo plano: sale de la portada, donde la deja la bajada desde el Hero, y sigue la senda valle
// abajo, con las capturas repartidas por él y el texto de cada una. Lo mueve FlightCamera con el scroll. Con los
// movimientos reducidos no hay vuelo: se ve en dos columnas, capturas y texto.

import type { ReactNode } from 'react'
import { AROUND, COVER, isTree, type GroveTheme } from '@/lib/project-plot'
import type { Scene, StopShape } from '@/lib/project-stops'
import FlightCamera from './FlightCamera'
import { HOME_Y, PERIOD, planFlight, type ScenePlan } from './flight-path'
import { CANOPIES, CLOUDS, HOME_TREES, SPARKS, type Canopy } from './flight-woods'
import PlotStop from './PlotStop'
import plot from './plot.module.css'
import styles from './flight.module.css'

/** Copias del bosque alrededor de la cámara: las que caben a la vista */
const COPIES = [-1, 0, 1]
// Cada copia se centra en el mismo origen que el lienzo.
const centered = (y: number) => y < -PERIOD / 2 ? y + PERIOD : y
const SWALLOWS = [{ x: 0, y: 0 }, { x: -46, y: 26 }, { x: 40, y: 38 }]

/** Un punto de luz y su halo */
const spark = ([x, y]: readonly [number, number]) =>
  [`0 calc(0.5 * var(--px)) #f4ffc4`, `calc(7 * var(--px)) calc(2.5 * var(--px)) rgb(204 255 96 / 0.55)`].map((light) => `calc(${x} * var(--px)) calc(${y} * var(--px)) ${light}`).join(',')

/** Algo con altura: la cámara lo deshace cuando está a punto de tocar el objetivo */
function high({ x, y, z, width, height }: Pick<Canopy, 'x' | 'y' | 'z' | 'width' | 'height'>) {
  return {
    'data-flight-high': z,
    'data-x': x,
    'data-y': y,
    style: { ['--w' as string]: width, ['--h' as string]: height, ['--at-x' as string]: x - width / 2, ['--at-y' as string]: y - height / 2, ['--z' as string]: z },
  }
}

interface Props {
  scenes: Scene[]
  theme: GroveTheme
  shapes: Record<string, StopShape>
  home: ReactNode
  /** Lo primero que se lee, junto a la portada */
  intro: ReactNode
  /** Los demás textos, uno por escena */
  children: ReactNode
}

export default function PlotFlight({ scenes, theme, shapes, home, intro, children }: Props) {
  const plan: ScenePlan[] = [
    { kind: 'home', shapes: [], hasWords: true, side: 'right' },
    ...scenes.map(({ kind, pictures, hasWords, side }) => ({ kind, shapes: pictures.map(({ url }) => shapes[url] ?? 'wide'), hasWords, side })),
  ]
  const { shots, end } = planFlight(plan)
  const pictures = scenes.flatMap((scene) => scene.pictures)
  const rows = scenes.reduce<number[]>((all, scene) => [...all, all[all.length - 1] + Math.max(1, scene.pictures.length)], [2])
  const shotRows = scenes.flatMap((scene, i) => scene.pictures.map((_, n) => rows[i] + n))
  const shotShapes = plan.flatMap((scene) => scene.shapes)
  const homeRows = plan.filter(({ kind }) => kind === 'home').length
  return (
    <section data-plot-flight="" className={styles.flight} style={{ ['--length' as string]: (end + 1).toFixed(3) }}>
      <div data-flight-stage="" className={styles.stage}>
        {/* Dónde está la portada al llegar: con ella encaja la bajada desde el Hero */}
        <span aria-hidden="true" data-flight-mark="" className={styles.mark} />
        <div aria-hidden="true" data-flight-render="" className={styles.render} />
        <div data-flight-world="" className={styles.world} style={{ ['--home-y' as string]: HOME_Y }}>
          <div aria-hidden="true" data-flight-land="" className={styles.land}>
            <div className={styles.turf} />
            <canvas className={styles.earth} />
            <canvas className={styles.trail} />
            {COPIES.flatMap((copy) => [
              ...CANOPIES.map((tree, i) => {
                const { style, ...rest } = high({ ...tree, y: centered(tree.y) + copy * PERIOD })
                return <span key={`tree-${copy}-${i}`} {...rest} data-plot-art="" className={styles.canopy} style={{ ...style, backgroundImage: `url(${tree.src})` }} />
              }),
              ...CLOUDS.map(({ x, y, z, size, cell }, i) => {
                const { style, ...rest } = high({ x, y: centered(y) + copy * PERIOD, z, width: size, height: size * 0.625 })
                return <span key={`cloud-${copy}-${i}`} {...rest} className={styles.cloud} style={{ ...style, backgroundPosition: `${cell * 50}% 0` }} />
              }),
              ...SPARKS.map(({ z, dots }, i) => (
                <span
                  key={`sparks-${copy}-${i}`}
                  className={styles.sparks}
                  style={{ transform: `translate3d(0, calc(${copy * PERIOD} * var(--px)), calc(${z} * var(--px)))`, ['--dots' as string]: dots.map(spark).join(',') }}
                />
              )),
            ])}
          </div>
          <div data-flight-home="" className={styles.home} style={{ ['--rows' as string]: homeRows }}>{home}</div>
          {pictures.map((picture, i) => (
            <div
              key={`${picture.url}-${i}`}
              data-flight-shot=""
              data-pending-picture=""
              className={`${styles.shot} ${shots[i].x < 0 ? '' : styles.mirrored}`}
              style={{ ['--at-x' as string]: shots[i].x - shots[i].width / 2, ['--at-y' as string]: shots[i].y - shots[i].height / 2, ['--row' as string]: shotRows[i] }}
            >
              <PlotStop picture={picture} theme={theme} shape={shotShapes[i]} index={i} />
            </div>
          ))}
          {/* Los árboles de la portada se levantan del suelo en cuanto la cámara se mueve */}
          {AROUND[theme].filter(isTree).map((tree, i) => {
            const { style, ...rest } = high({ ...tree, x: tree.x - COVER.width / 2, y: tree.y - COVER.height / 2 + HOME_Y, z: HOME_TREES[i % HOME_TREES.length] })
            return <span key={`home-${i}`} aria-hidden="true" {...rest} data-rises="" data-plot-art="" className={`${styles.canopy} ${tree.wideOnly ? plot.wide : ''}`} style={{ ...style, backgroundImage: `url(${tree.src})` }} />
          })}
          <div aria-hidden="true" data-flight-guide="" className={styles.guide} />
          <div aria-hidden="true" data-flight-flock="" className={styles.flock}>
            {SWALLOWS.map(({ x, y }, i) => (
              <span key={i} data-plot-art="" className={styles.swallow} style={{ ['--at-x' as string]: x, ['--at-y' as string]: y, animationDelay: `${i * -0.13}s` }} />
            ))}
          </div>
        </div>
        <div aria-hidden="true" className={styles.vignette} />
        <div aria-hidden="true" data-flight-dusk="" className={styles.dusk} />
        <div aria-hidden="true" data-flight-fog="" className={styles.fog} />
        <div className={`prose-dark ${styles.words}`}>
          <div data-plot-words="intro" data-side="right" style={{ ['--row' as string]: 1, ['--rows' as string]: 1 }}>
            <div data-plot-copy-frame=""><div data-plot-copy="">{intro}</div></div>
          </div>
          {children}
        </div>
      </div>
      <FlightCamera plan={plan} theme={theme} />
    </section>
  )
}
