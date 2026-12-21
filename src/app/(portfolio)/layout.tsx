import EasterEggListener from '@/components/easter-egg/EasterEggListener'
import CustomCursor from '@/components/ui/CustomCursor'

export default function PortfolioLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <EasterEggListener />
      <CustomCursor />
      <main className="flex-1">{children}</main>
    </>
  )
}
