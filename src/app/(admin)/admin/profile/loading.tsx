import { Card, Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { profileColumns } from './_components/columns'

const Fields = ({ count, className }: { count: number; className: string }) => (
  <div className={`grid gap-4 ${className}`}>
    {Array.from({ length: count }, (_, i) => (
      <div key={i}>
        <Skeleton className="mb-2 h-4 w-20" />
        <Skeleton className="h-10" />
      </div>
    ))}
  </div>
)

const Title = () => (
  <div className="flex h-13 items-center border-b border-line px-5">
    <Skeleton className="h-4 w-32" />
  </div>
)

export default function ProfileLoading() {
  return (
    <Page title="Perfil" width="form" actions={<Skeleton className="h-9 w-24" />}>
      <div role="status" className={profileColumns}>
        <span className="sr-only">Cargando el perfil…</span>
        <div className="grid gap-6">
          <Card>
            <Title />
            <div className="grid gap-4 p-4 sm:p-5">
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <Skeleton className="h-full" />
                <Fields count={4} className="" />
              </div>
              <Fields count={6} className="grid-cols-2 sm:grid-cols-3" />
            </div>
          </Card>
          <Card>
            <Title />
            <div className="grid gap-4 p-4 sm:p-5">
              <Fields count={3} className="sm:grid-cols-3" />
              <Skeleton className="h-28" />
            </div>
          </Card>
        </div>
        <Card>
          <Title />
          <div className="p-4">
            <Skeleton className="h-40 xl:aspect-[210/297] xl:h-auto" />
          </div>
        </Card>
      </div>
    </Page>
  )
}
