'use client'

// Under the canvas of an animated document: what moves the film, and how much
// of it the timeline shows.

import { useMemo } from 'react'
import { IconAlt, IconHandClick, IconPlayerPauseFilled, IconPlayerPlayFilled, IconPlayerSkipBack, IconPlayerSkipForward, IconStack2, IconStackFront } from '@tabler/icons-react'
import { clockTime, cutAfter, cutBefore, filmLength, momentAt, scaleFrom, scenesOf, timeOf, zoomFrom } from '@/lib/mockup'
import css from './studio.module.css'
import { IconSettings, IconToStart } from './icons'
import { useClock, useClockHandle } from './player'
import { HistoryButtons, ShortcutsButton } from './Shortcuts'
import { Divider, IconButton, Pill, Popover, cx, usePopover } from './ui'
import type { TimelineView } from './useFilm'
import { useStudio } from './useStudio'

/** Plays the film, or stops it where it is. */
export function useTogglePlay() {
  const { pause, selectText } = useStudio()
  const clock = useClockHandle()
  return () => {
    if (clock.get().playing) return pause()
    selectText(null)
    clock.play()
  }
}

function Choice({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={active} onClick={onClick} className={cx('h-[60px] grid place-content-center justify-items-center gap-1.5 rounded-[10px] text-[13px] transition-colors', active ? 'bg-[var(--active)] text-[var(--ink)]' : 'text-[var(--ink-2)] hover:bg-[var(--over)] hover:text-[var(--ink)]')}>
      {icon}
      {label}
    </button>
  )
}

function Options() {
  const { timeline, setTimeline } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const set = (patch: Partial<TimelineView>) => () => setTimeline(patch)
  const heading = 'mb-1.5 text-[14px] text-[var(--ink-2)]'
  return (
    <>
      <Pill>
        <IconButton ref={ref} title="Opciones de la línea de tiempo" active={open} onClick={toggle}>
          <IconSettings size={18} />
        </IconButton>
      </Pill>
      <Popover open={open} onClose={close} anchor={ref} side="top" align="start" width={238} title="Opciones de la línea de tiempo" bare>
        <div className="p-3 grid gap-3">
          <h2 className="px-0.5 text-[14px]">Línea de tiempo</h2>
          <section>
            <h3 className={heading}>Vista</h3>
            <div role="radiogroup" aria-label="Vista" className="grid grid-cols-2 gap-1">
              <Choice icon={<IconStack2 size={18} />} label="Normal" active={!timeline.compact} onClick={set({ compact: false })} />
              <Choice icon={<IconStackFront size={18} />} label="Compacta" active={timeline.compact} onClick={set({ compact: true })} />
            </div>
          </section>
          <Divider />
          <section>
            <h3 className={heading}>Añadir bloques</h3>
            <div role="radiogroup" aria-label="Añadir bloques" className="grid grid-cols-2 gap-1">
              <Choice icon={<IconHandClick size={18} />} label="Con el ratón" active={!timeline.careful} onClick={set({ careful: false })} />
              <Choice icon={<IconAlt size={18} />} label="Alt + ratón" active={timeline.careful} onClick={set({ careful: true })} />
            </div>
          </section>
        </div>
      </Popover>
    </>
  )
}

/** How close the timeline is seen. Double click goes back to a second in 125 px. */
function Zoom() {
  const { timeline, setTimeline } = useStudio()
  const zoom = Math.round(zoomFrom(timeline.scale))
  return (
    <Pill className={cx(css.slider, '@max-[612px]:hidden')}>
      <span className="relative block w-[132px] h-8" onDoubleClick={() => setTimeline({ scale: 125 })}>
        <span aria-hidden className="absolute inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-white/[0.09]" />
        <span aria-hidden className="absolute top-1/2 h-[18px] w-7 -translate-y-1/2 rounded-[4px] bg-[#3a3a3a] shadow-[inset_0_0.5px_0_rgba(255,255,255,0.16)]" style={{ left: `calc(6px + ${zoom / 100} * (100% - 40px))` }} />
        <input type="range" className={css.range} min={0} max={100} value={zoom} aria-label="Zoom de la línea de tiempo" onChange={(e) => setTimeline({ scale: scaleFrom(Number(e.target.value)) })} />
      </span>
    </Pill>
  )
}

function Player() {
  const { doc, seek } = useStudio()
  const clock = useClockHandle()
  const toggle = useTogglePlay()
  const playing = useClock((state) => state.playing)
  const scenes = useMemo(() => scenesOf(doc), [doc])
  // Read once a second, however often the film moves.
  const now = useClock(({ moment }) => clockTime(timeOf(scenes, moment)))
  const jump = (to: (time: number) => number) => () => seek(momentAt(scenes, to(timeOf(scenes, clock.get().moment))))
  return (
    <div className="flex items-center gap-1.5">
      <Pill>
        <IconButton title="Al principio" onClick={jump(() => 0)} className="@max-[480px]:hidden">
          <IconToStart size={18} />
        </IconButton>
        <IconButton title="Diapositiva anterior (Ctrl+←)" onClick={jump((time) => cutBefore(scenes, time))}>
          <IconPlayerSkipBack size={17} />
        </IconButton>
        <IconButton title="Diapositiva siguiente (Ctrl+→)" onClick={jump((time) => cutAfter(scenes, time))}>
          <IconPlayerSkipForward size={17} />
        </IconButton>
      </Pill>
      <Pill>
        <IconButton title={playing ? 'Parar (Espacio)' : 'Reproducir (Espacio)'} onClick={toggle} className="w-20 @max-[480px]:w-14">
          {playing ? <IconPlayerPauseFilled size={19} /> : <IconPlayerPlayFilled size={19} />}
        </IconButton>
      </Pill>
      <span className="ml-1.5 text-[14px] tabular-nums @min-[480px]:min-w-[86px]" role="timer" aria-live="off">
        {now} <span className="text-[var(--ink-3)] @max-[480px]:hidden">/ {clockTime(filmLength(doc))}</span>
      </span>
    </div>
  )
}

export function Transport() {
  return (
    // What does not fit under the canvas goes, whatever the window measures: the columns take their part of it.
    <div className="@container absolute inset-x-[11px] bottom-[11px] z-20">
      {/* Three columns of which the ones at the sides are alike, so that the player is always in the middle. */}
      <div className="h-10 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex gap-1.5">
          <Options />
          <Zoom />
        </div>
        <Player />
        <div className="flex justify-end gap-1.5">
          <HistoryButtons />
          <Pill className="@max-[480px]:hidden">
            <ShortcutsButton side="top" />
          </Pill>
        </div>
      </div>
    </div>
  )
}
