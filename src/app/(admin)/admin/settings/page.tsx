import { requireAdmin } from '@/lib/auth'
import { getSettings } from '@/lib/settings'
import { getActivityRepositories } from '@/lib/github/queries'
import { SettingsForm } from './_components/SettingsForm'

export default async function SettingsPage() {
  await requireAdmin()

  const [settingsData, repos] = await Promise.all([
    getSettings(),
    getActivityRepositories()
      .then((nodes) => nodes.map(({ id, name, isPrivate }) => ({ id, name, isPrivate }))
        .sort((a, b) => a.name.localeCompare(b.name)))
      .catch(() => null),
  ])

  return (
    <div className="max-w-xl">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest font-[var(--font-fira-code)] mb-4">
        Ajustes
      </p>
      <SettingsForm initialData={settingsData} repos={repos} />
    </div>
  )
}
