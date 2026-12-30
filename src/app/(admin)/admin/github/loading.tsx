import { Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { ActivitySkeleton, SyncStatusSkeleton } from './_components/Skeletons'

export default function GithubLoading() {
  return (
    <Page title="GitHub" className="@container" actions={<SyncStatusSkeleton />}>
      <div className="-mt-3 mb-6 flex h-11 items-center gap-5 border-b border-line lg:-mt-4">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-16" />
      </div>
      <ActivitySkeleton />
    </Page>
  )
}
