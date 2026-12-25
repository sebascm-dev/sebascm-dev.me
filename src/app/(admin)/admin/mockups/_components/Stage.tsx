'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import css from './studio.module.css'
import { BottomBar } from './BottomBar'
import { CanvasControls } from './CanvasControls'
import { SpacingGuides, TextOutline } from './CanvasGuides'
import { LiveCanvas } from './LiveCanvas'
import type { CanvasHandlers } from './MockupCanvas'
import { EASE } from './motion'
import { useClock, useClockHandle } from './player'
import { HistoryButtons, ShortcutsButton } from './Shortcuts'
import { focusLine } from './TextView'
import { Transport } from './Transport'
import { Pill, SCREEN_FILES, cx, useFilesPicker } from './ui'
import { useCanvasGestures } from './useCanvasGestures'
import { useStudio } from './useStudio'

// A 10×10 grid with a slightly stronger centre cross, drawn while dragging.
const DRAG_GRID =
  'linear-gradient(to right, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 50% 0 / 100% 100% no-repeat, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 0 50% / 100% 100% no-repeat, ' +
  'linear-gradient(to right, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 10% 100%, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 100% 10%'

/** Pixels of the screen that the largest canvas takes in the light mode. */
const LIGHT_AREA = 1_440_000

/** Largest canvas with the given proportions that fits its box. */
export function useFittedWidth(aspect: number) {
  const { light } = useStudio()
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const width = Math.floor(Math.min(box.width, box.height * aspect, light ? Math.sqrt(LIGHT_AREA * aspect) / window.devicePixelRatio : Infinity))
  // Centred on whole pixels: half of one is enough to soften every line of it.
  const centred = { marginLeft: Math.round((box.width - width) / 2), marginTop: Math.round((box.height - width / aspect) / 2) }
  return { ref, width, centred }
}

/** @param covered Something is over it: there is no use in going after the film. */
export function Stage({ onAddSlide, covered }: { onAddSlide: () => void; covered: boolean }) {
  const { doc, slide, state, dragMode, wheel, canvasRef, tab, setTab, pick, pause, activeSlot, setActiveSlot, loadScreenshots, captures, setLibraryOpen, updateText, selectedTextId, selectText, setTextRange, textRangeRef, setTextOverflow, loadFiles } = useStudio()
  const clock = useClockHandle()
  /** Whether the canvas shows what is being edited, rather than the film going by. */
  const still = useClock(({ playing, peek }) => !playing && !peek)
  const { ref: boxRef, width, centred } = useFittedWidth(state.width / state.height)
  const height = (width * state.height) / state.width
  /** The mockup is being placed, and the canvas says how. */
  const placing = tab === 'mockup' && state.hasMockup && !state.hideMockup && still
  const [asked, setHelping] = useState(false)
  const helping = asked && placing
  /** Device the file dialog will fill. */
  const target = useRef(0)
  const picker = useFilesPicker((files) => loadScreenshots(files, target.current), { accept: SCREEN_FILES })
  const stocked = captures.length > 0
  const { held } = slide.animation

  const handlers = useMemo<CanvasHandlers>(
    () => ({
      onDropSlot: (slot, files) => loadFiles(files, slot),
      source: stocked ? 'Abre la biblioteca' : 'Abre un archivo',
      onTextChange: (id, change) => updateText(id, change),
      onTextSelect: (id, moving) => {
        const select = () => {
          if (doc.animated) pick({ slideId: slide.id, kind: 'text', id: held ?? 'clip-first' })
          else setTab('text')
          selectText(id)
        }
        if (!moving) return select()
        // The line stops where it is to be written, and only then can the caret go there.
        flushSync(select)
        const end = state.texts.find((t) => t.id === id)?.content.length ?? 0
        focusLine(canvasRef.current, { id, from: end, to: end })
      },
      onTextRange: setTextRange,
      onTextOverflow: setTextOverflow,
      range: textRangeRef,
      selectedTextId,
    }),
    [loadFiles, stocked, updateText, selectText, setTextRange, setTextOverflow, textRangeRef, setTab, selectedTextId, pick, doc.animated, slide.id, held, state.texts, canvasRef],
  )

  /**
   * A click (not a drag) on a device chooses it and changes its screenshot: for
   * one of the library or, while there is nothing in it, for that of a file.
   */
  const handleTap = (x: number, y: number) => {
    // Pointer capture retargets the event to the wrapper, so the device under
    // the pointer is looked up by position.
    const device = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]')
    if (!device || helping) return
    const slot = Number(device.dataset.slot)
    setActiveSlot(slot)
    setTab('mockup')
    target.current = slot
    if (stocked) setLibraryOpen(true)
    else picker.open()
  }

  const { busy, canvas } = useCanvasGestures(boxRef, { width, height, wheel: placing && wheel, onTap: handleTap })

  return (
    // Raised by hand: on narrow windows the stage has an order of its own.
    <main className={cx(css.stage, 'relative min-w-0 min-h-0 flex flex-col items-center')} style={helping ? { zIndex: 45 } : undefined}>
      {picker.input}
      {!doc.animated && (
        <div className="absolute right-1.5 top-1.5 z-20 flex gap-2">
          <HistoryButtons />
          <Pill>
            <ShortcutsButton />
          </Pill>
        </div>
      )}

      <AnimatePresence>
        {helping && <motion.div aria-hidden className="fixed inset-0 z-[25] bg-black/75" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={EASE} onClick={() => setHelping(false)} />}
      </AnimatePresence>

      <div className={cx('w-full flex-1 min-h-0 px-3', doc.animated ? 'pt-[11px] pb-16' : 'pt-[54px] pb-[88px]')}>
        <div ref={boxRef} className="w-full h-full grid place-items-start">
          {width > 0 && (
            <div
              style={centred}
              className={cx(
                'relative rounded-[14px] overflow-clip touch-none transition-shadow',
                still && 'cursor-grab active:cursor-grabbing',
                // A white line around the canvas while the wheel works on it.
                placing && wheel ? 'shadow-[0_0_0_1px_#0d0d0d,0_0_0_2px_#f0f0f0]' : 'shadow-[0_0_0_1px_rgba(240,240,240,0.06)]',
                helping && 'z-30',
                state.backgroundId === 'transparent' && css.checker,
              )}
              // While the film is on, a press on it only stops it.
              onPointerDownCapture={(e) => {
                if (!clock.get().playing) return
                e.stopPropagation()
                pause()
              }}
              {...canvas}
              data-active-slot={activeSlot}
              data-busy={busy || undefined}
            >
              {!(covered && doc.animated) && <LiveCanvas width={width} handlers={handlers} />}
              {busy && dragMode === 'zoom' && <div className="absolute inset-0 pointer-events-none mix-blend-difference" style={{ background: DRAG_GRID }} />}
              {still && <TextOutline width={width} height={height} />}
              {still && <SpacingGuides width={width} height={height} />}
              {placing && <CanvasControls width={width} helping={helping} onHelp={setHelping} />}
            </div>
          )}
        </div>
      </div>

      {doc.animated ? (
        <Transport />
      ) : (
        <div className="absolute inset-x-3 bottom-3 z-20 flex justify-center pointer-events-none [&>*]:pointer-events-auto">
          <BottomBar onAdd={onAddSlide} />
        </div>
      )}
    </main>
  )
}
