import { Fragment } from 'react'
import Link from 'next/link'
import { IconArrowLeft } from '@tabler/icons-react'

export type Crumb = { href: string; label: string }

const HOME: Crumb = { href: '/admin', label: 'sebascm.dev' }

/** Dónde se está. En el móvil queda el nombre de la página y, si cuelga de otra, una flecha para volver. */
export function Breadcrumb({ title, parent }: { title: string; parent?: Crumb }) {
  return (
    <nav aria-label="Ruta" className="flex min-w-0 items-center gap-2 text-sm">
      {parent && (
        <Link
          href={parent.href}
          aria-label={`Volver a ${parent.label}`}
          className="-ml-2.5 grid size-10 shrink-0 place-items-center rounded-md text-muted sm:hidden"
        >
          <IconArrowLeft size={18} aria-hidden="true" />
        </Link>
      )}
      {[HOME, ...(parent ? [parent] : [])].map(({ href, label }) => (
        <Fragment key={href}>
          <Link href={href} className="shrink-0 rounded text-muted transition-colors hover:text-ink max-sm:hidden">
            {label}
          </Link>
          <span aria-hidden="true" className="text-line-strong max-sm:hidden">
            /
          </span>
        </Fragment>
      ))}
      <h1 className="truncate font-medium text-ink">{title}</h1>
    </nav>
  )
}
