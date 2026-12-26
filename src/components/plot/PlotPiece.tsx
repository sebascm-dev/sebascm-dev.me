import type { CSSProperties } from 'react'
import type { Prop } from '@/lib/project-plot'
import styles from './plot.module.css'

/** Una planta o una piedra pegada al suelo, medida desde la esquina de la captura */
export default function PlotPiece({ prop, index }: { prop: Prop; index: number }) {
  const { src, x, y, width, height, sways, cell, turn, wideOnly } = prop
  return (
    <span
      className={`${styles.prop} ${sways ? styles.sways : ''} ${wideOnly ? styles.wide : ''}`}
      style={{
        ['--at-x' as string]: x - width / 2,
        ['--at-y' as string]: y - height / 2,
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
