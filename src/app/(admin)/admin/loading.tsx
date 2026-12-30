import { Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'

export default function Loading() {
  return (
    <Page title="Inicio">
      <div role="status">
        <span className="sr-only">Cargando panel…</span>
        <Skeleton className="h-8 w-64 lg:h-9" />
        <Skeleton className="mt-2 mb-6 h-5 w-80 max-w-full lg:mb-8" />
        <Skeleton className="h-[213px] rounded-xl md:h-[108px]" />
        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    </Page>
  )
}
