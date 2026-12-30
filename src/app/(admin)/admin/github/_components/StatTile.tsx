import type { ReactNode } from 'react'

interface StatTileProps {
  label: ReactNode
  value: ReactNode
  caption?: ReactNode
  icon: ReactNode
  /** Junto al valor: una gráfica pequeña, por ejemplo. */
  aside?: ReactNode
}

/** Cifras en fila dentro de una sola tarjeta; en estrecho, de dos en dos. */
export function StatRow({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line @[46rem]:grid-cols-4">{children}</div>
    </div>
  )
}

export function StatTile({ label, value, caption, icon, aside }: StatTileProps) {
  return (
    <section className="flex min-w-0 flex-col gap-1 bg-card p-4 @[65rem]:px-5">
      <h3 className="flex items-center gap-2 text-[13px] text-muted">
        <span aria-hidden="true" className="@max-[24rem]:hidden">
          {icon}
        </span>
        {label}
      </h3>
      <div className="flex items-center justify-between gap-2">
        <p className="text-2xl leading-9 font-semibold tracking-tight tabular-nums">{value}</p>
        {aside}
      </div>
      {caption && <div className="text-[13px] text-faint">{caption}</div>}
    </section>
  )
}
