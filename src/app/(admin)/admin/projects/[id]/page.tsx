import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/auth'
import { getProjectWithImages } from '@/app/actions/projects'
import ProjectWorkspace from '../_components/ProjectWorkspace'

interface EditProjectPageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ tab?: string }>
}

export default async function EditProjectPage({ params, searchParams }: EditProjectPageProps) {
  await requireAdmin()
  const { id } = await params
  if (!/^\d+$/.test(id)) notFound()
  const projectId = Number(id)
  if (!Number.isSafeInteger(projectId) || projectId < 1 || projectId > 2_147_483_647) notFound()
  const project = await getProjectWithImages(projectId)
  if (!project) notFound()

  return <ProjectWorkspace key={project.id} initialData={project} tab={(await searchParams).tab} />
}
