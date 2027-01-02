'use client'

import { IconAlertTriangle, IconRefresh } from '@tabler/icons-react'
import { Button, Card } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'

export default function AdminError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <Page title="Error" width="text">
      <Card className="p-6">
        <div className="flex items-start gap-3">
          <IconAlertTriangle size={20} className="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
          <div className="space-y-2">
            <h2 className="text-base font-medium text-ink">Algo ha fallado al cargar esta sección</h2>
            <p className="text-sm text-muted">
              Puede ser un corte momentáneo de red o del servidor. Vuelve a intentarlo sin salir del panel.
            </p>
            <div className="pt-2">
              <Button variant="primary" size="sm" icon={<IconRefresh size={15} aria-hidden="true" />} onClick={reset}>
                Reintentar
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </Page>
  )
}
