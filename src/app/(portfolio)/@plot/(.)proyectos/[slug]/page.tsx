import PlotOverlay from '@/components/plot/PlotOverlay'
import PlotPage from '@/components/plot/PlotPage'
import { getPublishedProjectSlugs } from '@/app/actions/projects'
import { loadPlot } from '@/lib/load-plot'

export { projectMetadata as generateMetadata } from '@/lib/project-metadata'

// La ficha abierta desde el Hero, por encima de él. Al recargar o entrar con el enlace sale proyectos/[slug].
export const revalidate = 3600

export async function generateStaticParams() {
  try {
    return await getPublishedProjectSlugs()
  } catch {
    return []
  }
}

export default async function PlotOverHero({ params }: { params: Promise<{ slug: string }> }) {
  const plot = await loadPlot(params)
  return (
    <PlotOverlay>
      <PlotPage {...plot} />
    </PlotOverlay>
  )
}
