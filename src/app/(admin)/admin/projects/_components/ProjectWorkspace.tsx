import { getActivityRepositories } from '@/lib/github/queries'
import { EDITOR_TABS } from '@/lib/admin-checklist'
import { MAX_STOPS } from '@/lib/journey-stops'
import { getRecentPublishedProjects } from '@/lib/project-queries'
import { ProjectForm } from './ProjectForm'
import type { ComponentProps } from 'react'

export default async function ProjectWorkspace({
  initialData,
  source,
  tab,
}: {
  initialData: ComponentProps<typeof ProjectForm>['initialData']
  source?: string
  /** Lo que venga en la dirección; si no es una pestaña, se abre la de siempre. */
  tab?: string
}) {
  const [repos, recent] = await Promise.all([
    getActivityRepositories().catch(() => []),
    getRecentPublishedProjects(MAX_STOPS),
  ])
  return (
    <ProjectForm
      initialData={initialData}
      initialTab={EDITOR_TABS.find((name) => name === tab)}
      source={source}
      repositories={repos.map(({ id, name, url, isPrivate, pushedAt }) => ({
        id,
        name,
        url,
        isPrivate,
        pushedAt,
      }))}
      recent={recent.map(({ slug, title, description }) => ({ slug, title, description }))}
    />
  )
}
