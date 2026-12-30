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
  const project = await getProjectWithImages(Number(id))
  if (!project) notFound()

  return <ProjectWorkspace key={project.id} initialData={project} tab={(await searchParams).tab} />
}
