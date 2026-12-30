import type { ReactNode } from 'react'
import s from './editor.module.css'

/** Un bloque de campos del editor, con su título y lo que vaya a su derecha. */
export function Group({ title, aside, children, ...props }: { title: string; aside?: ReactNode; children: ReactNode; 'aria-label'?: string }) {
  return (
    <section className={s.group} {...props}>
      <div className={s.groupHead}>
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
