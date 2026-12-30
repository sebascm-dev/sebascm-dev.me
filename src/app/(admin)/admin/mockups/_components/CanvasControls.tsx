'use client'

// What lies over the canvas while the mockup is being placed: the switch of the
// wheel, the button that tidies it up and the explanation of every gesture.

import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { IconArrowsMove, IconCornerDownLeft, IconHandTwoFingers, IconMouse, IconQuestionMark, IconRotate3d, IconWand, IconZoomIn } from '@tabler/icons-react'
import { isMoved, type DragMode } from '@/lib/mockup'
import css from './studio.module.css'
import { EASE, SPRING } from './motion'
import { Segmented, cx } from './ui'
import { useStudio } from './useStudio'

const ROUND = 'size-7 shrink-0 grid place-items-center rounded-[6px] transition-colors active:scale-95'
/** Dark enough to be read over any background. */
const FAINT = 'bg-black/40 text-white hover:bg-black/60'

type Gesture = 'move' | 'zoom' | 'tilt'
type Input = 'mouse' | 'trackpad' | 'touch'

const Key = ({ children }: { children: ReactNode }) => <kbd className="px-1.5 py-px rounded-[6px] bg-white text-[#0e0e0e] font-[inherit] text-[11px]">{children}</kbd>

const HOW: Record<Input, Record<Gesture, ReactNode>> = {
  mouse: {
    move: 'Arrastra o gira la rueda',
    zoom: (
      <>
        <Key>Ctrl</Key> y gira la rueda
      </>
    ),
    tilt: (
      <>
        <Key>Z</Key> y arrastra
      </>
    ),
  },
  trackpad: {
    move: 'Desliza dos dedos',
    zoom: 'Pellizca con dos dedos',
    tilt: (
      <>
        <Key>Z</Key> y desliza dos dedos
      </>
    ),
  },
  touch: { move: 'Arrastra con un dedo', zoom: 'Pellizca con dos dedos', tilt: 'Elige Inclinar y arrastra' },
}

/** The hand on the mouse, or the fingers on whatever they touch, drawn moving. */
function Hand({ input, gesture }: { input: Input; gesture: Gesture }) {
  const outline = { fill: 'none', stroke: '#f0f0f0', strokeWidth: 1.5 }
  if (input === 'mouse') {
    return (
      <svg viewBox="0 0 72 48" width="72" height="48" aria-hidden className={gesture === 'zoom' ? undefined : css.sway}>
        {gesture !== 'zoom' && <path d="M36 9.5a10 10 0 0 0-10 10V22h10z" fill="#2f7bff" />}
        <rect x="26" y="9.5" width="20" height="29" rx="10" {...outline} />
        <path d="M26 22h20" {...outline} strokeOpacity="0.45" />
        <rect className={gesture === 'zoom' ? css.turn : undefined} x="34.6" y="13.5" width="2.8" height="6" rx="1.4" fill={gesture === 'zoom' ? '#2f7bff' : '#f0f0f0'} />
      </svg>
    )
  }
  const apart = gesture === 'zoom'
  const alone = input === 'touch' && !apart
  return (
    <svg viewBox="0 0 72 48" width="72" height="48" aria-hidden>
      <rect x="11" y="8" width="50" height="32" rx="6" {...outline} />
      <g className={apart ? undefined : css.sway} fill="#2f7bff">
        <circle className={apart ? css.apart : undefined} cx={apart ? 33 : alone ? 36 : 32} cy={apart ? 26 : 24} r="3.2" />
        {!alone && <circle className={apart ? css.apartBack : undefined} cx={apart ? 39 : 40} cy={apart ? 22 : 24} r="3.2" />}
      </g>
    </svg>
  )
}

const GESTURES: { id: Gesture; name: string; icon: ReactNode }[] = [
  { id: 'move', name: 'Mover', icon: <IconArrowsMove size={14} /> },
  { id: 'zoom', name: 'Zoom', icon: <IconZoomIn size={14} /> },
  { id: 'tilt', name: 'Inclinar', icon: <IconRotate3d size={14} /> },
]

/** What can be told apart with a mouse; a touch screen only has fingers. */
const INPUTS: { id: Input; title: string; label: ReactNode }[] = [
  { id: 'mouse', title: 'Con ratón', label: <IconMouse size={15} /> },
  { id: 'trackpad', title: 'Con panel táctil', label: <IconHandTwoFingers size={15} /> },
]

/** Explains the gestures, and lets them be tried on the canvas meanwhile. */
function Help({ narrow, onClose }: { narrow: boolean; onClose: () => void }) {
  const { dragMode, setDragMode } = useStudio()
  const [before] = useState<DragMode>(dragMode)
  const [gesture, setGesture] = useState<Gesture>(dragMode === 'tilt' ? 'tilt' : 'move')
  const [input, setInput] = useState<Input>(() => (matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'))

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])
  useEffect(() => () => setDragMode(before), [before, setDragMode])

  return (
    <div role="dialog" aria-label="Cómo mover el mockup" className="contents">
      <div className="absolute inset-x-0 bottom-[52px] flex justify-center">
        <p aria-live="polite" className="flex items-center gap-3 rounded-[12px] bg-black/65 p-1.5 pr-4 text-[13px] text-white backdrop-blur-md">
          <span className="w-[92px] h-[60px] grid place-items-center overflow-hidden rounded-[8px] bg-black/50">
            <Hand key={`${input}-${gesture}`} input={input} gesture={gesture} />
          </span>
          <span className="flex items-center gap-1.5">{HOW[input][gesture]}</span>
        </p>
      </div>
      <button type="button" autoFocus onClick={onClose} className="h-8 px-3.5 rounded-[6px] bg-white text-[13px] text-[#0e0e0e] transition-colors hover:bg-white/85 active:scale-95">
        Hecho
      </button>
      <Segmented
        round
        label="Gesto"
        height={26}
        className={narrow ? 'w-[132px]' : 'w-[270px]'}
        options={GESTURES.map(({ id, name, icon }) => ({
          id,
          title: name,
          label: (
            <span className="flex items-center gap-1.5">
              {icon}
              {!narrow && name}
            </span>
          ),
        }))}
        value={gesture}
        onChange={(next) => {
          setGesture(next)
          setDragMode(next === 'tilt' ? 'tilt' : 'zoom')
        }}
      />
      {input === 'touch' ? <span className="w-[72px]" /> : <Segmented round label="Con qué" height={26} className="w-[72px]" options={INPUTS} value={input} onChange={setInput} />}
    </div>
  )
}

/** @param width On-screen width of the canvas, in px. */
export function CanvasControls({ width, helping, onHelp }: { width: number; helping: boolean; onHelp: (open: boolean) => void }) {
  const { state, wheel, setWheel, tidy } = useStudio()
  const moved = isMoved(state)
  return (
    // A press on a control is not the beginning of a drag.
    <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between pointer-events-none [&>*]:pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
      {helping ? (
        <Help narrow={width < 460} onClose={() => onHelp(false)} />
      ) : (
        <>
          <button type="button" title="Cómo se mueve el mockup" aria-label="Cómo se mueve el mockup" onClick={() => onHelp(true)} className={cx(ROUND, FAINT)}>
            <IconQuestionMark size={16} />
          </button>
          <AnimatePresence>
            {moved && (
              <motion.button
                type="button"
                title="Volver a la composición elegida (Intro)"
                onClick={tidy}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1, transition: SPRING }}
                exit={{ opacity: 0, scale: 0.95, transition: EASE }}
                className={cx(FAINT, 'h-7 pl-2.5 pr-1.5 flex items-center gap-1.5 rounded-[6px] text-[13px] transition-colors')}
              >
                <IconWand size={14} />
                Ordenar
                <span aria-hidden className="ml-0.5 size-[18px] grid place-items-center rounded-[6px] bg-white/25">
                  <IconCornerDownLeft size={12} />
                </span>
              </motion.button>
            )}
          </AnimatePresence>
          <button
            type="button"
            role="switch"
            aria-checked={wheel}
            aria-label="Mover el mockup con la rueda"
            title={wheel ? 'La rueda mueve el mockup: haz clic para que no haga nada' : 'Mover el mockup con la rueda'}
            onClick={() => setWheel(!wheel)}
            className={cx(ROUND, wheel ? 'bg-white text-[#0e0e0e] hover:bg-white/85' : FAINT, 'pointer-coarse:invisible')}
          >
            <IconHandTwoFingers size={16} />
          </button>
        </>
      )}
    </div>
  )
}
