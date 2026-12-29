import type { ComponentProps } from 'react'
import Link from 'next/link'

export default function PlotLink({ href, ...props }: ComponentProps<typeof Link> & { href: string }) {
  return <Link {...props} href={href} scroll={false} data-plot-link={href} />
}
