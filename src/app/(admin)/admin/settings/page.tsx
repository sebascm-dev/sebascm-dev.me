import { Suspense } from 'react'
import { requireAdmin } from '@/lib/auth'
import { getSettings } from '@/lib/settings'
import { SettingsForm } from './_components/SettingsForm'

function SettingsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none">
      <div className="h-24 rounded-lg border border-[#1a1a1a] bg-[#0d0d0d]" />
      <div className="h-10 w-40 rounded-lg bg-[#141414]" />
    </div>
  )
}

async function SettingsContent() {
  return <SettingsForm initialData={await getSettings()} />
}

export default async function SettingsPage() {
  await requireAdmin()

  return (
    <div className="max-w-xl">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)] mb-4">
        Ajustes
      </p>
      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  )
}
