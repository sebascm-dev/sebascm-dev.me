'use client'

// Right column: how the mockup sits on the canvas, whole looks for the slide,
// or typographic templates, depending on the tab on the left.

import { memo, useCallback, useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { IconKeyframes, IconRotate3d, IconStack2, IconZoomIn } from '@tabler/icons-react'
import {
  ZOOM_RANGE,
  applyLook,
  applyTextTemplate,
  arrangementsFor,
  buildMagicLooks,
  currentArrangement,
  glimpseOf,
  groupPatch,
  layoutsFor,
  lonePatch,
  roundPlacement,
  samePlacement,
  shuffleLooks,
  slideFamilies,
  textTemplatesFor,
  zoomTo,
  type DeviceCount,
  type Family,
  type MockupState,
  type Slide,
  type TextItem,
  type TextTemplate,
} from '@/lib/mockup'
import css from './studio.module.css'
import { CARDS, List, ROOM } from './cards'
import { useColumns } from './columns'
import { IconDice } from './icons'
import { MotionColumn } from './MotionCards'
import { Preview, previewHeight } from './Preview'
import { TextLine } from './TextView'
import { SoundGallery } from './SoundGallery'
import { MoreButton, RING, Segmented, Slider, WideButton, cx } from './ui'
import { useStudio } from './useStudio'
import { TiltPad, Viewfinder } from './Viewfinder'

const NumberPill = <T extends number>({ values, value, onChange, label }: { values: readonly T[]; value: T; onChange: (v: T) => void; label: string }) => (
  <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">
    <Segmented round label={label} className={cx(css.edge, 'w-[100px] shadow-[0_8px_18px_rgba(0,0,0,0.55)]')} options={values.map((v) => ({ id: v, label: String(v) }))} value={value} onChange={onChange} />
  </div>
)

const Card = memo(function Card({ slide, patch, label, active, onPick }: { slide: Slide; patch: Partial<MockupState>; label: string; active: boolean; onPick: () => void }) {
  const { inside: width } = useColumns()
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={onPick} className={cx('block w-full overflow-hidden rounded-[8px] bg-[var(--control)] transition-[filter,transform] hover:brightness-110 active:scale-[0.98]', active && RING)}>
      <Preview slide={slide} patch={patch} width={width} height={previewHeight(slide.state, width)} />
    </button>
  )
})

/** The mockup as it is, when it is in none of the places of the list. */
function OwnCard({ slide }: { slide: Slide }) {
  const { inside: width } = useColumns()
  return (
    <div className={cx('relative overflow-hidden rounded-[8px] bg-[var(--control)]', RING)}>
      <Preview slide={slide} width={width} height={previewHeight(slide.state, width)} />
      <span className="absolute inset-x-0 bottom-2 flex justify-center">
        <span className="rounded-[7px] bg-black/55 px-2 py-[3px] text-[11px] leading-none text-white">Composición propia</span>
      </span>
    </div>
  )
}

const Mode = ({ icon, name }: { icon: ReactNode; name: string }) => (
  <span className="flex items-center gap-1">
    {icon}
    {name}
  </span>
)

const percent = (value: number) => `${Math.round(value)} %`
const degrees = (value: number) => `${Math.round(value)}°`

/** Moves, zooms and tilts the mockup from the column. */
function Handling() {
  const { state, update, dragMode, setDragMode } = useStudio()
  const { home } = state
  return (
    <div className={cx(css.shrinks, 'grid gap-2')}>
      <div className="flex items-center gap-1.5">
        <Segmented
          round
          label="Qué mueve el arrastre"
          className="flex-1"
          options={[
            { id: 'zoom', label: <Mode icon={<IconZoomIn size={17} />} name="Zoom" /> },
            { id: 'tilt', label: <Mode icon={<IconRotate3d size={17} />} name="Inclinar" /> },
          ]}
          value={dragMode}
          onChange={setDragMode}
        />
        <MoreButton title="Avanzado" side="left" width={220} className="size-9 shrink-0 bg-[var(--control)] hover:bg-[var(--over)]">
          <Slider label="Perspectiva" min={0} max={300} value={state.perspective} reset={100} format={percent} onChange={(perspective) => update({ perspective })} />
          <Slider label="Eje X" min={-60} max={60} value={state.rotateX} reset={home.rotateX} format={degrees} onChange={(rotateX) => update({ rotateX })} />
          <Slider label="Eje Y" min={-60} max={60} value={state.rotateY} reset={home.rotateY} format={degrees} onChange={(rotateY) => update({ rotateY })} />
          <WideButton onClick={() => update({ ...home, perspective: 100 })}>Restablecer</WideButton>
        </MoreButton>
      </div>
      {dragMode === 'zoom' ? (
        <>
          <Viewfinder />
          <Slider label="Zoom" min={ZOOM_RANGE.min} max={ZOOM_RANGE.max} value={state.zoom} reset={home.zoom} format={percent} onChange={(zoom) => update(roundPlacement(zoomTo(state, zoom)))} />
        </>
      ) : (
        <>
          <TiltPad />
          <Slider label="Rotación" min={-180} max={180} value={state.rotateZ} reset={home.rotateZ} format={degrees} onChange={(rotateZ) => update({ rotateZ })} />
        </>
      )}
    </div>
  )
}

/** Where the mockup is on the canvas or, with a move in hand, where the camera has it meanwhile. */
function MockupColumn() {
  const { doc, slide, state, update, move, end, glance } = useStudio()
  const shown = useDeferredValue(slide)

  // The number only shows what there is for that many devices: the canvas
  // waits until a card is chosen. Any other change of the slide drops it.
  const [asked, setAsked] = useState<{ count: DeviceCount; since: string } | null>(null)
  const since = `${slide.id}:${state.count}`
  const count = asked?.since === since ? asked.count : state.count
  const families = slideFamilies(state, count).join(' ')
  const cards = useMemo(() => {
    const kinds = families.split(' ') as Family[]
    return kinds.length === 1
      ? layoutsFor(kinds[0]).map((layout) => ({ id: layout.id, label: layout.label, patch: lonePatch(layout) as Partial<MockupState>, isOn: (s: MockupState) => s.count === 1 && samePlacement(s, layout) }))
      : arrangementsFor(kinds).map(({ id, label }) => ({ id, label, patch: groupPatch(kinds.length as DeviceCount, id) as Partial<MockupState>, isOn: (s: MockupState) => s.count === kinds.length && currentArrangement(s)?.id === id && samePlacement(s, s.home) }))
  }, [families])

  return (
    <>
      <div className={cx(css.scroll, ROOM, 'overflow-x-hidden pt-2.5')}>
        <Handling />
        <h2 className="my-2.5 h-[18px] leading-[18px] text-[14px] text-[var(--ink-2)]">{!move ? (doc.animated ? 'Composición base' : 'Composiciones') : end === 'start' ? 'Al empezar' : 'Durante el movimiento'}</h2>
        <div className={cx(css.cards, CARDS, 'gap-2')}>
          {count === state.count && !cards.some(({ isOn }) => isOn(state)) && <OwnCard slide={shown} />}
          {cards.map(({ id, label, patch, isOn }) => (
            <Card
              key={`${count}-${id}`}
              slide={shown}
              patch={patch}
              label={label}
              active={isOn(state)}
              onPick={() => {
                setAsked(null)
                update(patch)
                // The way there is part of what has been chosen.
                if (move) glance(glimpseOf(slide, { slideId: slide.id, kind: 'move', id: move.id }, end))
              }}
            />
          ))}
        </div>
      </div>
      {!move && <NumberPill label="Número de dispositivos" values={[1, 2, 3] as DeviceCount[]} value={count} onChange={(next) => setAsked({ count: next, since })} />}
    </>
  )
}

function LooksColumn() {
  const { slide, palette, setState, hasMedia } = useStudio()
  const shown = useDeferredValue(slide)
  const [seed, setSeed] = useState(0)
  const looks = useMemo(() => (seed === 0 ? buildMagicLooks(palette) : shuffleLooks(palette, seed)), [palette, seed])

  return (
    <>
      <h2 className="sr-only">Looks de la diapositiva</h2>
      {hasMedia && looks.length > 0 ? (
        <>
          <List>
            {looks.map((look) => (
              <Card key={look.id} slide={shown} patch={look.patch} label={look.label} active={shown.state.backgroundId === look.patch.backgroundId && shown.state.styleId === look.patch.styleId && shown.state.zoom === look.patch.zoom} onPick={() => setState((s) => applyLook(s, look))} />
            ))}
          </List>
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">
            <button type="button" onClick={() => setSeed((s) => s + 1)} className={cx(css.edge, 'h-9 px-3.5 flex items-center gap-1.5 rounded-[8px] bg-[var(--control)] text-[14px] shadow-[0_8px_18px_rgba(0,0,0,0.55)] hover:bg-[var(--over)] active:scale-[0.97]')}>
              <IconDice size={17} />
              Mezclar
            </button>
          </div>
        </>
      ) : (
        <p className="min-h-0 flex-1 px-4 grid place-content-center text-center text-[12px] leading-[17px] text-[var(--ink-3)]">Añade una captura y verás aquí fondos, marcos y ángulos pensados para ella.</p>
      )}
    </>
  )
}

/** Room that the lines of a card leave free: at both sides, and what they have from top to bottom. */
const CARD_TEXT = { sides: 28, height: 118 }

/** The user's words dressed by a template, as large as the card allows. */
const TemplateCard = memo(function TemplateCard({ template, texts, palette, onPick }: { template: TextTemplate; texts: TextItem[]; palette: string[]; onPick: (template: TextTemplate) => void }) {
  const { inside: width } = useColumns()
  const lines = useMemo(() => applyTextTemplate(texts, template), [texts, template])
  const box = useRef<HTMLSpanElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const node = box.current
    if (node) setScale(Math.min(1, (width - CARD_TEXT.sides) / node.offsetWidth, CARD_TEXT.height / node.offsetHeight))
  }, [lines, width])
  return (
    <button type="button" title={template.label} aria-label={template.label} onClick={() => onPick(template)} className="h-[150px] w-full grid grid-cols-1 place-items-center overflow-hidden rounded-[8px] bg-[var(--control)] transition-colors hover:bg-[var(--over)] active:scale-[0.98]">
      <span ref={box} aria-hidden className="grid justify-items-center gap-1 w-max max-w-[260px] pointer-events-none" style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
        {lines.map((item) => (
          <TextLine key={item.id} item={item} palette={palette} paintWidth={260} textAlign="center" fontSize={Math.max(7, item.size * CARD_SCALE[template.count])} />
        ))}
      </span>
    </button>
  )
})
/** Size of the letters of a card: fewer lines, larger ones. */
const CARD_SCALE = { 1: 4, 2: 3.4, 3: 3.2 }

function TextColumn() {
  const { state, palette, setState } = useStudio()
  const [chosen, setCount] = useState<1 | 2 | 3 | null>(null)
  const count = chosen ?? (Math.min(3, Math.max(1, state.texts.length)) as 1 | 2 | 3)
  const texts = useDeferredValue(state.texts)
  const pick = useCallback((template: TextTemplate) => setState((s) => ({ ...s, hideText: false, texts: applyTextTemplate(s.texts, template) })), [setState])
  return (
    <>
      <h2 className="sr-only">Plantillas de texto</h2>
      <List>
        {textTemplatesFor(count).map((template) => (
          <TemplateCard key={template.id} template={template} texts={texts} palette={palette} onPick={pick} />
        ))}
      </List>
      <NumberPill label="Líneas de la plantilla" values={[1, 2, 3] as const} value={count} onChange={setCount} />
    </>
  )
}

/** There is nothing to choose for what is in hand. */
const Empty = ({ icon: Icon }: { icon: typeof IconStack2 }) => (
  <div aria-hidden className="min-h-0 flex-1 grid place-items-center text-[var(--ink-3)]">
    <Icon size={26} />
  </div>
)

export function RightColumn() {
  const { doc, slide, state, tab, mode, phase, track, picks, move } = useStudio()
  if (picks.length > 1) return <Empty icon={IconStack2} />
  if (tab === 'sound') return <SoundGallery key={track} />
  if (mode === 'animate') {
    const last = doc.slides[doc.slides.length - 1].id === slide.id
    const nothing = { slide: last, mockup: !state.hasMockup || (phase === 'middle' && !move), text: state.texts.length === 0 }[tab]
    if (nothing) return <Empty icon={IconKeyframes} />
    if (!move) return <MotionColumn />
  }
  if (tab === 'slide') return <LooksColumn />
  if (tab === 'text') return <TextColumn />
  return <MockupColumn />
}
