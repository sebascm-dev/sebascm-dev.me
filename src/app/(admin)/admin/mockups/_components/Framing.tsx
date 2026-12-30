'use client'

import { useCallback, useEffect, useRef } from 'react'
import { IconCrop } from '@tabler/icons-react'
import { DEFAULT_FRAMING, MAX_FRAMING_ZOOM, deviceForSlot, findDevice, moveFraming, screenAspect, visibleArea, wholeZoom, zoomFraming, type Framing } from '@/lib/mockup'
import { MoreButton, Segmented, Slider } from './ui'
import { useStudio } from './useStudio'

/** Room for the whole screenshot. */
const ROOM = { width: 212, height: 190 }
/** Zoom for each px the wheel turns. */
const WHEEL_ZOOM = 0.0015
/** Travel of each press of an arrow, in % of the screenshot. */
const STEP = 2

type PadProps = { image: string; /** Shapes of the screenshot and of the screen. */ picture: number; screen: number; framing: Framing; onChange: (framing: Framing) => void }

/** The whole screenshot, with what the screen shows of it in the light. */
function FramingPad({ image, picture, screen, framing, onChange }: PadProps) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef({ x: 0, y: 0 })
  const width = Math.min(ROOM.width, ROOM.height * picture)
  const height = width / picture
  const { left, top, width: wide, height: tall } = visibleArea(framing, picture, screen)
  const move = (right: number, down: number) => onChange(moveFraming(framing, right, down, picture, screen))

  // React listens to the wheel passively, and the page would scroll as well.
  const zoom = useCallback((by: number) => onChange(zoomFraming(framing, framing.zoom * by, picture, screen)), [framing, onChange, picture, screen])
  useEffect(() => {
    const node = ref.current
    if (!node) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * WHEEL_ZOOM))
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [zoom])

  return (
    <div
      ref={ref}
      role="application"
      aria-label="Parte de la captura que se ve. Usa las flechas para moverla."
      tabIndex={0}
      className="relative mx-auto overflow-clip rounded-[8px] touch-none cursor-grab active:cursor-grabbing"
      style={{ width, height }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        last.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        // As it is seen, which may be larger than it is laid out.
        const box = e.currentTarget.getBoundingClientRect()
        move(((e.clientX - last.current.x) / box.width) * 100, ((e.clientY - last.current.y) / box.height) * 100)
        last.current = { x: e.clientX, y: e.clientY }
      }}
      onDoubleClick={() => onChange(DEFAULT_FRAMING)}
      onKeyDown={(e) => {
        const step = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key]
        if (!step) return
        e.preventDefault()
        e.stopPropagation()
        move(step[0], step[1])
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- in-memory data URL */}
      <img src={image} alt="" draggable={false} className="block w-full h-full" />
      <span
        className="absolute rounded-[5px] shadow-[0_0_0_1.5px_#fff,0_0_0_600px_rgba(0,0,0,0.62)] pointer-events-none"
        style={{ left: `${left}%`, top: `${top}%`, width: `${wide}%`, height: `${tall}%` }}
      />
    </div>
  )
}

/** Opens the framing of the screenshot, for the screens that have a shape of their own. */
export function FramingButton() {
  const { slide, state, activeSlot, updateSlide } = useStudio()
  const { image, thumb, aspect, framing = DEFAULT_FRAMING } = slide.media[activeSlot]
  const { deviceId, landscape } = deviceForSlot(state, activeSlot)
  const screen = screenAspect(findDevice(deviceId), { landscape, ratio: state.windowRatio })
  const change = useCallback(
    (next: Framing) => updateSlide((s) => ({ ...s, media: s.media.map((m, i) => (i === activeSlot ? { ...m, framing: next } : m)) }), `framing:${activeSlot}`),
    [updateSlide, activeSlot],
  )
  if (!image || !aspect || !screen) return null

  const whole = wholeZoom(aspect, screen)
  const filled = framing.zoom === DEFAULT_FRAMING.zoom
  return (
    <MoreButton title="Encuadre" icon={<IconCrop size={15} />} width={236}>
      <FramingPad image={thumb ?? image} picture={aspect} screen={screen} framing={framing} onChange={change} />
      <Slider label="Tamaño" min={Math.round(whole)} max={MAX_FRAMING_ZOOM} value={framing.zoom} reset={DEFAULT_FRAMING.zoom} format={(v) => `${Math.round(v)} %`} onChange={(zoom) => change(zoomFraming(framing, zoom, aspect, screen))} />
      {/* With the shape of the screen, filling it already shows it whole. */}
      {whole < 99 && (
        <Segmented
          label="Tamaño de la captura"
          options={[
            { id: 'fill', label: 'Llenar' },
            { id: 'whole', label: 'Entera' },
          ]}
          value={filled ? 'fill' : Math.abs(framing.zoom - whole) < 0.6 ? 'whole' : null}
          onChange={(id) => change({ ...framing, zoom: id === 'whole' ? whole : DEFAULT_FRAMING.zoom })}
        />
      )}
      <p className="text-[11px] leading-4 text-[var(--ink-3)]">Arrastra para elegir lo que se ve y gira la rueda para acercarte.</p>
    </MoreButton>
  )
}
