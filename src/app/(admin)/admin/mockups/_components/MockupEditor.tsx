'use client'

// The mockup studio: a full-window editor modelled on shots.so. This file is
// the frame — columns, tabs, shortcuts and drops; each region has its own file.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { IconChevronLeft, IconChevronRight, IconDevices, IconX } from '@tabler/icons-react'
import { duplicateSlide, type StudioDoc } from '@/lib/mockup'
import css from './studio.module.css'
import { AddSlideDialog } from './BottomBar'
import { studioFontVariables } from './fonts'
import { LeftHeader, RightHeader } from './Header'
import { IconSlideNumber } from './icons'
import { MockupCanvas } from './MockupCanvas'
import { MockupPanel } from './MockupPanel'
import { Library } from './Library'
import { EASE } from './motion'
import { RightColumn } from './RightColumn'
import { SlidePanel } from './SlidePanel'
import { Stage, useFittedWidth } from './Stage'
import { TextPanel } from './TextPanel'
import { PortalContext, cx } from './ui'
import { StudioProvider, useStudio, type Tab } from './useStudio'

const TABS: { id: Tab; label: string; color: string }[] = [
  { id: 'slide', label: 'Diapositiva', color: 'var(--slide)' },
  { id: 'mockup', label: 'Mockup', color: 'var(--mockup)' },
  { id: 'text', label: 'Texto', color: 'var(--text)' },
]

function TabIcon({ id, slide }: { id: Tab; slide: number }) {
  if (id === 'slide') return <IconSlideNumber value={slide} size={21} />
  if (id === 'mockup') return <IconDevices size={21} />
  return <span className="h-[21px] grid place-items-center text-[17px] leading-none font-normal">Aa</span>
}

function Tabs() {
  const { doc, slide, tab, setTab } = useStudio()
  const number = doc.slides.findIndex((s) => s.id === slide.id) + 1
  return (
    <div role="tablist" aria-label="Qué editas" className={cx(css.edge, 'shrink-0 mx-1.5 h-[52px] p-0.5 flex rounded-[26px] bg-[var(--control)]')}>
      {TABS.map(({ id, label, color }) => {
        const active = tab === id
        return (
          <button key={id} type="button" role="tab" aria-selected={active} onClick={() => setTab(id)} className={cx('relative flex-1 grid place-content-center justify-items-center gap-0.5 rounded-[24px] text-[11px] transition-colors', active ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink-2)]')}>
            <span className="relative transition-colors" style={{ color: active ? color : undefined }}>
              <TabIcon id={id} slide={number} />
            </span>
            <span className="relative">{label}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Slides alone on a black screen, to judge the result. */
function Presentation({ onClose }: { onClose: () => void }) {
  const { doc, slide, goToSlide } = useStudio()
  const { ref, width } = useFittedWidth(slide.state.width / slide.state.height)
  const index = doc.slides.findIndex((s) => s.id === slide.id)
  const button = 'size-10 grid place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-25'
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Vista previa" className="fixed inset-0 z-[80] flex flex-col bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={EASE}>
      <div ref={ref} className="flex-1 min-h-0 m-6 mb-3 grid place-items-center" onClick={onClose}>
        {width > 0 && (
          <div className="rounded-[10px] overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <MockupCanvas slide={slide} width={width} empty="blank" />
          </div>
        )}
      </div>
      <div className="shrink-0 pb-5 flex items-center justify-center gap-3 text-[13px] tabular-nums">
        <button type="button" className={button} aria-label="Diapositiva anterior" disabled={index === 0} onClick={() => goToSlide(doc.slides[index - 1].id)}>
          <IconChevronLeft size={18} />
        </button>
        {index + 1} / {doc.slides.length}
        <button type="button" className={button} aria-label="Diapositiva siguiente" disabled={index === doc.slides.length - 1} onClick={() => goToSlide(doc.slides[index + 1].id)}>
          <IconChevronRight size={18} />
        </button>
        <button type="button" className={button} aria-label="Cerrar la vista previa" onClick={onClose}>
          <IconX size={18} />
        </button>
      </div>
    </motion.div>
  )
}

/** True when the key event comes from a field that should keep its own keys. */
function isTyping(event: Event): boolean {
  const target = event.target as HTMLElement | null
  if (!target) return false
  if (target instanceof HTMLInputElement) return target.type !== 'range' && target.type !== 'file'
  return target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName)
}

const step = (doc: StudioDoc, by: number) => doc.slides[doc.slides.findIndex((s) => s.id === doc.activeId) + by]?.id

function Workspace() {
  const studio = useStudio()
  const { tab, loadScreenshots } = studio
  const [adding, setAdding] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dropping, setDropping] = useState(false)
  const openAdd = useCallback(() => setAdding(true), [])
  const closeAdd = useCallback(() => setAdding(false), [])

  // Pasting straight from the clipboard is how a screenshot usually arrives.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
      if (files.length === 0) return
      event.preventDefault()
      loadScreenshots(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [loadScreenshots])

  /** Whether the focus is being moved with the keyboard rather than with clicks. */
  const tabbing = useRef(false)
  useEffect(() => {
    const onPointerDown = () => {
      tabbing.current = false
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  // Keyboard shortcuts — the same list the ⌘ button shows.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') tabbing.current = true
      if (isTyping(event)) return
      const mod = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const { doc } = studio
      const go = (by: number) => {
        const id = step(doc, by)
        if (id) studio.goToSlide(id)
      }

      if (presenting) {
        if (key === 'escape' || key === 'f' || (mod && key === 'p')) setPresenting(false)
        else if (key === 'arrowleft') go(-1)
        else if (key === 'arrowright') go(1)
        else return
        event.preventDefault()
        return
      }
      // An open dialog keeps the keyboard for itself.
      if (adding) return

      const combo = `${mod ? 'mod+' : ''}${event.shiftKey ? 'shift+' : ''}${key}`
      const onSlider = event.target instanceof HTMLInputElement
      // Enter presses a button reached with the keyboard, and tidies up otherwise.
      const pressing = tabbing.current && event.target instanceof Element && event.target.closest('button, a')
      const actions: Record<string, () => void> = {
        'mod+z': studio.undo,
        'mod+shift+z': studio.redo,
        'mod+y': studio.redo,
        'mod+e': () => void studio.download([studio.slide]),
        'mod+shift+c': () => void studio.copy(),
        'mod+d': () => studio.changeDoc((d) => duplicateSlide(d, d.activeId)),
        'mod+\\': () => setFocused((f) => !f),
        n: openAdd,
        s: () => studio.setTab('slide'),
        m: () => studio.setTab('mockup'),
        t: () => studio.setTab('text'),
        z: () => studio.setDragMode(studio.dragMode === 'zoom' ? 'tilt' : 'zoom'),
        f: () => setPresenting(true),
        'mod+p': () => setPresenting(true),
        ...(pressing || studio.tab !== 'mockup' ? null : { enter: studio.tidy }),
        // On a slider the arrows move the slider.
        ...(onSlider ? null : { arrowleft: () => go(-1), arrowright: () => go(1) }),
      }
      const action = event.altKey ? undefined : actions[combo]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [studio, presenting, adding, openAdd])

  const column = 'min-h-0 flex flex-col gap-1.5'
  return (
    <div
      className="contents"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false)
      }}
      // Capturing, so the frame goes away even when a device takes the drop.
      onDropCapture={() => setDropping(false)}
      onDrop={(e) => {
        e.preventDefault()
        loadScreenshots(Array.from(e.dataTransfer.files))
      }}
    >
      {!focused && (
        <aside data-column className={cx(css.panel, css.edge, column)} aria-label="Ajustes">
          <LeftHeader />
          <Tabs />
          <div key={tab} role="tabpanel" className={cx(css.scroll, 'min-h-0 flex-1 px-[10px] pt-1.5 pb-8')}>
            {tab === 'slide' ? <SlidePanel /> : tab === 'mockup' ? <MockupPanel /> : <TextPanel />}
          </div>
        </aside>
      )}

      <Stage onAddSlide={openAdd} />
      {!focused && <Library />}

      {!focused && (
        <aside data-column className={cx(css.panel, css.edge, css.right, column)} aria-label="Composición y exportación">
          <RightHeader onPreview={() => setPresenting(true)} />
          <div className="relative min-h-0 flex-1 px-[10px] flex flex-col">
            <RightColumn />
          </div>
        </aside>
      )}

      {dropping && <div className="fixed inset-0 z-[65] m-1.5 rounded-[20px] border-2 border-dashed border-white/70 bg-black/20 pointer-events-none" />}
      <AddSlideDialog open={adding} onClose={closeAdd} />
      <AnimatePresence>{presenting && <Presentation onClose={() => setPresenting(false)} />}</AnimatePresence>
    </div>
  )
}

export function MockupEditor() {
  // The studio covers the whole admin panel. Mounted on <body>, no ancestor's
  // transform or overflow can clip it.
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  return createPortal(
    <MotionConfig reducedMotion="user">
      <div ref={setRoot} className={cx(studioFontVariables, css.root)}>
        <PortalContext.Provider value={root}>
          <StudioProvider host={root}>
            <Workspace />
          </StudioProvider>
        </PortalContext.Provider>
      </div>
    </MotionConfig>,
    document.body,
  )
}
