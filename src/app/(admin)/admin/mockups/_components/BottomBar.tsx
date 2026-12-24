'use client'

import { useContext, useDeferredValue, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, Reorder, motion } from 'framer-motion'
import { IconCopy, IconDots, IconPlus, IconTrash } from '@tabler/icons-react'
import { MAX_SLIDES, TEMPLATES, TEMPLATE_CATEGORIES, applyTemplate, createSlide, duplicateSlide, insertSlide, removeSlide, reorderSlides, slideOfKind, type Slide, type SlideKind } from '@/lib/mockup'
import css from './studio.module.css'
import { MockupCanvas } from './MockupCanvas'
import { popover } from './motion'
import { Preview } from './Preview'
import { SizePicker } from './SizePicker'
import { Dialog, MenuItem, Popover, PortalContext, cx } from './ui'
import { useStudio } from './useStudio'

const THUMB = { width: 59, height: 44 }
/** The slide on the canvas fits inside its ring. */
const RINGED = { width: 50, height: 35 }
/** Largest a slide is shown when the pointer rests on its miniature. */
const PEEK = { width: 236, height: 200 }

/** The slide at a size it can be judged at, over its miniature. */
function Peek({ slide, anchor }: { slide: Slide; anchor: HTMLElement }) {
  const portal = useContext(PortalContext)
  const { width, height } = slide.state
  const scale = Math.min(PEEK.width / width, PEEK.height / height)
  const own = { width: Math.round(width * scale), height: Math.round(height * scale) }
  const at = anchor.getBoundingClientRect()
  const left = Math.max(12, Math.min(window.innerWidth - own.width - 12, at.left + at.width / 2 - own.width / 2))
  if (!portal) return null
  return createPortal(
    <motion.div
      aria-hidden
      variants={popover}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed z-40 overflow-hidden rounded-[18px] bg-[var(--panel)] pointer-events-none shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)]"
      style={{ left, bottom: window.innerHeight - at.top + 17, transformOrigin: 'center bottom' }}
    >
      <Preview slide={slide} {...own} />
    </motion.div>,
    portal,
  )
}

function SlideThumb({ slide, index }: { slide: Slide; index: number }) {
  const { doc, goToSlide, changeDoc } = useStudio()
  const ref = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [peek, setPeek] = useState<HTMLElement | null>(null)
  const active = doc.activeId === slide.id
  const shown = useDeferredValue(slide)
  const name = `Diapositiva ${index + 1}`

  return (
    <Reorder.Item
      value={slide.id}
      as="div"
      className="group relative shrink-0"
      whileDrag={{ scale: 1.08, zIndex: 5 }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setPeek(ref.current)}
      onPointerLeave={() => setPeek(null)}
      onPointerDown={() => setPeek(null)}
    >
      <button
        ref={ref}
        type="button"
        aria-label={name}
        aria-current={active}
        onClick={() => goToSlide(slide.id)}
        onContextMenu={(e) => {
          e.preventDefault()
          setMenu(true)
        }}
        className={cx('grid place-items-center overflow-hidden rounded-[14px] transition-[filter]', active ? 'shadow-[inset_0_0_0_1.5px_#f0f0f0]' : 'hover:brightness-110')}
        style={THUMB}
      >
        <span className={cx('overflow-hidden', active && 'rounded-[9px]')}>
          <Preview slide={shown} {...(active ? RINGED : THUMB)} cover />
        </span>
      </button>
      <button
        type="button"
        title={`Opciones de la diapositiva ${index + 1}`}
        aria-label={`Opciones de la diapositiva ${index + 1}`}
        aria-haspopup="dialog"
        aria-expanded={menu}
        onClick={() => setMenu((m) => !m)}
        className={cx('absolute -right-1.5 -top-1.5 size-6 grid place-items-center rounded-full bg-[#0e0e0e] shadow-[0_0_0_1px_rgba(240,240,240,0.1)] transition-opacity hover:bg-[#2c2c2c] focus-visible:opacity-100 group-hover:opacity-100', menu ? 'opacity-100' : 'opacity-0')}
      >
        <IconDots size={14} />
      </button>
      <AnimatePresence>{peek && !menu && <Peek slide={shown} anchor={peek} />}</AnimatePresence>
      <Popover open={menu} onClose={() => setMenu(false)} anchor={ref} side="top" width={168} title={name} bare>
        <div className="p-1.5">
          <MenuItem disabled={doc.slides.length >= MAX_SLIDES} onClick={() => { setMenu(false); changeDoc((d) => duplicateSlide(d, slide.id)) }}>
            <IconCopy size={15} /> Duplicar
          </MenuItem>
          <MenuItem danger onClick={() => { setMenu(false); changeDoc((d) => removeSlide(d, slide.id)) }}>
            <IconTrash size={15} /> Eliminar
          </MenuItem>
        </div>
      </Popover>
    </Reorder.Item>
  )
}

const KINDS: { id: SlideKind; label: string }[] = [
  { id: 'mockup', label: 'Mockup' },
  { id: 'text', label: 'Texto' },
  { id: 'both', label: 'Mockup + texto' },
]

export function AddSlideDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { slide, state, changeDoc, setTab } = useStudio()
  const add = (next: Slide, tab: 'mockup' | 'text') => {
    changeDoc((d) => insertSlide(d, next))
    setTab(tab)
    onClose()
  }
  // Templates show, and use, the screenshot the user is already working with.
  const withMedia = (next: ReturnType<typeof slideOfKind>): Slide => ({ ...slide, state: next })

  return (
    <Dialog open={open} onClose={onClose} title="Añadir una diapositiva" width={880}>
      <div className="grid grid-cols-3 gap-3">
        {KINDS.map((kind) => (
          <button key={kind.id} type="button" onClick={() => add(createSlide(slideOfKind(kind.id, state)), kind.id === 'mockup' ? 'mockup' : 'text')} className="group rounded-[16px] p-2 bg-[var(--control)] hover:bg-[#141414]">
            <span className="grid place-items-center h-[150px] rounded-[10px] overflow-hidden">
              <KindPreview kind={kind.id} />
            </span>
            <span className="mt-2 mb-1 block text-[13px]">{kind.label}</span>
          </button>
        ))}
      </div>
      {TEMPLATE_CATEGORIES.map((category) => (
        <section key={category.id} className="mt-6">
          <h3 className="mb-2.5 text-[14px] text-[var(--ink-2)]">{category.label}</h3>
          <div className="grid grid-cols-4 gap-3">
            {TEMPLATES.filter((t) => t.category === category.id).map((template) => {
              const next = withMedia(applyTemplate(state, template))
              return (
                <button key={template.id} type="button" title={template.label} aria-label={template.label} onClick={() => add({ ...next, id: createSlide().id, backgroundImage: null, customPalette: null }, 'mockup')} className="rounded-[12px] overflow-hidden bg-[var(--control)] transition-[filter,transform] hover:brightness-110 active:scale-[0.98]">
                  <Preview slide={next} width={199} height={149} />
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </Dialog>
  )
}

function KindPreview({ kind }: { kind: SlideKind }) {
  const { state } = useStudio()
  const [slide] = useState(() => createSlide(slideOfKind(kind, { ...state, width: 1920, height: 1080 })))
  return <MockupCanvas slide={slide} width={266} preview />
}

export function BottomBar({ onAdd }: { onAdd: () => void }) {
  const { doc, changeDoc } = useStudio()
  const ids = doc.slides.map((s) => s.id)
  return (
    <div className={cx(css.edge, 'h-16 max-w-full px-2.5 flex items-center gap-2 rounded-[32px] bg-[var(--control)] shadow-[0_10px_20px_-5px_rgba(0,0,0,0.5)]')}>
      <SizePicker />
      <span aria-hidden className="w-px h-5 shrink-0 bg-white/10" />
      <Reorder.Group
        as="div"
        axis="x"
        values={ids}
        onReorder={(next: string[]) => changeDoc((d) => reorderSlides(d, next), 'reorder')}
        className={cx(css.scroll, 'min-w-0 flex gap-2.5 overflow-x-auto overflow-y-hidden px-0.5 py-1.5 [mask-image:none]')}
      >
        {doc.slides.map((slide, i) => (
          <SlideThumb key={slide.id} slide={slide} index={i} />
        ))}
      </Reorder.Group>
      <button type="button" onClick={onAdd} disabled={doc.slides.length >= MAX_SLIDES} title="Añadir una diapositiva (N)" aria-label="Añadir una diapositiva" className="h-11 w-[59px] shrink-0 grid place-items-center rounded-[14px] bg-[#222] transition-colors hover:bg-[#2c2c2c] disabled:opacity-40">
        <IconPlus size={18} />
      </button>
    </div>
  )
}
