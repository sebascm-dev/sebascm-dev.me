import { IconBrandGithub, IconAdjustmentsHorizontal } from '@tabler/icons-react'
import Link from 'next/link'
import { Suspense } from 'react'
import { requireAdmin } from '@/lib/auth'
import { parseRange } from '@/lib/github/range'
import { ActivitySection } from './_components/ActivitySection'
import { RangeFilter } from './_components/RangeFilter'
import { PendingContent, RangeTransitionProvider } from './_components/RangeTransition'
import { ReposSection } from './_components/ReposSection'
import { ActivitySkeleton, ReposSkeleton, SyncStatusSkeleton } from './_components/Skeletons'
import { SyncStatus } from './_components/SyncStatus'

interface GithubPageProps {
  searchParams: Promise<{ range?: string | string[] }>
}

export default async function GithubPage({ searchParams }: GithubPageProps) {
  await requireAdmin()
  const range = parseRange((await searchParams).range)

  return (
    <div data-github-dashboard className="@container">
      <RangeTransitionProvider>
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

        <PendingContent>
          <div className="space-y-6 pt-5">
            <Suspense fallback={<ActivitySkeleton />}>
              <ActivitySection range={range} />
            </Suspense>
            <Suspense fallback={<ReposSkeleton />}>
              <ReposSection range={range} />
            </Suspense>
          </div>
        </PendingContent>
      </RangeTransitionProvider>
    </div>
  )
}
