'use client'

// The mockup studio: a full-window editor modelled on shots.so. This file is
// the frame — columns, tabs, shortcuts and drops; each region has its own file.

import { useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { IconDevices } from '@tabler/icons-react'
import css from './studio.module.css'
import { AnimatePanel, ModeSwitch, SeveralPicked } from './AnimatePanel'
import { AddSlideDialog } from './BottomBar'
import { studioFontVariables } from './fonts'
import { LeftHeader, RightHeader } from './Header'
import { IconSlideNumber } from './icons'
import { MockupPanel } from './MockupPanel'
import { Library } from './Library'
import { Presentation } from './Presentation'
import { RightColumn } from './RightColumn'
import { SlidePanel } from './SlidePanel'
import { Stage } from './Stage'
import { TextPanel } from './TextPanel'
import { Timeline } from './Timeline'
import { PortalContext, cx } from './ui'
import { useKeyboard } from './useKeyboard'
import type { Tab } from './usePanels'
import { StudioProvider, useStudio } from './useStudio'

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

function Workspace() {
  const { doc, tab, mode, picks, loadScreenshots } = useStudio()
  const [adding, setAdding] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dropping, setDropping] = useState(false)
  const openAdd = useCallback(() => setAdding(true), [])
  const closeAdd = useCallback(() => setAdding(false), [])

  const toggleFocus = useCallback(() => setFocused((f) => !f), [])
  useKeyboard({ asleep: adding, presenting, setPresenting, addSlide: openAdd, toggleFocus })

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
          <ModeSwitch />
          <div key={`${tab}-${mode}`} role="tabpanel" className={cx(css.scroll, 'min-h-0 flex-1 px-[10px] pt-1.5', doc.animated ? 'pb-16 max-[980px]:pb-8' : 'pb-8')}>
            {picks.length > 1 ? <SeveralPicked /> : mode === 'animate' ? <AnimatePanel /> : tab === 'slide' ? <SlidePanel /> : tab === 'mockup' ? <MockupPanel /> : <TextPanel />}
          </div>
        </aside>
      )}

      <Stage onAddSlide={openAdd} covered={presenting} />
      {!focused && <Library />}

      {!focused && (
        <aside data-column className={cx(css.panel, css.edge, css.right, column)} aria-label="Composición y exportación">
          <RightHeader onPreview={() => setPresenting(true)} />
          <div className="relative min-h-0 flex-1 px-[10px] flex flex-col">
            <RightColumn />
          </div>
        </aside>
      )}

      {doc.animated && <Timeline onAdd={openAdd} />}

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
