'use client'

// For a computer that cannot keep up with the film: a button that has it drawn
// with less, and the card that says what is given up for it.

import { useContext, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { IconGaugeFilled, IconMaximize, IconMovie, IconPhoto } from '@tabler/icons-react'
import css from './studio.module.css'
import { EASE, SPRING_SOFT } from './motion'
import { useClock } from './player'
import { PortalContext, cx } from './ui'
import { useStudio } from './useStudio'

const CHANGES = [
  { icon: IconMaximize, label: 'Lienzo más pequeño' },
  { icon: IconPhoto, label: 'Vídeos y efectos ligeros' },
  { icon: IconMovie, label: 'Reproducción a 30 fps' },
]

const CARD_WIDTH = 224
/** Ms it is told that it has changed. */
const NOTICE = 2_000

const nameOf = (on: boolean) => `Modo ligero ${on ? 'activado' : 'desactivado'}`

export function LightMode() {
  const { light, setLight } = useStudio()
  const jerky = useClock((state) => state.jerky)
  const portal = useContext(PortalContext)
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  /** Where the card is, while there is a reason to see it. */
  const [place, setPlace] = useState<CSSProperties | null>(null)
  const [told, setTold] = useState(false)
  /** Whoever has pressed it already knows about it. */
  const [known, setKnown] = useState(light)

  useEffect(() => {
    if (!told) return
    const timer = setTimeout(() => setTold(false), NOTICE)
    return () => clearTimeout(timer)
  }, [told, light])

  const show = () => {
    const { left, top, bottom } = button.current!.getBoundingClientRect()
    const aside = left - 6 - CARD_WIDTH
    // On its left or, with no room there, under it.
    setPlace(aside > 0 ? { left: aside, top } : { left, top: bottom + 8 })
  }
  const hide = () => setPlace(null)

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label="Modo ligero"
        aria-pressed={light}
        aria-describedby={place ? id : undefined}
        className={cx('h-8 min-w-8 grid place-items-center rounded-[6px] transition-colors hover:bg-[var(--over)] active:scale-95', light && 'text-[var(--slide)]')}
        onClick={() => {
          setLight({ on: !light })
          setTold(true)
          setKnown(true)
        }}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
        onPointerLeave={hide}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && show()}
        onBlur={hide}
      >
        <IconGaugeFilled size={18} className={cx('transition-transform duration-200', light ? 'rotate-90' : jerky && !known && css.nudge)} />
      </button>
      {portal &&
        createPortal(
          <>
            <AnimatePresence>
              {place && (
                <motion.div
                  id={id}
                  role="tooltip"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={EASE}
                  className={cx(css.edge, 'z-[70] rounded-[16px] bg-[var(--panel)] p-3 grid gap-2.5 pointer-events-none')}
                  style={{ ...place, position: 'fixed', width: CARD_WIDTH }}
                >
                  <div className="grid gap-0.5 leading-5">
                    <span>{nameOf(light)}</span>
                    <span className="text-[12.5px] font-normal text-[var(--ink-2)]">{light ? 'Desactívalo para más calidad' : 'Actívalo si se ve a tirones'}</span>
                  </div>
                  <ul className="grid gap-2">
                    {CHANGES.map(({ icon: Icon, label }) => (
                      <li key={label} className="flex items-center gap-2 text-[11px] leading-[14px] font-normal text-[var(--ink-2)]">
                        <Icon size={16} stroke={1.75} className="shrink-0" />
                        {label}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
              {told && (
                <motion.div
                  aria-hidden
                  initial={{ opacity: 0, x: '-50%', y: -16 }}
                  animate={{ opacity: 1, x: '-50%', y: 0 }}
                  exit={{ opacity: 0, x: '-50%', y: -16, transition: EASE }}
                  transition={SPRING_SOFT}
                  className={cx(css.edge, 'left-1/2 top-[17px] z-[70] h-[46px] px-4 grid place-items-center rounded-[10px] bg-[var(--control)] pointer-events-none')}
                  style={{ position: 'fixed' }}
                >
                  {nameOf(light)}
                </motion.div>
              )}
            </AnimatePresence>
          </>,
          portal,
        )}
    </>
  )
}
