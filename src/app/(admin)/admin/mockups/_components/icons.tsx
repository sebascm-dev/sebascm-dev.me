// Icons of the studio that Tabler does not have, drawn on its same grid of 24.

import type { ReactNode } from 'react'

type IconProps = { size?: number; className?: string }

const Drawing = ({ size = 18, className, children }: IconProps & { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    {children}
  </svg>
)

/** Two sliders with their knobs: the fine settings of a section. */
export const IconSettings = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M3 7h9M12 17h9" />
    <circle cx="17.5" cy="7" r="3" fill="currentColor" stroke="none" />
    <circle cx="6.5" cy="17" r="3" fill="currentColor" stroke="none" />
  </Drawing>
)

/** A single glint of four points: effects over the whole picture. */
export const IconGlint = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M12 3c.7 5.6 3.4 8.3 9 9-5.6.7-8.3 3.4-9 9-.7-5.6-3.4-8.3-9-9 5.6-.7 8.3-3.4 9-9z" fill="currentColor" strokeWidth="1.5" />
  </Drawing>
)

/** An awning and the light that gets past it. */
export const IconScene = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M3 5h18l-4.5 6h-9z" fill="currentColor" />
    <path d="M10 15l-1.5 4M14 14.5l1.5 5M18 13.5l3 4.5" />
  </Drawing>
)

/** Two dice, one behind the other: another combination. */
export const IconDice = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M4.5 15.5a2 2 0 0 1-1.5-2V5a2 2 0 0 1 2-2h8.5a2 2 0 0 1 2 1.5" />
    <rect x="8" y="8" width="13" height="13" rx="2.5" />
    <path d="M11.75 11.75h.01M17.25 11.75h.01M14.5 14.5h.01M11.75 17.25h.01M17.25 17.25h.01" />
  </Drawing>
)

/** Grain over half a circle: what is done to the background. */
export const IconTexture = (props: IconProps) => (
  <Drawing {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M18.5 5.5l-13 13M20.5 9.5l-11 11M20.8 14.8l-6 6" strokeWidth="1.6" />
  </Drawing>
)

/** A single note: what is heard along the film. */
export const IconNote = (props: IconProps) => (
  <Drawing {...props}>
    <ellipse cx="8.75" cy="17.75" rx="3.75" ry="3" transform="rotate(-18 8.75 17.75)" fill="currentColor" stroke="none" />
    <path d="M11.75 17.25V3.5c.75 3.25 5.25 3.25 5.25 7.25" />
  </Drawing>
)

/** A sound as its loudness: a short one. */
export const IconEffect = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M3 10.5v3M7.5 6v12M12 9v6M16.5 3.5v17M21 10v4" />
  </Drawing>
)

/** Two triangles against a wall: back to the very beginning. */
export const IconToStart = (props: IconProps) => (
  <Drawing {...props}>
    <path d="M2.5 6v12M12 6.5v11L5.5 12zM21.5 6.5v11L15 12z" />
  </Drawing>
)

/** The number of the slide inside the corners of a frame. */
export const IconSlideNumber = ({ value, size = 21 }: { value: number; size?: number }) => (
  <Drawing size={size}>
    <path d="M3 8V6a3 3 0 0 1 3-3h2M16 3h2a3 3 0 0 1 3 3v2M21 16v2a3 3 0 0 1-3 3h-2M8 21H6a3 3 0 0 1-3-3v-2" />
    <text x="12" y="12.5" textAnchor="middle" dominantBaseline="central" fill="currentColor" stroke="none" fontSize={value > 9 ? 9.5 : 12} fontWeight="600" letterSpacing="0">
      {value}
    </text>
  </Drawing>
)
