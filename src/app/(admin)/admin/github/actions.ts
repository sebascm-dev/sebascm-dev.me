'use server'

import { updateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth'
import { GITHUB_CACHE_TAG } from '@/lib/github/client'
import { refreshGithubSnapshots } from '@/lib/github/snapshot'

/**
 * Sincroniza de forma incremental el snapshot en Supabase Postgres (~1–2 s en lugar de ~33 s)
 * y expira al instante el Data Cache con `updateTag` para que el panel muestre datos frescos.
 */
export async function refreshGithub(): Promise<void> {
  await requireAdmin()
  await refreshGithubSnapshots()
  updateTag(GITHUB_CACHE_TAG)
}
