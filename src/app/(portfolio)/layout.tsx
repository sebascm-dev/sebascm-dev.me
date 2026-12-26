import EasterEggListener from '@/components/easter-egg/EasterEggListener'
import PlotHistory from '@/components/plot/PlotHistory'
import CustomCursor from '@/components/ui/CustomCursor'
import ScrollToTop from '@/components/ui/ScrollToTop'

export default function PortfolioLayout({
  children,
  plot,
}: {
  children: React.ReactNode
  /** Ficha abierta desde el Hero, por encima de él */
  plot: React.ReactNode
}) {
  return (
    <>
      <EasterEggListener />
      <CustomCursor />
      <PlotHistory />
      <main className="flex-1">
        {children}
        {plot}
      </main>
      <ScrollToTop />
    </>
  )
}
