'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { IconArrowBackUp, IconArrowForwardUp, IconCommand } from '@tabler/icons-react'
import { applyDrag, isTap, type MockupState } from '@/lib/mockup'
import css from './studio.module.css'
import { BottomBar } from './BottomBar'
import { MockupCanvas, type CanvasHandlers } from './MockupCanvas'
import { IconButton, Pill, Popover, cx, useFilesPicker, usePopover } from './ui'
import { useStudio } from './useStudio'

// A 10×10 grid with a slightly stronger centre cross, drawn while dragging.
const DRAG_GRID =
  'linear-gradient(to right, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 50% 0 / 100% 100% no-repeat, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 0 50% / 100% 100% no-repeat, ' +
  'linear-gradient(to right, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 10% 100%, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 100% 10%'

type Gesture = {
  x: number
  y: number
  start: Pick<MockupState, 'offsetX' | 'offsetY' | 'rotateX' | 'rotateY'>
  size: { width: number; height: number }
  /** Becomes true once the pointer travels past the tap tolerance. */
  moved: boolean
}

export const SHORTCUTS: [keys: string, action: string][] = [
  ['Ctrl V', 'Pegar una captura'],
  ['N', 'Nueva diapositiva'],
  ['Ctrl D', 'Duplicar la diapositiva'],
  ['← →', 'Cambiar de diapositiva'],
  ['S  M  T', 'Diapositiva, Mockup o Texto'],
  ['Z', 'Alternar zoom e inclinación'],
  ['Ctrl Z', 'Deshacer'],
  ['Ctrl ⇧ Z', 'Rehacer'],
  ['Ctrl E', 'Descargar'],
  ['Ctrl ⇧ C', 'Copiar la imagen'],
  ['Ctrl \\', 'Ocultar los paneles'],
  ['F', 'Vista previa'],
  ['⇧ al arrastrar', 'Más precisión'],
]

function ShortcutsButton() {
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <IconButton ref={ref} title="Atajos de teclado" active={open} onClick={toggle}>
        <IconCommand size={16} />
      </IconButton>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" width={286} title="Atajos" align="end">
        <dl className="grid gap-1 text-[12px]">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="h-7 flex items-center justify-between">
              <dt className="text-[var(--ink-2)]">{action}</dt>
              <dd>
                <kbd className="px-2 py-1 rounded-[7px] bg-[#2c2c2c] font-[inherit] text-[11px] whitespace-pre">{keys}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Popover>
    </>
  )
}

/** Largest canvas with the given proportions that fits its box. */
export function useFittedWidth(aspect: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setBox({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, width: Math.floor(Math.min(box.width, box.height * aspect)) }
}

export function Stage({ onAddSlide }: { onAddSlide: () => void }) {
  const { slide, state, update, dragMode, activeSlot, setActiveSlot, loadScreenshots, captures, setLibraryOpen, updateText, selectedTextId, selectText, setTextRange, textRangeRef, setTextOverflow, setTab, undo, redo, canUndo, canRedo } = useStudio()
  const { ref: boxRef, width } = useFittedWidth(state.width / state.height)
  const [dragging, setDragging] = useState(false)
  const gesture = useRef<Gesture | null>(null)
  /** Device the file dialog will fill. */
  const target = useRef(0)
  const picker = useFilesPicker((files) => loadScreenshots(files, target.current))

  const handlers = useMemo<CanvasHandlers>(
    () => ({
      onDropSlot: (slot, files) => loadScreenshots(files, slot),
      onTextChange: (id, change) => updateText(id, change),
      onTextSelect: (id) => {
        setTab('text')
        selectText(id)
      },
      onTextRange: setTextRange,
      onTextOverflow: setTextOverflow,
      range: textRangeRef,
      selectedTextId,
    }),
    [loadScreenshots, updateText, selectText, setTextRange, setTextOverflow, textRangeRef, setTab, selectedTextId],
  )

  /**
   * A click (not a drag) on the canvas. It chooses a device, and the one that
   * was already chosen, or is empty, gets another screenshot: from the library
   * or, while there is nothing in it, from a file.
   */
  const handleTap = (x: number, y: number) => {
    // Pointer capture retargets the event to the wrapper, so the device under
    // the pointer is looked up by position.
    const device = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]')
    if (!device) return
    const slot = Number(device.dataset.slot)
    setActiveSlot(slot)
    setTab('mockup')
    if (slide.media[slot].image && slot !== activeSlot) return
    target.current = slot
    if (captures.length > 0) setLibraryOpen(true)
    else picker.open()
  }

  const endGesture = () => {
    gesture.current = null
    setDragging(false)
  }

  return (
    <main className={cx(css.stage, 'relative min-w-0 min-h-0 flex flex-col items-center')}>
      {picker.input}
      <div className="absolute right-2 top-2 z-20">
        <Pill>
          <IconButton title="Deshacer (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
            <IconArrowBackUp size={17} />
          </IconButton>
          <IconButton title="Rehacer (Ctrl+Mayús+Z)" disabled={!canRedo} onClick={redo}>
            <IconArrowForwardUp size={17} />
          </IconButton>
          <ShortcutsButton />
        </Pill>
      </div>

      <div className="w-full flex-1 min-h-0 px-3 pt-[54px] pb-[88px]">
        <div ref={boxRef} className="w-full h-full grid place-items-center">
          {width > 0 && (
            <div
              className={cx('relative rounded-[14px] overflow-clip shadow-[0_0_0_1px_rgba(240,240,240,0.06)] touch-none cursor-grab active:cursor-grabbing', state.backgroundId === 'transparent' && css.checker)}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                // Lets go of a text being edited, which a captured pointer would not.
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
                e.currentTarget.setPointerCapture(e.pointerId)
                const { offsetX, offsetY, rotateX, rotateY } = state
                gesture.current = {
                  x: e.clientX,
                  y: e.clientY,
                  start: { offsetX, offsetY, rotateX, rotateY },
                  size: { width: e.currentTarget.offsetWidth, height: e.currentTarget.offsetHeight },
                  moved: false,
                }
              }}
              onPointerMove={(e) => {
                const g = gesture.current
                if (!g) return
                const dx = e.clientX - g.x
                const dy = e.clientY - g.y
                if (!g.moved && isTap(dx, dy)) return
                if (!g.moved) {
                  g.moved = true
                  setDragging(true)
                }
                update(applyDrag(dragMode, g.start, dx, dy, g.size, { precision: e.shiftKey }))
              }}
              onPointerUp={(e) => {
                const tapped = gesture.current && !gesture.current.moved
                endGesture()
                if (tapped) handleTap(e.clientX, e.clientY)
              }}
              onPointerCancel={endGesture}
              data-active-slot={activeSlot}
            >
              <MockupCanvas slide={slide} width={width} handlers={handlers} />
              {dragging && dragMode === 'zoom' && <div className="absolute inset-0 pointer-events-none mix-blend-difference" style={{ background: DRAG_GRID }} />}
            </div>
          )}
        </div>
      </div>

      <div className="absolute inset-x-3 bottom-3 z-20 flex justify-center pointer-events-none [&>*]:pointer-events-auto">
        <BottomBar onAdd={onAddSlide} />
      </div>
    </main>
  )
}
