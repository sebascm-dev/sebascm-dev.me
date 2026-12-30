'use client'

import { useState } from 'react'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import { Button } from '@/components/admin/ui'
import { toast } from '@/lib/toast'

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('El navegador no ha dejado copiar el enlace.')
    }
  }
  return (
    <Button size="sm" onClick={copy} icon={copied ? <IconCheck size={15} className="text-ok" /> : <IconCopy size={15} />}>
      <span aria-live="polite">{copied ? 'Copiado' : 'Copiar enlace'}</span>
    </Button>
  )
}
