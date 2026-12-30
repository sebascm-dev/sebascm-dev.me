import Image from 'next/image'
import Link from 'next/link'
import { IconFolderCode, IconPlus } from '@tabler/icons-react'
import { Card, CardTitle, EmptyState, Status, buttonLook } from '@/components/admin/ui'
import { formatRelative } from '@/lib/github/format'
import { VisibleSwitch } from '../projects/_components/VisibleSwitch'

interface ProjectRow {
  id: number
  title: string
  description: string | null
  coverUrl: string | null
  published: boolean | null
  repoId: string | null
  updatedAt: Date | string | null
}

const SHOWN = 5

/** Las últimas fichas tocadas, con su interruptor a mano. */
export function ProjectsCard({ projects }: { projects: ProjectRow[] }) {
  return (
    <Card aria-labelledby="projects-title">
      <CardTitle
        id="projects-title"
        icon={IconFolderCode}
        aside={
          <Link href="/admin/projects" className="rounded text-[13px] text-muted transition-colors hover:text-ink">
            Ver todas ({projects.length})
          </Link>
        }
      >
        Fichas
      </CardTitle>
      {projects.length ? (
        <ul className="divide-y divide-line-soft">
          {projects.slice(0, SHOWN).map(({ id, title, description, coverUrl, published, repoId, updatedAt }) => (
            <li key={id} className="relative flex items-center gap-4 px-4 py-3 transition-colors last:rounded-b-[11px] hover:bg-hover sm:px-5">
              <span className="relative grid aspect-video w-18 shrink-0 place-items-center overflow-hidden rounded-md bg-raised text-faint">
                {coverUrl ? <Image src={coverUrl} alt="" fill sizes="96px" className="object-cover" /> : <IconFolderCode size={18} aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                {/* El enlace cubre toda la fila. */}
                <Link href={`/admin/projects/${id}`} prefetch={false} className="block truncate font-medium after:absolute after:inset-0">
                  {title}
                </Link>
                <span className="block truncate text-[13px] text-muted">{description || 'Sin descripción'}</span>
              </span>
              <span className="w-28 shrink-0 text-right text-[13px] text-faint max-md:hidden" suppressHydrationWarning>
                {updatedAt && formatRelative(new Date(updatedAt).toISOString())}
              </span>
              <Status tone={published ? 'ok' : 'idle'} className="w-24 shrink-0 max-sm:hidden">
                {published ? 'Publicada' : 'Borrador'}
              </Status>
              <span className="relative z-10 flex w-9 shrink-0 justify-end">
                {repoId && <VisibleSwitch repoId={repoId} name={title} visible={!!published} />}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={IconFolderCode}
          title="Todavía no hay fichas"
          action={
            <Link href="/admin/projects/new" {...buttonLook({ variant: 'primary' })}>
              <IconPlus size={16} aria-hidden="true" />
              Crear la primera
            </Link>
          }
        >
          Cada ficha es un proyecto de tu portfolio.
        </EmptyState>
      )}
    </Card>
  )
}
