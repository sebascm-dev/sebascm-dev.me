'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { IconArrowBackUp, IconArrowForwardUp, IconCommand } from '@tabler/icons-react'
import css from './studio.module.css'
import { BottomBar } from './BottomBar'
import { CanvasControls } from './CanvasControls'
import { SpacingGuides, TextOutline } from './CanvasGuides'
import { MockupCanvas, type CanvasHandlers } from './MockupCanvas'
import { EASE } from './motion'
import { IconButton, Pill, Popover, cx, useFilesPicker, usePopover } from './ui'
import { useCanvasGestures } from './useCanvasGestures'
import { useStudio } from './useStudio'

// A 10×10 grid with a slightly stronger centre cross, drawn while dragging.
const DRAG_GRID =
  'linear-gradient(to right, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 50% 0 / 100% 100% no-repeat, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.45) 1px, transparent 1px) 0 50% / 100% 100% no-repeat, ' +
  'linear-gradient(to right, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 10% 100%, ' +
  'linear-gradient(to bottom, rgba(255, 255, 255, 0.16) 1px, transparent 1px) 0 0 / 100% 10%'

/** Handled by the editor, except for those of the pointer; see useCanvasGestures. */
const SHORTCUTS: { group: string; keys: [keys: string, action: string][] }[] = [
  {
    group: 'General',
    keys: [
      ['Ctrl V', 'Pegar una captura'],
      ['Ctrl Z', 'Deshacer'],
      ['Ctrl ⇧ Z', 'Rehacer'],
      ['Ctrl P', 'Vista previa'],
      ['Ctrl E', 'Descargar'],
      ['Ctrl ⇧ C', 'Copiar la imagen'],
      ['Ctrl \\', 'Ocultar los paneles'],
    ],
  },
  {
    group: 'Paneles',
    keys: [
      ['S', 'Diapositiva'],
      ['M', 'Mockup'],
      ['T', 'Texto'],
    ],
  },
  {
    group: 'Diapositivas',
    keys: [
      ['N', 'Nueva'],
      ['Ctrl D', 'Duplicar'],
      ['← →', 'Anterior o siguiente'],
    ],
  },
  {
    group: 'Lienzo',
    keys: [
      ['Rueda', 'Mover el mockup'],
      ['Ctrl Rueda', 'Acercar o alejar'],
      ['⇧ Arrastrar', 'Más precisión'],
      ['Z', 'Zoom o inclinación'],
      ['Intro', 'Ordenar'],
    ],
  },
]

function ShortcutsButton() {
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <IconButton ref={ref} title="Atajos de teclado" active={open} onClick={toggle}>
        <IconCommand size={18} />
      </IconButton>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" width={280} title="Atajos" align="end" bare>
        <div className={cx(css.thinScroll, 'max-h-[420px] p-4 grid gap-5')}>
          {SHORTCUTS.map(({ group, keys }) => (
            <section key={group}>
              <h3 className="mb-0.5 text-[14px] text-[var(--ink-2)]">{group}</h3>
              <dl className="text-[14px]">
                {keys.map(([combo, action]) => (
                  <div key={combo} className="h-[37px] flex items-center justify-between border-b border-white/[0.06] last:border-0">
                    <dt>{action}</dt>
                    <dd className="flex gap-[5px]">
                      {combo.split(' ').map((key) => (
                        <kbd key={key} className="h-5 min-w-5 px-[5px] grid place-items-center rounded-[6px] bg-[#f0f0f0] font-[inherit] text-[12px] font-medium leading-none text-black shadow-[0_1.5px_0_#8a8a8a]">
                          {key}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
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
  const width = Math.floor(Math.min(box.width, box.height * aspect))
  // Centred on whole pixels: half of one is enough to soften every line of it.
  const centred = { marginLeft: Math.round((box.width - width) / 2), marginTop: Math.round((box.height - width / aspect) / 2) }
  return { ref, width, centred }
}

export function Stage({ onAddSlide }: { onAddSlide: () => void }) {
  const { slide, state, dragMode, wheel, canvasRef, tab, setTab, activeSlot, setActiveSlot, loadScreenshots, captures, setLibraryOpen, updateText, selectedTextId, selectText, setTextRange, textRangeRef, setTextOverflow, undo, redo, canUndo, canRedo } = useStudio()
  const { ref: boxRef, width, centred } = useFittedWidth(state.width / state.height)
  const height = (width * state.height) / state.width
  /** The mockup is being placed, and the canvas says how. */
  const placing = tab === 'mockup' && state.hasMockup && !state.hideMockup
  const [asked, setHelping] = useState(false)
  const helping = asked && placing
  /** Device the file dialog will fill. */
  const target = useRef(0)
  const picker = useFilesPicker((files) => loadScreenshots(files, target.current))
  const stocked = captures.length > 0

  const handlers = useMemo<CanvasHandlers>(
    () => ({
      onDropSlot: (slot, files) => loadScreenshots(files, slot),
      source: stocked ? 'Abre la biblioteca' : 'Abre un archivo',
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
    [loadScreenshots, stocked, updateText, selectText, setTextRange, setTextOverflow, textRangeRef, setTab, selectedTextId],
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
      <div className="absolute right-1.5 top-1.5 z-20 flex gap-2">
        <Pill>
          <IconButton data-keep-popover title="Deshacer (Ctrl+Z)" disabled={!canUndo} onClick={undo} className="w-[38px]">
            <IconArrowBackUp size={18} />
          </IconButton>
          <IconButton data-keep-popover title="Rehacer (Ctrl+Mayús+Z)" disabled={!canRedo} onClick={redo} className="w-[38px]">
            <IconArrowForwardUp size={18} />
          </IconButton>
        </Pill>
        <Pill>
          <ShortcutsButton />
        </Pill>
      </div>

      <AnimatePresence>
        {helping && <motion.div aria-hidden className="fixed inset-0 z-[25] bg-black/75" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={EASE} onClick={() => setHelping(false)} />}
      </AnimatePresence>

      <div className="w-full flex-1 min-h-0 px-3 pt-[54px] pb-[88px]">
        <div ref={boxRef} className="w-full h-full grid place-items-start">
          {width > 0 && (
            <div
              style={centred}
              className={cx(
                'relative rounded-[14px] overflow-clip touch-none cursor-grab active:cursor-grabbing transition-shadow',
                // A white line around the canvas while the wheel works on it.
                placing && wheel ? 'shadow-[0_0_0_1px_#0d0d0d,0_0_0_2px_#f0f0f0]' : 'shadow-[0_0_0_1px_rgba(240,240,240,0.06)]',
                helping && 'z-30',
                state.backgroundId === 'transparent' && css.checker,
              )}
              {...canvas}
              data-active-slot={activeSlot}
              data-busy={busy || undefined}
            >
              <MockupCanvas ref={canvasRef} slide={slide} width={width} handlers={handlers} />
              {busy && dragMode === 'zoom' && <div className="absolute inset-0 pointer-events-none mix-blend-difference" style={{ background: DRAG_GRID }} />}
              <TextOutline width={width} height={height} />
              <SpacingGuides width={width} height={height} />
              {placing && <CanvasControls width={width} helping={helping} onHelp={setHelping} />}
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
