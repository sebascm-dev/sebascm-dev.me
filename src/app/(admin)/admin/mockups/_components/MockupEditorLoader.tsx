'use client'

import dynamic from 'next/dynamic'

const EDITOR_OFFSET = '10.5rem'

export function MockupEditorSkeleton() {
  return (
    <div
      className="grid grid-cols-[320px_minmax(0,1fr)_300px] gap-6 animate-pulse motion-reduce:animate-none"
      style={{ height: `calc(100vh - ${EDITOR_OFFSET})` }}
      role="status"
    >
      <span className="sr-only">Cargando editor de mockups…</span>
      <div className="h-full rounded-2xl bg-[#0d0d0d] border border-[#1a1a1a]" />
      <div className="h-full rounded-2xl bg-[#0d0d0d] border border-[#1a1a1a]" />
      <div className="h-full rounded-2xl bg-[#0d0d0d] border border-[#1a1a1a]" />
    </div>
  )
}

// Carga diferida del estudio de mockups (+ framer-motion) para entrar a /admin/mockups en 0 ms.
const MockupEditor = dynamic(
  () => import('./MockupEditor').then((mod) => ({ default: mod.MockupEditor })),
  { ssr: false, loading: () => <MockupEditorSkeleton /> },
)

export function MockupEditorLoader() {
  return <MockupEditor />
}
