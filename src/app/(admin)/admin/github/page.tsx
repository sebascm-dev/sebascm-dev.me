import { dashboardHref, type DashboardView } from './_components/navigation'
import { IconBrandGithub, IconAdjustmentsHorizontal } from '@tabler/icons-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { requireAdmin } from '@/lib/auth'
import { parseRange } from '@/lib/github/range'
import { ActivitySection } from './_components/ActivitySection'
import { AnalyticsSection } from './_components/AnalyticsSection'
import { RangeFilter } from './_components/RangeFilter'
import { PendingContent, RangeTransitionProvider } from './_components/RangeTransition'
import { ReposSection } from './_components/ReposSection'
import { ActivitySkeleton, AnalyticsSkeleton, ReposSkeleton, SyncStatusSkeleton } from './_components/Skeletons'
import { SyncStatus } from './_components/SyncStatus'

interface GithubPageProps {
  searchParams: Promise<{ range?: string | string[]; view?: string; repo?: string }>
}

export default async function GithubPage({ searchParams }: GithubPageProps) {
  await requireAdmin()
  const params = await searchParams
  const range = parseRange(params.range)
  const view: DashboardView =
    params.view === 'repos' ? 'repos' : params.view === 'analytics' ? 'analytics' : 'overview'
  const repo = view === 'repos' && typeof params.repo === 'string' ? params.repo : undefined

  return (
    <div data-github-dashboard className="@container">
      <RangeTransitionProvider view={view} repo={repo}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <IconBrandGithub size={23} aria-hidden="true" />
            GitHub
          </h1>
          <div className="order-last w-full @[52rem]:order-none @[52rem]:mr-auto @[52rem]:ml-3 @[52rem]:w-auto">
            <RangeFilter value={range} />
          </div>
          <div className="flex items-center gap-2">
            <Suspense fallback={<SyncStatusSkeleton />}>
              <SyncStatus range={range} />
            </Suspense>
            <Link
              href="/admin/settings#actividad"
              prefetch
              title="Elegir proyectos de la gráfica pública"
              className="flex h-8 items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs text-gray-300 transition hover:bg-white/5 hover:text-white"
            >
              <IconAdjustmentsHorizontal size={15} aria-hidden="true" />
              <span className="sr-only @[38rem]:not-sr-only">Gráfica pública</span>
            </Link>
          </div>
        </header>

        <nav className="mt-4 flex gap-4 border-b border-white/10 text-xs @[38rem]:gap-6 @[38rem]:text-sm" aria-label="Secciones de GitHub">
          {([
            ['overview', 'Resumen'],
            ['repos', 'Repositorios'],
            ['analytics', 'Análisis'],
          ] as const).map(([key, label]) => (
            <Link key={key} href={dashboardHref(range, key)} prefetch={false}
              aria-current={key === view ? 'page' : undefined}
              className="border-b-2 border-transparent py-2.5 text-gray-400 transition hover:text-white aria-[current=page]:border-cyan-400 aria-[current=page]:text-cyan-300">
              {label}
            </Link>
          ))}
        </nav>
        <PendingContent>
          <div className="pt-4">
            <Suspense
              key={view + (repo ?? '')}
              fallback={
                view === 'repos' ? <ReposSkeleton /> : view === 'analytics' ? <AnalyticsSkeleton /> : <ActivitySkeleton />
              }
            >
              {view === 'repos' ? (
                <ReposSection range={range} repo={repo} />
              ) : view === 'analytics' ? (
                <AnalyticsSection range={range} />
              ) : (
                <ActivitySection range={range} />
              )}
            </Suspense>
          </div>
        </PendingContent>
      </RangeTransitionProvider>
    </div>
  )
}
