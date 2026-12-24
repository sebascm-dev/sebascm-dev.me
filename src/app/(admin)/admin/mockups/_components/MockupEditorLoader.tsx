'use client'

import dynamic from 'next/dynamic'
import css from './studio.module.css'

/** Empty frame of the studio, in place while its code arrives. */
export function MockupEditorSkeleton() {
  return (
    <div className={css.root} role="status">
      <span className="sr-only">Cargando el estudio de mockups…</span>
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
