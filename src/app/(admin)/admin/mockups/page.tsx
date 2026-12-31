import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { MockupEditorLoader } from './_components/MockupEditorLoader'

export const metadata: Metadata = { title: 'Mockups' }

export default async function MockupsPage() {
  await requireAdmin()

  return <MockupEditorLoader />
}
