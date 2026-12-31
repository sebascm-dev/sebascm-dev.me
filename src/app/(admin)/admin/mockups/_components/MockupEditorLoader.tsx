'use client'

import dynamic from 'next/dynamic'
import { useSidebar } from '@/components/admin/Sidebar'
import { PageHeader } from '@/components/admin/ui/Page'
import css from './studio.module.css'

/** Empty frame of the studio, in place while its code arrives. */
export function MockupEditorSkeleton() {
  const beside = useSidebar()?.open
  return (
    <div className={css.root} data-beside={beside || undefined}>
      <div className={css.top}>
        <PageHeader title="Mockups" back />
      </div>
      <span role="status" className="sr-only">
        Cargando el estudio de mockups…
      </span>
      <div className={css.desk}>
        <div className={`${css.panel} ${css.edge}`} />
        <div className={css.stage} />
        <div className={`${css.panel} ${css.edge} ${css.right}`} />
      </div>
    </div>
  )
}

// Carga diferida del estudio (+ framer-motion) para entrar a /admin/mockups al momento.
const MockupEditor = dynamic(() => import('./MockupEditor').then((mod) => ({ default: mod.MockupEditor })), {
  ssr: false,
  loading: () => <MockupEditorSkeleton />,
})

export function MockupEditorLoader() {
  return <MockupEditor />
}
