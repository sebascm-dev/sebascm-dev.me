'use client'

// The mockup studio: a full-window editor modelled on shots.so. This file is
// the frame — columns, tabs, shortcuts and drops; each region has its own file.

import { useCallback, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { IconDevices } from '@tabler/icons-react'
import { useSidebar } from '@/components/admin/Sidebar'
import css from './studio.module.css'
import { AnimatePanel, ModeSwitch, SeveralPicked } from './AnimatePanel'
import { AddSlideDialog } from './BottomBar'
import { FilmDialog } from './FilmDialog'
import { studioFontVariables } from './fonts'
import { StudioHeader } from './Header'
import { IconNote, IconSlideNumber } from './icons'
import { MockupPanel } from './MockupPanel'
import { NewSheet } from './NewSheet'
import { Library } from './Library'
import { Presentation } from './Presentation'
import { RightColumn } from './RightColumn'
import { SlidePanel } from './SlidePanel'
import { SoundPanel } from './SoundPanel'
import { Stage } from './Stage'
import { TextPanel } from './TextPanel'
import { Timeline } from './Timeline'
import { PortalContext, cx } from './ui'
import { useFilmExport } from './useFilmExport'
import { useKeyboard } from './useKeyboard'
import type { SeenTab } from './usePanels'
import { StudioProvider, useStudio } from './useStudio'

const TABS: { id: SeenTab; label: string; color: string }[] = [
  { id: 'slide', label: 'Diapositiva', color: 'var(--slide)' },
  { id: 'mockup', label: 'Mockup', color: 'var(--mockup)' },
  { id: 'text', label: 'Texto', color: 'var(--text)' },
]

function TabIcon({ id, slide }: { id: SeenTab; slide: number }) {
  if (id === 'slide') return <IconSlideNumber value={slide} size={22} />
  if (id === 'mockup') return <IconDevices size={22} />
  return <span className="h-[22px] grid place-items-center text-[17px] leading-none font-normal">Aa</span>
}

const BAR = 'h-[52px] rounded-[12px] bg-[var(--control)]'

/** Goes from what is seen of a film to what is heard in it, and back. */
const Across = ({ name, onClick, children }: { name: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" title={name} aria-label={name} onClick={onClick} className={cx(css.edge, BAR, 'w-[52px] shrink-0 grid place-items-center transition-colors hover:bg-[var(--over)] active:scale-95')}>
    {children}
  </button>
)

function Tabs() {
  const { doc, slide, tab, seenTab, setTab } = useStudio()
  const number = doc.slides.findIndex((s) => s.id === slide.id) + 1
  if (tab === 'sound') {
    const { label, color } = TABS.find(({ id }) => id === seenTab)!
    return (
      <div className="shrink-0 mx-1.5 flex gap-1.5">
        <Across name={`Volver a ${label}`} onClick={() => setTab(seenTab)}>
          <span style={{ color }}>
            <TabIcon id={seenTab} slide={number} />
          </span>
        </Across>
        <h2 className={cx(css.edge, BAR, 'flex-1 pl-2.5 flex items-center gap-2')}>
          <IconNote size={22} className="text-[var(--sound)]" />
          <span className="text-[14px] leading-[17px]">
            <span className="block text-[11px] leading-[15px] text-[var(--ink-2)]">Vídeo</span>
            Audio
          </span>
        </h2>
      </div>
    )
  }
  return (
    <div className="shrink-0 mx-1.5 flex gap-1.5">
      <div role="tablist" aria-label="Qué editas" className={cx(css.edge, BAR, 'flex-1 min-w-0 p-0.5 flex')}>
        {TABS.map(({ id, label, color }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              // Beside another button there is only room for each one to take what its name needs.
              className={cx('relative grid place-content-center justify-items-center gap-0.5 rounded-[10px] text-[11px] transition-colors', doc.animated ? 'flex-auto' : 'flex-1', active ? 'text-[var(--ink)]' : 'text-[var(--ink-3)] hover:text-[var(--ink-2)]')}
            >
              <span className="relative transition-colors" style={{ color: active ? color : undefined }}>
                <TabIcon id={id} slide={number} />
              </span>
              <span className="relative">{label}</span>
            </button>
          )
        })}
      </div>
      {doc.animated && (
        <Across name="Música y efectos (A)" onClick={() => setTab('sound')}>
          <IconNote size={22} className="text-[var(--sound)]" />
        </Across>
      )}
    </div>
  )
}

function Workspace() {
  const { doc, tab, mode, track, picks, loadFiles } = useStudio()
  const [starting, setStarting] = useState(false)
  const [adding, setAdding] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [focused, setFocused] = useState(false)
  const [dropping, setDropping] = useState(false)
  const closeNew = useCallback(() => setStarting(false), [])
  const openAdd = useCallback(() => setAdding(true), [])
  const closeAdd = useCallback(() => setAdding(false), [])
  const film = useFilmExport()
  const making = film.order !== null

  const toggleFocus = useCallback(() => setFocused((f) => !f), [])
  useKeyboard({ asleep: starting || adding || making, presenting, setPresenting, addSlide: openAdd, exportFilm: film.start, toggleFocus })

  const column = 'min-h-0 flex flex-col gap-1.5'
  return (
    <>
      {/* As one, so that the header also takes what is dropped on it. */}
      <div
        className={cx('contents', starting && css.aside)}
        inert={starting || making}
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
          loadFiles(Array.from(e.dataTransfer.files))
        }}
      >
        {!focused && <StudioHeader film={film} onNew={() => setStarting(true)} onPreview={() => setPresenting(true)} />}
        <div className={css.desk}>
          {!focused && (
            <aside data-column className={cx(css.panel, css.edge, column, 'pt-1.5')} aria-label="Ajustes">
              <Tabs />
              <ModeSwitch />
              <div key={`${tab}-${tab === 'sound' ? track : mode}`} role="tabpanel" className={cx(css.scroll, 'min-h-0 flex-1 px-[10px] pt-1.5', doc.animated ? 'pb-16 max-[980px]:pb-8' : 'pb-8')}>
                {picks.length > 1 ? <SeveralPicked /> : tab === 'sound' ? <SoundPanel /> : mode === 'animate' ? <AnimatePanel /> : tab === 'slide' ? <SlidePanel /> : tab === 'mockup' ? <MockupPanel /> : <TextPanel />}
              </div>
            </aside>
          )}

          <Stage onAddSlide={openAdd} covered={presenting} />
          {!focused && <Library />}

          {!focused && (
            <aside data-column className={cx(css.panel, css.edge, css.right, column)} aria-label="Composición y exportación">
              <div className="relative min-h-0 flex-1 px-[10px] flex flex-col">
                <RightColumn />
              </div>
            </aside>
          )}

          {doc.animated && <Timeline onAdd={openAdd} />}

          {dropping && <div className="fixed inset-0 left-[var(--beside)] top-[var(--top)] z-[65] m-1.5 rounded-[12px] border-2 border-dashed border-white/70 bg-black/20 pointer-events-none" />}
          <AddSlideDialog open={adding} onClose={closeAdd} />
          <FilmDialog order={film.order} onClose={film.close} />
          <AnimatePresence>{presenting && <Presentation onClose={() => setPresenting(false)} />}</AnimatePresence>
        </div>
      </div>
      <NewSheet open={starting} onClose={closeNew} />
    </>
  )
}

export function MockupEditor() {
  // The studio covers the admin panel, all but its sidebar when that is in
  // sight. Mounted on <body>, no ancestor's transform or overflow can clip it.
  const beside = useSidebar()?.open
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  return createPortal(
    <MotionConfig reducedMotion="user">
      <div ref={setRoot} data-beside={beside || undefined} className={cx(studioFontVariables, css.root)}>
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
