import type { CSSProperties, ReactNode } from 'react'
import type { StyleId } from '@/lib/mockup'
import { buildShell } from './shells'

const PAPER = 'linear-gradient(100deg, #8e8e93, #dcdce0 80%)'
/** Glass only shows over something. */
const STRIPES = 'repeating-linear-gradient(118deg, #ff9a2b 0 4px, #d65a05 7px, #a83e00 9px, #ff8412 13px)'
const SEE_THROUGH: StyleId[] = ['liquid', 'clear', 'outline', 'inset-light', 'inset-dark']

/** Bottom left corner of a card: what the styles and the shadows change. */
export function Corner({ backdrop, children, style }: { backdrop: string; children?: ReactNode; style: CSSProperties }) {
  return (
    <span className="absolute inset-0" style={{ background: backdrop }}>
      <span className="absolute" style={{ inset: '-40px -40px 14px 15px', ...style }}>
        {children}
      </span>
    </span>
  )
}

export function StylePicture({ id }: { id: StyleId }) {
  const shell = buildShell(id, 11)
  const padding = shell?.padding ?? 0
  return (
    <Corner
      backdrop={SEE_THROUGH.includes(id) ? STRIPES : PAPER}
      style={{ padding, borderRadius: 9 + padding, background: shell?.background, boxShadow: [shell?.inset, shell?.outer].filter(Boolean).join(', ') || undefined }}
    >
      <span className="block w-full h-full rounded-[9px]" style={{ background: 'linear-gradient(20deg, #e4e4e7, #fafafa 60%)' }} />
    </Corner>
  )
}
