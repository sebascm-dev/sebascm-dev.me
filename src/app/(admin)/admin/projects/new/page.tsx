import { requireAdmin } from '@/lib/auth'
import ProjectWorkspace from '../_components/ProjectWorkspace'

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<{ repo?: string; tab?: string }> }) {
  await requireAdmin()
  const { repo, tab } = await searchParams

  return <ProjectWorkspace initialData={null} source={repo} tab={tab} />
}
