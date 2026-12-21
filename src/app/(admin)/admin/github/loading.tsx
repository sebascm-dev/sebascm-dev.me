import { ActivitySkeleton, ReposSkeleton, SyncStatusSkeleton } from './_components/Skeletons'

export default function GithubLoading() {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div
            aria-hidden="true"
            className="h-9 w-48 animate-pulse rounded-lg border border-[#262626] bg-[#0d0d0d] motion-reduce:animate-none"
          />
          <div
            aria-hidden="true"
            className="h-4 w-52 animate-pulse rounded bg-[#141414] motion-reduce:animate-none"
          />
        </div>
        <SyncStatusSkeleton />
      </div>

      <div className="space-y-10 pt-6">
        <ActivitySkeleton />
        <ReposSkeleton />
      </div>
    </div>
  )
}
