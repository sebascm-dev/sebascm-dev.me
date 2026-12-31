// El marco de cada página: cabecera pegada arriba, con el nombre y las acciones, y el contenido.

import type { ReactNode } from 'react'
import { Breadcrumb, type Crumb } from '../Breadcrumb'
import { SidebarToggle } from '../Sidebar'
import { cx } from '.'

// En una pantalla 2K el contenido se reparte por el ancho en vez de quedarse en una tira centrada.
const WIDTHS = {
  wide: 'max-w-[1880px]',
  form: 'max-w-[1560px]',
  text: 'max-w-[1160px]',
}

type HeaderProps = {
  title: string
  parent?: Crumb
  /** Donde no se ve la barra de abajo del móvil: allí, una flecha para volver a Inicio. */
  back?: boolean
  /** Junto a la ruta, cómo va lo que se está haciendo. */
  status?: ReactNode
  actions?: ReactNode
}

export function PageHeader({ title, parent, back, status, actions }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6">
      <SidebarToggle />
      <Breadcrumb title={title} parent={parent} back={back} />
      {status}
      {actions && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

type PageProps = {
  title: string
  parent?: Crumb
  actions?: ReactNode
  width?: keyof typeof WIDTHS
  className?: string
  children: ReactNode
}

export function Page({ title, parent, actions, width = 'wide', className, children, ...props }: PageProps) {
  return (
    <div {...props}>
      <PageHeader title={title} parent={parent} actions={actions} />
      <div className={cx('mx-auto w-full px-4 py-6 sm:px-6 lg:py-8 2xl:px-10', WIDTHS[width], className)}>{children}</div>
    </div>
  )
}
