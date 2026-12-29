import { requireAdmin } from '@/lib/auth'
import ProjectWorkspace from '../_components/ProjectWorkspace'

export default async function NewProjectPage({searchParams}: {searchParams: Promise<{repo?:string}>}) {
  await requireAdmin()

  return (
    <div>
      <h1 className="sr-only">Nuevo proyecto</h1>
      <ProjectWorkspace initialData={null} source={(await searchParams).repo} />
    </div>
  )
}
