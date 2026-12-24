import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { MockupEditorLoader } from './_components/MockupEditorLoader'

export const metadata: Metadata = { title: 'Mockups' }

export default async function MockupsPage() {
  await requireAdmin()

  // The studio covers the admin panel; the heading is for screen readers.
  return (
    <>
      <h1 className="sr-only">Estudio de mockups</h1>
      <MockupEditorLoader />
    </>
  )
}
