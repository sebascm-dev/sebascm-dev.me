import Footer from '@/components/layout/Footer'
import PlotOverlay from '@/components/plot/PlotOverlay'
import PlotPage from '@/components/plot/PlotPage'
import { getPublishedProjectSlugs } from '@/app/actions/projects'
import { loadPlot } from '@/lib/load-plot'

// La ficha abierta desde el Hero, por encima de él. Al recargar o entrar con el enlace sale proyectos/[slug].
export const revalidate = 300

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
    <PlotOverlay href={`/proyectos/${plot.project.slug}`}>
      <PlotPage {...plot} />
      <div className="bg-[var(--background)]">
        <Footer />
      </div>
    </PlotOverlay>
  )
}
