// Loading placeholders with the final layout's dimensions, so content never jumps in.

const block = 'rounded-xl border border-white/10 bg-[#111113] animate-pulse motion-reduce:animate-none'

export function SyncStatusSkeleton() {
  return <div aria-hidden="true" className="h-8 w-44 animate-pulse rounded-lg bg-[#141414] motion-reduce:animate-none" />
}

export function ActivitySkeleton() {
  return (
    <div className="space-y-4">
      <span role="status" className="sr-only">Cargando actividad de GitHub…</span>
      <div aria-hidden="true" className={`${block} h-[212px] @[46rem]:h-[106px]`} />
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 @[61rem]:grid-cols-[2.1fr_1fr]">
        <div className={`${block} h-56`} />
        <div className={`${block} h-56`} />
        <div className={`${block} h-[460px]`} />
        <div className={`${block} h-[360px]`} />
      </div>
    </div>
  )
}

export function LanguagesSkeleton() {
  return <div aria-hidden="true" className={`${block} h-[150px]`} />
}

export function AnalyticsSkeleton() {
  return (
    <div className="space-y-4">
      <span role="status" className="sr-only">Cargando análisis de GitHub…</span>
      <div aria-hidden="true" className={`${block} h-[212px] @[46rem]:h-[106px]`} />
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 @[61rem]:grid-cols-[1.25fr_1fr]">
        <div className={`${block} h-[340px]`} />
        <div className="grid gap-4">
          <div className={`${block} h-[180px]`} />
          <div className={`${block} h-[150px]`} />
        </div>
      </div>
    </div>
  )
}

export function ReposSkeleton() {
  return (
    <div className="space-y-3">
      <span role="status" className="sr-only">Cargando repositorios…</span>
      <div aria-hidden="true" className="h-10 w-48 animate-pulse rounded-lg bg-[#141414] motion-reduce:animate-none" />
      <div aria-hidden="true" className={`${block} h-[240px]`} />
    </div>
  )
}
