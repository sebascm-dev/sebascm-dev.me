'use client'

/* eslint-disable @next/next/no-img-element */
// The logo is an in-memory data URL; next/image adds nothing here.

import type { CSSProperties, ReactNode } from 'react'
import type { MockupState } from '@/lib/mockup'

type Look = Pick<MockupState, 'watermarkStyle' | 'watermarkTheme'>

/** Treatment of each style and theme, in ems of the text of the watermark. */
function lookOf({ watermarkStyle, watermarkTheme }: Look): CSSProperties {
  const dark = watermarkTheme === 'dark'
  const ink = dark ? '#0a0a0a' : '#ffffff'
  const pill = { padding: '0.42em 0.78em', borderRadius: '3em' }

  switch (watermarkStyle) {
    case 'shadow':
      return { color: ink, filter: `drop-shadow(0 0.06em 0.3em rgba(0, 0, 0, ${dark ? 0.25 : 0.6}))` }
    case 'glass':
      return {
        color: ink,
        ...pill,
        background: dark ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.28)',
        boxShadow: `inset 0 0 0 0.045em ${dark ? 'rgba(255, 255, 255, 0.5)' : 'rgba(255, 255, 255, 0.25)'}`,
      }
    case 'badge':
      // The badge itself takes the tone, and its words the opposite one.
      return { color: dark ? '#ffffff' : '#0a0a0a', ...pill, background: ink, boxShadow: '0 0.12em 0.55em rgba(0, 0, 0, 0.25)' }
    default:
      return { color: ink, opacity: 0.88 }
  }
}

/**
 * The watermark itself, wherever it is drawn: a logo, a text, or both in line.
 *
 * @param size Height of its text, in px.
 */
export function Watermark({ logo, text, size, ...look }: Look & { logo: ReactNode; text: string; size: number }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap" style={{ fontSize: size, fontWeight: 500, lineHeight: 1, letterSpacing: '-0.01em', gap: '0.42em', ...lookOf(look) }}>
      {typeof logo === 'string' ? <img src={logo} alt="" style={{ height: text ? '1.35em' : '1.6em', width: 'auto', maxWidth: 'none', display: 'block' }} /> : logo}
      {text && <span style={{ paddingBlock: '0.1em' }}>{text}</span>}
    </span>
  )
}
