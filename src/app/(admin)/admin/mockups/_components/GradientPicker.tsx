'use client'

import { useRef, useState } from 'react'
import { IconLink, IconMinus, IconPlus, IconRotateClockwise2, IconUnlink } from '@tabler/icons-react'
import { GRADIENT_COLORS, GRADIENT_KINDS, gradientPainting, growColors, hexToHsl, hslToHex, moveColor, nextAngle, paintingFallback, wheelPoint, wheelTint, type CustomGradient, type Hsl } from '@/lib/mockup'
import { HexField, ToneBar, arrowStep, clamp } from './ColorPicker'
import { paint } from './painter'
import { Tile, cx } from './ui'

const PAD = { width: 196, height: 148 }
const DOTS = 'radial-gradient(rgba(255, 255, 255, 0.2) 0.7px, transparent 1px) 0 0 / 9px 9px'
/** Tells where each hue is, brighter towards the edge, where colours are pure. */
const HUES = 'radial-gradient(closest-side, #1b1b1b 12%, transparent 150%), conic-gradient(hsl(0 80% 45%), hsl(60 80% 45%), hsl(120 80% 45%), hsl(180 80% 45%), hsl(240 80% 45%), hsl(300 80% 45%), hsl(360 80% 45%))'

/** How close to a handle, in px, a press takes hold of it. */
const GRIP = 15

const picture = (gradient: CustomGradient, size: { width: number; height: number }) => {
  const painting = gradientPainting(gradient, size)
  return paint(painting, size, size.width * 2) ?? paintingFallback(painting)
}

/**
 * Colours of a gradient on a wheel, one handle each. Dragging one turns the
 * rest along, unless they are let loose.
 */
export function GradientPicker({ value, onChange }: { value: CustomGradient; onChange: (next: CustomGradient) => void }) {
  const [index, setIndex] = useState(0)
  const [together, setTogether] = useState(true)
  // Greys have no hue and black no saturation: the last places are kept, so the
  // handles do not jump while crossing them.
  const [last, setLast] = useState<Hsl[]>([])
  const colors = value.colors.map((hex, i) => (last[i] && hslToHex(last[i]) === hex ? last[i] : hexToHsl(hex)))
  const chosen = Math.min(index, colors.length - 1)
  const current = colors[chosen]
  const gesture = useRef<{ from: Hsl[]; index: number } | null>(null)

  const set = (next: Hsl[]) => {
    setLast(next)
    onChange({ ...value, colors: next.map(hslToHex) })
  }
  const setCurrent = (color: Hsl) => set(colors.map((c, i) => (i === chosen ? color : c)))

  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const [x, y] = [e.clientX - box.left, e.clientY - box.top]
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      const distances = colors.map((color) => {
        const at = wheelPoint(color)
        return Math.hypot(at.x * box.width - x, at.y * box.height - y)
      })
      const nearest = distances.indexOf(Math.min(...distances))
      const held = distances[nearest] < GRIP ? nearest : chosen
      gesture.current = { from: colors, index: held }
      setIndex(held)
      // Taking hold of a handle must not move it yet.
      if (held === nearest && distances[nearest] < GRIP) return
    }
    if (!gesture.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
    set(moveColor(gesture.current.from, gesture.current.index, wheelTint(clamp(x / box.width), clamp(y / box.height)), together))
  }

  const add = () => {
    set(growColors(colors, chosen))
    setIndex(chosen + 1)
  }
  const remove = () => {
    set(colors.filter((_, i) => i !== chosen))
    setIndex(Math.max(0, chosen - 1))
  }

  const actions = [
    { name: 'Quitar este color', icon: IconMinus, onClick: remove, disabled: colors.length <= GRADIENT_COLORS.min },
    { name: 'Añadir un color', icon: IconPlus, onClick: add, disabled: colors.length >= GRADIENT_COLORS.max },
    { name: 'Girar el degradado', icon: IconRotateClockwise2, onClick: () => onChange({ ...value, angle: nextAngle(value.angle) }), disabled: value.kind === 'radial' },
    { name: together ? 'Los colores se mueven juntos' : 'Cada color se mueve solo', icon: together ? IconLink : IconUnlink, onClick: () => setTogether((t) => !t), pressed: together },
  ]

  return (
    <div className="grid grid-cols-1 gap-2.5">
      <div className="relative rounded-[12px] overflow-hidden" style={{ height: PAD.height, background: HUES }}>
        <span aria-hidden className="absolute inset-0 opacity-45" style={{ background: picture(value, PAD) }} />
        <div className="absolute inset-0 touch-none cursor-crosshair" style={{ background: DOTS }} onPointerDown={drag} onPointerMove={drag} onPointerUp={() => (gesture.current = null)}>
          {colors.map((color, i) => {
            const at = wheelPoint(color)
            const active = i === chosen
            return (
              <button
                key={i}
                type="button"
                aria-label={`Color ${i + 1}: ${value.colors[i]}. Usa las flechas para moverlo.`}
                aria-pressed={active}
                onFocus={() => setIndex(i)}
                onKeyDown={(e) => {
                  const step = arrowStep(e)
                  if (step) set(moveColor(colors, i, wheelTint(clamp(at.x + step[0] * 0.02), clamp(at.y - step[1] * 0.02)), together))
                }}
                className={cx('absolute rounded-full border-white shadow-[0_1px_5px_rgba(0,0,0,0.55)] transition-[width,height,margin] pointer-events-none', active ? 'z-10 size-6 -m-3 border-[2.5px]' : 'size-[15px] -m-[7.5px] border-2')}
                style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%`, background: value.colors[i] }}
              />
            )
          })}
        </div>
        <div className="absolute inset-x-0 bottom-1.5 flex justify-center gap-0.5 pointer-events-none">
          {actions.map(({ name, icon: Icon, pressed, ...action }) => (
            <button key={name} type="button" title={name} aria-label={name} aria-pressed={pressed} {...action} className="size-6 grid place-items-center rounded-full text-white pointer-events-auto [filter:drop-shadow(0_1px_2px_rgba(0,0,0,0.7))] hover:bg-black/45 disabled:opacity-30 disabled:pointer-events-none">
              <Icon size={15} />
            </button>
          ))}
        </div>
      </div>

      <ToneBar label="Luminosidad del color" value={current.l} max={100} step={0.02} stops={['#000', hslToHex({ ...current, l: 0.5 }), '#fff']} color={value.colors[chosen]} onChange={(l) => setCurrent({ ...current, l })} />

      <HexField label={`Color ${chosen + 1}`} value={value.colors[chosen]} onChange={(hex) => setCurrent(hexToHsl(hex))} />

      <div role="group" aria-label="Forma del degradado" className="grid grid-cols-4 gap-1.5">
        {GRADIENT_KINDS.map(({ id, label }) => (
          <Tile key={id} label={label} active={value.kind === id} onClick={() => onChange({ ...value, kind: id })} height={34}>
            <span className="absolute inset-0" style={{ background: picture({ ...value, kind: id }, { width: 48, height: 34 }) }} />
          </Tile>
        ))}
      </div>
    </div>
  )
}
