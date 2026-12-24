'use client'

import { useContext, useDeferredValue, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, Reorder, motion } from 'framer-motion'
import { IconCopy, IconDevices, IconDots, IconKeyframes, IconPhoto, IconPlus, IconTrash } from '@tabler/icons-react'
import { FILM_TEMPLATES, MAX_SLIDES, TEMPLATES, TEMPLATE_CATEGORIES, applyTemplate, createSlide, duplicateSlide, filmSlides, hasVideo, insertSlide, insertSlides, removeSlide, reorderSlides, setAnimated, shotsOf, slideOfKind, type FilmSource, type Slide, type SlideKind } from '@/lib/mockup'
import { FilmCard } from './FilmGallery'
import css from './studio.module.css'
import { popover } from './motion'
import { useClock } from './player'
import { InTurn, Preview } from './Preview'
import { SizePicker } from './SizePicker'
import { Dialog, MenuItem, Popover, PortalContext, cx, usePopover } from './ui'
import { useStudio } from './useStudio'

/** Miniatures have the shape of their slide, as long as it can be pressed and does not fill the bar. */
const THUMB = { height: 44, min: 24, max: 112 }
/** From the edge of the miniature of the slide on the canvas to its picture. */
const RING = 4.5

const thumbSize = ({ width, height }: Slide['state']) => ({ width: Math.round(Math.min(THUMB.max, Math.max(THUMB.min, (THUMB.height * width) / height))), height: THUMB.height })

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
  /** Whether the film is on it, which while it plays may not be the one being edited. */
  const onAir = useClock(({ moment }) => doc.animated && moment.slideId === slide.id)
  const shown = useDeferredValue(slide)
  const size = thumbSize(slide.state)
  const picture = active ? { width: size.width - 2 * RING, height: size.height - 2 * RING } : size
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
        style={size}
      >
        <span className={cx('overflow-hidden', active && 'rounded-[8.5px]')}>
          <Preview slide={shown} {...picture} cover />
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
      {onAir && <span aria-hidden className="absolute -bottom-1.5 left-1/2 h-[3px] w-3 -translate-x-1/2 rounded-full bg-[#ff342a]" />}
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

/** The films ready made, at the size of this one and with what is already in it. */
function Films({ onAdd }: { onAdd: () => void }) {
  const { doc, state, changeDoc } = useStudio()
  const [source] = useState<FilmSource>(() => ({ shots: shotsOf(doc), url: state.windowUrl, size: { sizeId: state.sizeId, width: state.width, height: state.height } }))
  const height = Math.round(Math.min(CARD_SIZE.height, (CARD_SIZE.width * state.height) / state.width))
  return (
    <CardSection title="Plantillas animadas">
      {FILM_TEMPLATES.map((template) => (
        <FilmCard
          key={template.id}
          template={template}
          source={source}
          height={height}
          onPick={() => {
            changeDoc((d) => insertSlides(d, filmSlides(template, source)))
            onAdd()
          }}
        />
      ))}
    </CardSection>
  )
}

const CardSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-10">
    <h3 className="mb-5 text-[19px] font-medium leading-[26px]">{title}</h3>
    <div className="flex flex-wrap gap-5 max-[840px]:justify-center">{children}</div>
  </section>
)

export function AddSlideDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { doc, slide, state, changeDoc, setTab } = useStudio()
  const add = (next: Slide, tab: 'mockup' | 'text') => {
    changeDoc((d) => insertSlide(d, next))
    setTab(tab)
    onClose()
  }
  // Templates show, and use, the screenshot the user is already working with.
  const withMedia = (next: ReturnType<typeof slideOfKind>): Slide => ({ ...slide, state: next })

  return (
    <Dialog open={open} onClose={onClose} title="Añadir una diapositiva" width={800}>
      <div className="pt-9 flex flex-wrap gap-5 max-[840px]:justify-center">
        {KINDS.map((kind) => (
          <button key={kind.id} type="button" onClick={() => add(createSlide(slideOfKind(kind.id, state)), kind.id === 'mockup' ? 'mockup' : 'text')} className={CARD}>
            <KindPicture kind={kind.id} />
            <span className="mt-2.5 block text-[12.5px] leading-5 text-[var(--ink-2)]">{kind.label}</span>
          </button>
        ))}
      </div>
      {doc.animated && <Films onAdd={onClose} />}
      {TEMPLATE_CATEGORIES.map((category) => (
        <CardSection key={category.id} title={category.label}>
          {TEMPLATES.filter((t) => t.category === category.id).map((template) => {
            const next = withMedia(applyTemplate(state, template))
            return (
              <button key={template.id} type="button" title={template.label} aria-label={template.label} onClick={() => add({ ...next, id: createSlide().id, backgroundImage: null, customPalette: null }, 'mockup')} className={cx(CARD, 'overflow-hidden rounded-[20px] bg-[var(--control)]')} style={CARD_SIZE}>
                <InTurn>
                  <Preview slide={next} {...CARD_SIZE} />
                </InTurn>
              </button>
            )
          })}
        </CardSection>
      ))}
    </Dialog>
  )
}

const CARD = 'transition-[filter,transform] hover:brightness-110 active:scale-[0.98]'
const CARD_SIZE = { width: 240, height: 180 }

/** What a kind of slide has and where, over the background it would start with. */
function KindPicture({ kind }: { kind: SlideKind }) {
  const { state } = useStudio()
  const [slide] = useState(() => createSlide({ ...slideOfKind('mockup', state), hasMockup: false }))
  const part = 'grid place-items-center rounded-[14px] bg-[rgba(100,100,100,0.4)] text-white'
  return (
    <span className="relative block overflow-hidden rounded-[20px]" style={CARD_SIZE}>
      <Preview slide={slide} {...CARD_SIZE} cover />
      <span className="absolute inset-3 flex gap-3">
        {kind !== 'mockup' && <span className={cx(part, 'flex-[76] text-[20px] font-medium')}>Aa</span>}
        {kind !== 'text' && (
          <span className={cx(part, 'flex-[128]')}>
            <IconDevices size={24} stroke={1.7} />
          </span>
        )}
      </span>
    </span>
  )
}

/** Turns the pictures into a film, and back. What had been animated is kept for when it is turned again. */
function AnimateButton() {
  const { doc, changeDoc } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const filmed = hasVideo(doc)
  if (!doc.animated) {
    return (
      <button type="button" onClick={() => changeDoc((d) => setAnimated(d, true))} className="relative isolate shrink-0 h-11 px-3 flex items-center gap-2 rounded-full bg-[#222] text-[15px]">
        <span aria-hidden className={css.lively} />
        <IconKeyframes size={22} />
        Animar
      </button>
    )
  }
  return (
    <>
      <button ref={ref} type="button" title="Más opciones" aria-label="Más opciones" aria-haspopup="dialog" aria-expanded={open} onClick={toggle} className={cx('shrink-0 size-11 grid place-items-center rounded-full transition-colors hover:bg-[#222]', open && 'bg-[#222]')}>
        <IconDots size={20} />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="top" width={224} title="Más opciones" bare>
        <div className="p-1.5">
          <MenuItem
            disabled={filmed}
            onClick={() => {
              close()
              changeDoc((d) => setAnimated(d, false))
            }}
          >
            <IconPhoto size={16} /> Desactivar la animación
          </MenuItem>
          {filmed && <p className="px-3 pb-2 text-[11.5px] leading-4 text-[var(--ink-3)]">Los vídeos la necesitan.</p>}
        </div>
      </Popover>
    </>
  )
}

const SEPARATOR = <span aria-hidden className="w-px h-5 shrink-0 bg-white/10" />

export function BottomBar({ onAdd }: { onAdd: () => void }) {
  const { doc, state, changeDoc } = useStudio()
  const ids = doc.slides.map((s) => s.id)
  return (
    <div className={cx(css.edge, 'h-16 max-w-full px-2.5 flex items-center gap-2 rounded-[32px] bg-[var(--control)] shadow-[0_10px_20px_-5px_rgba(0,0,0,0.5)]')}>
      <SizePicker />
      {SEPARATOR}
      <Reorder.Group
        as="div"
        axis="x"
        values={ids}
        onReorder={(next: string[]) => changeDoc((d) => reorderSlides(d, next), 'reorder')}
        className={cx(css.row, 'min-w-0 flex gap-2.5 overflow-x-auto overflow-y-hidden px-0.5 py-1.5')}
      >
        {doc.slides.map((slide, i) => (
          <SlideThumb key={slide.id} slide={slide} index={i} />
        ))}
      </Reorder.Group>
      <button type="button" onClick={onAdd} disabled={doc.slides.length >= MAX_SLIDES} title="Añadir una diapositiva (N)" aria-label="Añadir una diapositiva" className="shrink-0 grid place-items-center rounded-[14px] bg-[#222] transition-colors hover:bg-[#2c2c2c] disabled:opacity-40" style={thumbSize(state)}>
        <IconPlus size={18} />
      </button>
      {SEPARATOR}
      <AnimateButton />
    </div>
  )
}
