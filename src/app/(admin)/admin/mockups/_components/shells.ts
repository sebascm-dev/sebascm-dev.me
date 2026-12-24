// Frames drawn around the screenshots, one per style, and Arc's window.

import { browserStyle, type StyleId } from '@/lib/mockup'

export type Shell = {
  /** Space between the frame's edge and the screenshot, in px. */
  padding: number
  background?: string
  /** Shadows drawn on the frame itself: rims, highlights and recesses. */
  inset?: string
  /** Shadows drawn outside it, added to the one the user picks. */
  outer?: string
  /**
   * Blur, in ems, of the backdrop copy painted inside the frame. The copy
   * replaces backdrop-filter, which the exporter silently drops.
   */
  frost?: number
}

/** @param em Size of one mockup em in on-screen px. */
export function buildShell(styleId: StyleId, em: number): Shell | null {
  const line = (alpha: number, width = 0.05) => `inset 0 0 0 ${width * em}px rgba(255, 255, 255, ${alpha})`
  const shell = (padding: number, look: Omit<Shell, 'padding' | 'frost'>, frost?: number): Shell => ({ padding: padding * em, ...look, frost })

  switch (styleId) {
    case 'default':
      return null
    case 'glass-light':
      return shell(0.4, { background: 'rgba(255, 255, 255, 0.42)', inset: line(0.4) }, 0.7)
    case 'glass-dark':
      return shell(0.4, { background: 'rgba(0, 0, 0, 0.5)', inset: line(0.12) }, 0.7)
    case 'border':
      return shell(0.4, { background: '#000000' })
    case 'liquid':
      return shell(
        0.7,
        {
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.12) 28%, rgba(255, 255, 255, 0.06) 62%, rgba(255, 255, 255, 0.5) 100%)',
          inset: `${line(0.55)}, inset ${0.12 * em}px ${0.12 * em}px ${0.3 * em}px rgba(255, 255, 255, 0.6), inset ${-0.12 * em}px ${-0.12 * em}px ${0.35 * em}px rgba(255, 255, 255, 0.35)`,
        },
        0.35,
      )
    case 'clear':
      return shell(0.7, { background: 'rgba(255, 255, 255, 0.14)', inset: `${line(0.45)}, inset 0 ${0.08 * em}px ${0.2 * em}px rgba(255, 255, 255, 0.3)` })
    case 'outline':
      return shell(0.45, { inset: line(0.7, 0.09) })
    case 'bezel':
      return shell(0.5, {
        background: 'linear-gradient(145deg, #55555a 0%, #232326 22%, #0d0d0f 60%, #38383c 100%)',
        inset: `${line(0.18)}, inset 0 0 0 ${0.32 * em}px #060607`,
      })
    case 'metal':
      return shell(0.4, {
        background:
          'conic-gradient(from 210deg at 50% 50%, #f7f7f8, #7d7d84 8%, #e9e9ec 16%, #4c4c52 27%, #d6d6da 36%, #fafafa 44%, #6a6a71 53%, #cfcfd4 63%, #3e3e43 74%, #ededf0 85%, #8e8e95 93%, #f7f7f8)',
        inset: `${line(0.6, 0.04)}, inset 0 0 ${0.25 * em}px rgba(0, 0, 0, 0.45)`,
      })
    case 'inset-light':
      return shell(0.55, { background: 'rgba(255, 255, 255, 0.6)', inset: `inset 0 ${0.06 * em}px ${0.3 * em}px rgba(0, 0, 0, 0.3)` }, 0.7)
    case 'inset-dark':
      return shell(0.55, { background: 'rgba(0, 0, 0, 0.5)', inset: `inset 0 ${0.06 * em}px ${0.35 * em}px rgba(0, 0, 0, 0.7)` }, 0.7)
    case 'retro':
      // Neo-brutalist: heavy outline plus a hard, unblurred offset shadow.
      return shell(0.11, { background: '#0a0a0a', outer: `${0.32 * em}px ${0.32 * em}px 0 #0a0a0a` })
    case 'card':
      return shell(0.6, { background: '#ffffff' })
    case 'stack':
      // Cards stacked behind are box-shadows with a negative spread: they
      // follow the border radius for free and add no nodes to the export.
      return shell(0, {
        outer: `0 ${-0.75 * em}px 0 ${-0.42 * em}px rgba(255, 255, 255, 0.55), 0 ${-1.5 * em}px 0 ${-0.85 * em}px rgba(255, 255, 255, 0.28)`,
      })
    case 'stack-2':
      return shell(0, {
        outer: `0 ${0.75 * em}px 0 ${-0.42 * em}px rgba(255, 255, 255, 0.55), 0 ${1.5 * em}px 0 ${-0.85 * em}px rgba(255, 255, 255, 0.28)`,
      })
  }
}

/** Arc has no bars: its window is the page inside a thin frame of glass. */
export function buildWindowShell(variantId: string, em: number): Shell | null {
  const { browser, dark } = browserStyle(variantId)
  if (browser !== 'arc') return null
  return { ...buildShell(dark ? 'glass-dark' : 'glass-light', em)!, padding: 0.3 * em }
}
