import Link from 'next/link'
import { IconPlus } from '@tabler/icons-react'
import { requireAdmin } from '@/lib/auth'
import { listProjects } from '@/app/actions/projects'
import { buttonLook } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { getActivityRepositories } from '@/lib/github/queries'
import { mergeProjectRepos } from '@/lib/project-repos'
import { ProjectsList } from './_components/ProjectsList'

export default async function ProjectsPage() {
  await requireAdmin()
  const [projects, repos] = await Promise.all([
    listProjects(),
    getActivityRepositories()
      .then((nodes) => nodes
        .map(({ id, name, url, isPrivate }) => ({ id, name, url, isPrivate }))
        .sort((a, b) => a.name.localeCompare(b.name)))
      .catch(() => null),
  ])

  return (
    <Page
      title="Proyectos"
      actions={
        <Link href="/admin/projects/new" {...buttonLook({ variant: 'primary', size: 'sm' })}>
          <IconPlus size={16} aria-hidden="true" />
          Nueva ficha
        </Link>
      }
    >
      <ProjectsList entries={mergeProjectRepos(repos ?? [], projects)} githubFailed={repos === null} />
    </Page>
  )
}
