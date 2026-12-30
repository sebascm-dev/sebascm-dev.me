// Inicio del panel: cómo está la web, qué le falta y qué ha pasado en GitHub
import { Suspense } from 'react'
import Link from 'next/link'
import { IconPlus } from '@tabler/icons-react'
import { requireAdmin } from '@/lib/auth'
import { getProfile } from '@/app/actions/profile'
import { listProjects } from '@/app/actions/projects'
import { Skeleton, buttonLook } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { about } from '@/data/about'
import { pendingTasks } from '@/lib/admin-checklist'
import { formatRelative, plural } from '@/lib/github/format'
import { TIME_ZONE } from '@/lib/github/range'
import { RecentActivity, Stats, WeekSummary } from './_components/Activity'
import { PendingCard } from './_components/PendingCard'
import { ProjectsCard } from './_components/ProjectsCard'
import { SiteCard } from './_components/SiteCard'
import { Attention } from './github/_components/Attention'

function greeting(now: Date) {
  const hour = Number(new Intl.DateTimeFormat('es', { hour: 'numeric', hourCycle: 'h23', timeZone: TIME_ZONE }).format(now))
  return hour >= 6 && hour < 14 ? 'Buenos días' : hour >= 14 && hour < 21 ? 'Buenas tardes' : 'Buenas noches'
}

/** Al salir de la caché, la fecha ya es un texto. */
const time = (date: Date | string | null | undefined) => (date ? new Date(date).getTime() : 0)

export default async function AdminPage() {
  await requireAdmin()
  const [profile, rows] = await Promise.all([getProfile(), listProjects()])

  const projects = rows.toSorted((a, b) => time(b.updatedAt) - time(a.updatedAt))
  const published = projects.filter((project) => project.published).length
  const updated = Math.max(time(profile?.updatedAt), ...projects.map((project) => time(project.updatedAt)))
  const name = profile?.firstName || about.name.split(' ')[0]

  return (
    <Page
      title="Inicio"
      actions={
        <Link href="/admin/projects/new" {...buttonLook({ variant: 'primary', size: 'sm' })}>
          <IconPlus size={16} aria-hidden="true" />
          Nueva ficha
        </Link>
      }
    >
      <h2 className="text-2xl font-semibold tracking-tight text-balance lg:text-[28px] lg:leading-9">
        {greeting(new Date())}, {name}.
      </h2>
      <p className="mt-1.5 mb-6 text-[15px] text-pretty text-muted lg:mb-8">
        <strong className="font-medium text-ink">{plural(published, 'ficha publicada', 'fichas publicadas')}</strong>.{' '}
        <Suspense fallback="Consultando GitHub…">
          <WeekSummary />
        </Suspense>
      </p>

      <Suspense fallback={<Skeleton className="h-[213px] rounded-xl md:h-[108px]" />}>
        <Stats published={published} total={projects.length} />
      </Suspense>

      {/* En una columna, lo que pide hacer algo va antes que la actividad. */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] xl:items-start">
        <div className="grid gap-6 max-xl:contents">
          <div className="min-w-0">
            <ProjectsCard projects={projects} />
          </div>
          <div className="min-w-0 max-xl:order-3">
            <Suspense fallback={<Skeleton className="h-[640px] rounded-xl" />}>
              <RecentActivity />
            </Suspense>
          </div>
        </div>
        <div className="grid gap-6 max-xl:contents">
          <div className="min-w-0 max-xl:order-1">
            <PendingCard tasks={pendingTasks(projects, profile)} />
          </div>
          <div className="min-w-0 max-xl:order-2">
            <SiteCard
              published={published}
              total={projects.length}
              available={!!profile?.available}
              hasCv={!!profile?.cvUrl}
              updated={updated ? formatRelative(new Date(updated).toISOString()) : null}
            />
          </div>
          <div className="@container min-w-0 max-xl:order-4">
            <Suspense fallback={<Skeleton className="h-60 rounded-xl" />}>
              <Attention />
            </Suspense>
          </div>
        </div>
      </div>
    </Page>
  )
}
