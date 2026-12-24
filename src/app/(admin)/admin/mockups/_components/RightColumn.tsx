'use client'

// Right column: how the mockup sits on the canvas, whole looks for the slide,
// or typographic templates, depending on the tab on the left.

import { memo, useDeferredValue, useMemo, useState, type ReactNode } from 'react'
import { IconArrowsShuffle, IconRotate3d, IconZoomIn } from '@tabler/icons-react'
import {
  LAYOUTS,
  ZOOM_RANGE,
  applyLook,
  applyTextTemplate,
  layoutPatch,
  arrangementsFor,
  buildMagicLooks,
  fontFamily,
  isGradient,
  offsetFromPad,
  padFromOffset,
  padFromTilt,
  setDeviceCount,
  shuffleLooks,
  textTemplatesFor,
  tiltFromPad,
  type DeviceCount,
  type Layout,
  type MockupState,
  type Slide,
  type TextTemplate,
} from '@/lib/mockup'
import css from './studio.module.css'
import { Preview, previewHeight } from './Preview'
import { MoreButton, Pad, RING, Segmented, Slider, WideButton, cx } from './ui'
import { useStudio } from './useStudio'

const WIDTH = 200

const NumberPill = <T extends number>({ values, value, onChange, label }: { values: readonly T[]; value: T; onChange: (v: T) => void; label: string }) => (
  <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">
    <Segmented round label={label} height={30} className={cx(css.edge, 'w-[132px] shadow-[0_8px_18px_rgba(0,0,0,0.55)]')} options={values.map((v) => ({ id: v, label: String(v) }))} value={value} onChange={onChange} />
  </div>
)

const Card = memo(function Card({ slide, patch, label, active, onPick }: { slide: Slide; patch: Partial<MockupState>; label: string; active: boolean; onPick: () => void }) {
  const height = previewHeight(slide.state, WIDTH)
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active} onClick={onPick} className={cx('block w-full overflow-hidden rounded-[12px] bg-[var(--control)] transition-[filter,transform] hover:brightness-110 active:scale-[0.98]', active && RING)}>
      <Preview slide={slide} patch={patch} width={WIDTH} height={height} />
    </button>
  )
})

const List = ({ children }: { children: ReactNode }) => <div className={cx(css.scroll, css.cards, 'min-h-0 flex-1 -mx-[10px] px-[10px] pt-1 pb-14 grid gap-2 auto-rows-max')}>{children}</div>

const Heading = ({ children }: { children: ReactNode }) => <h2 className="shrink-0 mt-4 mb-1.5 text-[14px] text-[var(--ink-2)]">{children}</h2>

const Mode = ({ icon, name }: { icon: ReactNode; name: string }) => (
  <span className="flex items-center gap-1.5">
    {icon}
    {name}
  </span>
)

function MockupColumn() {
  const { slide, state, update, setState, dragMode, setDragMode } = useStudio()
  const shown = useDeferredValue(slide)
  const zooming = dragMode === 'zoom'
  const handle = zooming ? padFromOffset(state.offsetX, state.offsetY) : padFromTilt(state.rotateX, state.rotateY)

  const layouts = useMemo(
    () =>
      LAYOUTS.map((layout) => ({
        layout,
        // Placing a mockup that was hidden or removed brings it back.
        patch: { ...layoutPatch(layout), hasMockup: true, hideMockup: false } satisfies Partial<MockupState>,
      })),
    [],
  )
  const arrangements = useMemo(() => arrangementsFor(state.count).map((arrangement) => ({ arrangement, patch: { arrangementId: arrangement.id, hasMockup: true, hideMockup: false } satisfies Partial<MockupState> })), [state.count])

  return (
    <>
      <div className="shrink-0 grid gap-2">
        <div className="flex items-center gap-2">
          <Segmented
            label="Qué mueve el arrastre"
            className="flex-1"
            options={[
              { id: 'zoom', label: <Mode icon={<IconZoomIn size={15} />} name="Zoom" /> },
              { id: 'tilt', label: <Mode icon={<IconRotate3d size={15} />} name="Inclinar" /> },
            ]}
            value={dragMode}
            onChange={setDragMode}
          />
          <MoreButton title="Avanzado" side="left" width={220}>
            <Slider label="Perspectiva" min={0} max={300} value={state.perspective} reset={100} format={(v) => `${v} %`} onChange={(perspective) => update({ perspective })} />
            <Slider label="Eje X" min={-60} max={60} value={state.rotateX} reset={0} format={(v) => `${v}°`} onChange={(rotateX) => update({ rotateX })} />
            <Slider label="Eje Y" min={-60} max={60} value={state.rotateY} reset={0} format={(v) => `${v}°`} onChange={(rotateY) => update({ rotateY })} />
            <WideButton onClick={() => update({ rotateX: 0, rotateY: 0, rotateZ: 0, offsetX: 0, offsetY: 0, zoom: 100, perspective: 100 })}>Restablecer</WideButton>
          </MoreButton>
        </div>
        <Pad
          label={zooming ? 'Posición del mockup' : 'Inclinación del mockup'}
          x={handle.x}
          y={handle.y}
          onMove={(x, y) => update(zooming ? offsetFromPad(x, y) : tiltFromPad(x, y))}
          onReset={() => update(zooming ? { offsetX: 0, offsetY: 0 } : { rotateX: 0, rotateY: 0 })}
          className="h-[150px] rounded-[14px] grid place-items-center"
        >
          <Preview slide={shown} width={WIDTH} height={150} />
        </Pad>
        {zooming ? (
          <Slider label="Zoom" min={ZOOM_RANGE.min} max={ZOOM_RANGE.max} value={state.zoom} reset={100} format={(v) => `${v} %`} onChange={(zoom) => update({ zoom })} />
        ) : (
          <Slider label="Rotación" min={-180} max={180} value={state.rotateZ} reset={0} format={(v) => `${v}°`} onChange={(rotateZ) => update({ rotateZ })} />
        )}
      </div>

      <Heading>Composiciones</Heading>
      <List>
        {state.count > 1
          ? arrangements.map(({ arrangement, patch }) => (
              <Card key={arrangement.id} slide={shown} patch={patch} label={arrangement.label} active={state.arrangementId === arrangement.id} onPick={() => update(patch)} />
            ))
          : layouts.map(({ layout, patch }) => (
              <Card
                key={layout.id}
                slide={shown}
                patch={patch}
                label={layout.label}
                active={matchesLayout(state, layout)}
                onPick={() => update(patch)}
              />
            ))}
      </List>
      <NumberPill label="Número de dispositivos" values={[1, 2, 3] as const} value={state.count} onChange={(count: DeviceCount) => setState((s) => setDeviceCount(s, count))} />
    </>
  )
}

function matchesLayout(state: MockupState, layout: Layout): boolean {
  const patch = layoutPatch(layout)
  return (Object.keys(patch) as (keyof typeof patch)[]).every((key) => state[key] === patch[key])
}

function LooksColumn() {
  const { slide, palette, setState, hasMedia } = useStudio()
  const shown = useDeferredValue(slide)
  const [seed, setSeed] = useState(0)
  const looks = useMemo(() => (seed === 0 ? buildMagicLooks(palette) : shuffleLooks(palette, seed)), [palette, seed])

  return (
    <>
      <h2 className="shrink-0 mt-1 mb-1.5 text-[14px] text-[var(--ink-2)]">Looks de la diapositiva</h2>
      {hasMedia && looks.length > 0 ? (
        <>
          <List>
            {looks.map((look) => (
              <Card key={look.id} slide={shown} patch={look.patch} label={look.label} active={shown.state.backgroundId === look.patch.backgroundId && shown.state.styleId === look.patch.styleId && shown.state.zoom === look.patch.zoom} onPick={() => setState((s) => applyLook(s, look))} />
            ))}
          </List>
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">
            <button type="button" onClick={() => setSeed((s) => s + 1)} className={cx(css.edge, 'h-9 px-4 flex items-center gap-1.5 rounded-full bg-[var(--control)] text-[13px] shadow-[0_8px_18px_rgba(0,0,0,0.55)] hover:bg-[#1c1c1c] active:scale-[0.97]')}>
              <IconArrowsShuffle size={15} />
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

function TemplateCard({ template, onPick }: { template: TextTemplate; onPick: () => void }) {
  // Card text in the proportions of the canvas, large enough to be read.
  const scale = 2.6
  return (
    <button type="button" title={template.label} aria-label={template.label} onClick={onPick} className="h-[150px] w-full px-3 grid content-center justify-items-center gap-1.5 overflow-hidden text-center rounded-[12px] bg-[var(--control)] transition-colors hover:bg-[#141414] active:scale-[0.98]">
      {template.samples.map((sample, i) => {
        const style = template.styles[i]
        const gradient = isGradient(style.fill)
        return (
          <span
            key={i}
            style={{
              fontFamily: fontFamily(style.fontId),
              fontSize: Math.max(8, style.size * scale * (template.count === 1 ? 1.5 : 1.25)),
              fontWeight: style.bold ? 700 : 400,
              fontStyle: style.italic ? 'italic' : undefined,
              textTransform: style.uppercase ? 'uppercase' : undefined,
              lineHeight: 1.12,
              letterSpacing: style.size >= 3.5 ? '-0.03em' : undefined,
              opacity: style.opacity / 100,
              ...(gradient ? { backgroundImage: style.fill, backgroundClip: 'text', color: 'transparent' } : { color: style.fill }),
            }}
          >
            {sample}
          </span>
        )
      })}
    </button>
  )
}

function TextColumn() {
  const { state, setState } = useStudio()
  const [chosen, setCount] = useState<1 | 2 | 3 | null>(null)
  const count = chosen ?? (Math.min(3, Math.max(1, state.texts.length)) as 1 | 2 | 3)
  return (
    <>
      <h2 className="shrink-0 mt-1 mb-1.5 text-[14px] text-[var(--ink-2)]">Plantillas de texto</h2>
      <List>
        {textTemplatesFor(count).map((template) => (
          <TemplateCard key={template.id} template={template} onPick={() => setState((s) => ({ ...s, hideText: false, texts: applyTextTemplate(s.texts, template), ...(template.align ? { textAlign: template.align } : null) }))} />
        ))}
      </List>
      <NumberPill label="Líneas de la plantilla" values={[1, 2, 3] as const} value={count} onChange={setCount} />
    </>
  )
}

export function RightColumn() {
  const { tab } = useStudio()
  if (tab === 'slide') return <LooksColumn />
  if (tab === 'text') return <TextColumn />
  return <MockupColumn />
}
