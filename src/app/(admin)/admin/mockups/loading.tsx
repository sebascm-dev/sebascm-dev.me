import { MockupEditorSkeleton } from './_components/MockupEditorLoader'

export default function MockupsLoading() {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)] mb-4">
        Mockups
      </p>
      <MockupEditorSkeleton />
    </div>
  )
}
