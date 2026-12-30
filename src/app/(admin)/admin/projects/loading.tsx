import { Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'

export default function ProjectsLoading() {
  return (
    <Page title="Proyectos">
      <div role="status" className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        <span className="sr-only">Cargando proyectos…</span>
        <div>
          <Skeleton className="mb-4 h-10" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-90 rounded-xl" />
            ))}
          </div>
        </div>
        <Skeleton className="h-110 rounded-xl" />
      </div>
    </Page>
  )
}
