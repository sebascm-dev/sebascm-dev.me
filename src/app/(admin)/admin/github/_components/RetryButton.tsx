'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/admin/ui'
import { IconRefresh } from '@tabler/icons-react'

/** Re-renders the route; failed GitHub responses are never cached, so this retries the request */
export function RetryButton() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  return (
    <Button
      size="sm"
      className="mt-4"
      icon={<IconRefresh size={15} aria-hidden="true" />}
      pending={isPending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {isPending ? 'Reintentando…' : 'Reintentar'}
    </Button>
  )
}
