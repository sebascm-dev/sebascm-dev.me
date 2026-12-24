// Shared motion presets for the mockup studio. One vocabulary of springs and
// variants keeps every animation feeling like part of the same product.
//
// Rule of thumb: animate the chrome, never the canvas. The canvas is dragged
// directly, and a transition on it would make every gesture feel laggy.

import type { Transition, Variants } from 'framer-motion'

/** Snappy spring for small UI pieces: pills, knobs, chips. */
export const SPRING: Transition = { type: 'spring', stiffness: 520, damping: 36, mass: 0.7 }

/** Softer spring for larger surfaces: panels and dialogs. */
export const SPRING_SOFT: Transition = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }

/** Quick ease for fades, where a spring would add nothing. */
export const EASE = { duration: 0.16, ease: [0.22, 1, 0.36, 1] } as const

/** Popovers and dialogs growing out of their trigger. */
export const popover: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition: SPRING_SOFT },
  // On its way out it must not swallow the click that follows.
  exit: { opacity: 0, scale: 0.98, pointerEvents: 'none', transition: EASE },
}
