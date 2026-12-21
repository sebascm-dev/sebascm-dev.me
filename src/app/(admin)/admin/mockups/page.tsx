import { requireAdmin } from '@/lib/auth'
import { MockupEditorLoader } from './_components/MockupEditorLoader'

export default async function MockupsPage() {
  await requireAdmin()

  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)] mb-4">
        Mockups
      </p>
      <MockupEditorLoader />
    </div>
  )
}
