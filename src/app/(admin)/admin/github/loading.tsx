import { ActivitySkeleton, ReposSkeleton, SyncStatusSkeleton } from './_components/Skeletons'

export default function GithubLoading() {
  return (
    <div data-github-dashboard className="@container">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div
            aria-hidden="true"
            className="h-8 w-24 animate-pulse rounded-lg border border-[#262626] bg-[#0d0d0d] motion-reduce:animate-none"
          />
          <div
            aria-hidden="true"
            className="h-9 w-64 animate-pulse rounded bg-[#141414] motion-reduce:animate-none"
          />
        </div>
        <SyncStatusSkeleton />
      </div>

      <div className="space-y-6 pt-5">
        <ActivitySkeleton />
        <ReposSkeleton />
      </div>
    </div>
  )
}
