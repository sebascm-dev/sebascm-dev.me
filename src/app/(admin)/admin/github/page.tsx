import Link from 'next/link'
import { Suspense } from 'react'
import { requireAdmin } from '@/lib/auth'
import { cx, tabsClass } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { parseRange } from '@/lib/github/range'
import { ActivitySection } from './_components/ActivitySection'
import { AnalyticsSection } from './_components/AnalyticsSection'
import { dashboardHref, type DashboardView } from './_components/navigation'
import { RangeFilter } from './_components/RangeFilter'
import { PendingContent, RangeTransitionProvider } from './_components/RangeTransition'
import { ReposSection } from './_components/ReposSection'
import { ActivitySkeleton, AnalyticsSkeleton, ReposSkeleton, SyncStatusSkeleton } from './_components/Skeletons'
import { SyncStatus } from './_components/SyncStatus'

interface GithubPageProps {
  searchParams: Promise<{ range?: string | string[]; view?: string; repo?: string }>
}

const VIEWS = [
  ['overview', 'Resumen'],
  ['repos', 'Repositorios'],
  ['analytics', 'Análisis'],
] as const

export default async function GithubPage({ searchParams }: GithubPageProps) {
  await requireAdmin()
  const params = await searchParams
  const range = parseRange(params.range)
  const view: DashboardView =
    params.view === 'repos' ? 'repos' : params.view === 'analytics' ? 'analytics' : 'overview'
  const repo = view === 'repos' && typeof params.repo === 'string' ? params.repo : undefined

  return (
    <Page
      title="GitHub"
      className="@container"
      actions={
        <Suspense fallback={<SyncStatusSkeleton />}>
          <SyncStatus range={range} />
        </Suspense>
      }
    >
      <RangeTransitionProvider view={view} repo={repo}>
        <div className="-mt-3 mb-6 flex flex-wrap items-center justify-between gap-x-6 border-line lg:-mt-4 @[46rem]:border-b">
          <nav className={cx(tabsClass, '-mx-2.5 w-[calc(100%+1.25rem)] border-b border-line @[46rem]:mr-0 @[46rem]:w-auto @[46rem]:border-0')} aria-label="Secciones de GitHub">
            {VIEWS.map(([key, label]) => (
              <Link key={key} href={dashboardHref(range, key)} prefetch={false} aria-current={key === view ? 'page' : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="w-full pt-4 @[46rem]:w-auto @[46rem]:pt-0">
            <RangeFilter value={range} />
          </div>
        </div>
        <PendingContent>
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
        </PendingContent>
      </RangeTransitionProvider>
    </Page>
  )
}
