import Link from 'next/link'
import { IconChevronRight, IconCircleCheck, IconCircleDashed, IconListCheck } from '@tabler/icons-react'
import { Card, CardTitle, Pill } from '@/components/admin/ui'
import type { PendingTask } from '@/lib/admin-checklist'

const listing = new Intl.ListFormat('es', { type: 'conjunction' })

/** Lo que le falta a cada ficha y al perfil: cada fila lleva justo al sitio donde se arregla. */
export function PendingCard({ tasks }: { tasks: PendingTask[] }) {
  return (
    <Card aria-labelledby="pending-title">
      <CardTitle id="pending-title" icon={IconListCheck} aside={tasks.length > 0 && <Pill>{tasks.length}</Pill>}>
        Por completar
      </CardTitle>
      {tasks.length ? (
        <ul className="scrollbar-thin max-h-96 divide-y divide-line-soft overflow-y-auto">
          {tasks.map(({ key, title, missing, href, ready }) => (
            <li key={key}>
              <Link href={href} prefetch={false} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover sm:px-5">
                {ready ? (
                  <IconCircleCheck size={18} className="shrink-0 text-ok" aria-hidden="true" />
                ) : (
                  <IconCircleDashed size={18} className="shrink-0 text-warn" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{title}</span>
                  <span className="block text-[13px] text-muted">{ready ? 'Lista para publicar' : `Falta: ${listing.format(missing)}`}</span>
                </span>
                <IconChevronRight size={16} className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2.5 p-5 text-muted">
          <IconCircleCheck size={18} className="shrink-0 text-ok" aria-hidden="true" />
          Las fichas y tu perfil están completos.
        </p>
      )}
    </Card>
  )
}
