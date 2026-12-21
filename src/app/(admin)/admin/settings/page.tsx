import { Suspense } from 'react'
import { requireAdmin } from '@/lib/auth'
import { getSettings } from '@/lib/settings'
import { getActivityRepositories } from '@/lib/github/queries'
import { SettingsForm } from './_components/SettingsForm'

function SettingsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse motion-reduce:animate-none">
      <div className="h-64 rounded-lg border border-white/10 bg-[#0d0d0d]" />
      <div className="h-24 rounded-lg border border-[#1a1a1a] bg-[#0d0d0d]" />
      <div className="h-10 w-40 rounded-lg bg-[#141414]" />
    </div>
  )
}

async function SettingsContent() {
  const [settingsData, repos] = await Promise.all([
    getSettings(),
    getActivityRepositories()
      .then((nodes) =>
        nodes
          .map(({ id, name, isPrivate }) => ({ id, name, isPrivate }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      )
      .catch(() => null),
  ])

  return <SettingsForm initialData={settingsData} repos={repos} />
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
