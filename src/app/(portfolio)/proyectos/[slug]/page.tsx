import PlotPage from '@/components/plot/PlotPage'
import { getPublishedProjectSlugs } from '@/app/actions/projects'
import { loadPlot } from '@/lib/load-plot'

export { projectMetadata as generateMetadata } from '@/lib/project-metadata'

// Las acciones de proyectos invalidan /proyectos/[slug] al guardar o borrar imágenes.
export const revalidate = 3600

export async function generateStaticParams() {
  try {
    return await getPublishedProjectSlugs()
  } catch {
    return []
  }
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return <PlotPage {...await loadPlot(params)} />
}
