import { Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'

export default function SettingsLoading() {
  return (
    <Page title="Ajustes" width="text">
      <div role="status" className="grid gap-6">
        <span className="sr-only">Cargando los ajustes…</span>
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-72 rounded-xl max-lg:hidden" />
        <Skeleton className="h-32 rounded-xl" />
      </div>
    </Page>
  )
}
