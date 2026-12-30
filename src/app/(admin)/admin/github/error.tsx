'use client' // Error boundaries must be Client Components

import { useEffect } from 'react'
import { IconAlertTriangle, IconRefresh } from '@tabler/icons-react'
import { Button, Card, EmptyState } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'

interface GithubErrorProps {
  error: Error & { digest?: string }
  retry: () => void
}

/**
 * Last-resort boundary for the whole route. Section-level failures are handled
 * inside each section; this only catches what escapes them. The technical
 * message is never shown (in production it is generic anyway): the digest
 * links the report to the server logs.
 */
export default function GithubError({ error, retry }: GithubErrorProps) {
  useEffect(() => {
    console.error('[admin/github] route error', error.digest ?? '', error)
  }, [error])

  return (
    <Page title="GitHub">
      <Card role="alert">
        <EmptyState
          icon={IconAlertTriangle}
          title="No se pudo cargar la página de GitHub"
          action={
            <Button onClick={() => retry()} icon={<IconRefresh size={16} aria-hidden="true" />}>
              Reintentar
            </Button>
          }
        >
          Vuelve a intentarlo. Si el problema continúa, revisa que <code className="text-ink">GITHUB_TOKEN</code> siga
          siendo válido en Vercel.{error.digest && ` Referencia: ${error.digest}`}
        </EmptyState>
      </Card>
    </Page>
  )
}
