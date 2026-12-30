'use client'

import { useSidebar } from '@/components/admin/Sidebar'
import { Skeleton } from '@/components/admin/ui'
import s from './editor.module.css'

export default function EditorSkeleton() {
  const sidebar = useSidebar()
  return (
    <div role="status" className={s.studio} data-sidebar={sidebar?.open} data-pane="edit">
      <span className="sr-only">Cargando el editor…</span>
      <div className={s.bar}>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="ml-auto h-9 w-28" />
      </div>
      <div className={s.tools}>
        <div className="flex h-[45px] shrink-0 items-center gap-6 border-b border-line px-5">
          {[48, 56, 44, 60].map((width) => (
            <div key={width} style={{ width }}>
              <Skeleton className="h-3.5" />
            </div>
          ))}
        </div>
        <div className={s.group}>
          {[40, 40, 88, 88, 110].map((height, i) => (
            <div key={i}>
              <Skeleton className="mb-3 h-3 w-28" />
              <div style={{ height }}>
                <Skeleton className="h-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className={s.preview}>
        <div className="grid h-14 place-items-center">
          <Skeleton className="h-9 w-52" />
        </div>
        <div className={s.viewport}>
          <div className="absolute inset-[6%]">
            <Skeleton className="h-full" />
          </div>
        </div>
      </div>
    </div>
  )
}
