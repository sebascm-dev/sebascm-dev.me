import type { ReactNode } from 'react'

interface StatTileProps {
  label: string
  value: ReactNode
  caption?: string
  icon: ReactNode
}

export function StatTile({ label, value, caption, icon }: StatTileProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-[#111113] px-4 py-4 @[65rem]:px-5">
      <h2 className="flex items-center gap-1.5 text-xs text-gray-300">
        <span aria-hidden="true">{icon}</span>
        {label}
      </h2>
      <p className="text-2xl font-semibold leading-8 tabular-nums text-white">{value}</p>
      {caption && <p className="text-xs text-gray-400">{caption}</p>}
    </div>
  )
}
