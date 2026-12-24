'use client'

import { useState } from 'react'
import { IconColorPicker } from '@tabler/icons-react'
import { hexToHsv, hsvToHex, type Hsv } from '@/lib/mockup'
import { ColorField, cx } from './ui'

export const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Not in the DOM typings yet, and only in Chromium browsers. */
type EyeDropperConstructor = new () => { open: () => Promise<{ sRGBHex: string }> }
const eyeDropper = () => (window as unknown as { EyeDropper?: EyeDropperConstructor }).EyeDropper

export const HANDLE = 'absolute size-4 -ml-2 -mt-2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.35),0_1px_4px_rgba(0,0,0,0.5)] pointer-events-none'

/** Follows the pointer from press to release, reporting its place from 0 to 1. */
export function track(onMove: (x: number, y: number) => void) {
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    onMove(clamp((e.clientX - box.left) / box.width), clamp((e.clientY - box.top) / box.height))
  }
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
    },
  }
}

/** Arrow keys as a step on each axis, or null for any other key. */
export function arrowStep(e: React.KeyboardEvent): [number, number] | null {
  const step = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key]
  if (!step) return null
  e.preventDefault()
  e.stopPropagation()
  return step
}

/**
 * Bar to choose a value from 0 to 1 over a gradient that tells what each place
 * means. The handle runs from one round end to the other without leaving it.
 *
 * @param stops Colours of the gradient, evenly spread.
 */
export function ToneBar({ label, value, stops, color, onChange, max, step }: { label: string; value: number; stops: string[]; color: string; onChange: (value: number) => void; /** What the value counts, for screen readers. */ max: number; /** How far an arrow key goes. */ step: number }) {
  return (
    <div className="relative h-3 rounded-full" style={{ background: `linear-gradient(90deg, ${stops[0]} 6px, ${stops.slice(1, -1).join(', ')}, ${stops[stops.length - 1]} calc(100% - 6px))` }}>
      <div
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(value * max)}
        tabIndex={0}
        className="absolute inset-y-0 inset-x-1.5 touch-none cursor-pointer before:absolute before:inset-y-0 before:-inset-x-1.5 before:content-['']"
        {...track((x) => onChange(x))}
        onKeyDown={(e) => {
          const move = arrowStep(e)
          if (move) onChange(clamp(value + (move[0] || move[1]) * step))
        }}
      >
        <span className={cx(HANDLE, 'top-1/2')} style={{ left: `${value * 100}%`, background: color }} />
      </div>
    </div>
  )
}

/** Code of a colour, with a dropper to take it from the screen. */
export function HexField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const pickFromScreen = async () => {
    const Dropper = eyeDropper()
    if (!Dropper) return
    // Rejects when the user presses Escape, which is not an error.
    const picked = await new Dropper().open().catch(() => null)
    if (picked) onChange(picked.sRGBHex.toLowerCase())
  }
  return (
    <div className="flex gap-2">
      <div className="flex-1 min-w-0">
        <ColorField label={label} value={value} onChange={onChange} />
      </div>
      {eyeDropper() && (
        <button type="button" title="Tomar un color de la pantalla" aria-label="Tomar un color de la pantalla" onClick={pickFromScreen} className="size-[34px] shrink-0 grid place-items-center rounded-[12px] bg-[var(--control)] text-[var(--ink-2)] hover:bg-[var(--active)] hover:text-[var(--ink)]">
          <IconColorPicker size={16} />
        </button>
      )}
    </div>
  )
}

export function ColorPicker({ label, value, onChange, swatches = [] }: { label: string; value: string; onChange: (hex: string) => void; swatches?: string[] }) {
  // Greys have no hue and black has no saturation either. The last position is
  // kept so the handles do not jump while crossing them.
  const [last, setLast] = useState<Hsv>(() => hexToHsv(value))
  const hsv = hsvToHex(last) === value ? last : hexToHsv(value)
  const set = (patch: Partial<Hsv>) => {
    const next = { ...hsv, ...patch }
    setLast(next)
    onChange(hsvToHex(next))
  }

  return (
    <div className="grid grid-cols-1 gap-2.5">
      <div
        role="application"
        aria-label={`${label}: saturación y brillo. Usa las flechas para moverlo.`}
        tabIndex={0}
        className="relative h-[148px] rounded-[12px] touch-none cursor-crosshair"
        style={{ background: `linear-gradient(0deg, #000, transparent), linear-gradient(90deg, #fff, transparent), hsl(${hsv.h} 100% 50%)` }}
        {...track((x, y) => set({ s: x, v: 1 - y }))}
        onKeyDown={(e) => {
          const step = arrowStep(e)
          if (step) set({ s: clamp(hsv.s + step[0] * 0.02), v: clamp(hsv.v + step[1] * 0.02) })
        }}
      >
        <span className={HANDLE} style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }} />
      </div>
      <ToneBar label={`${label}: tono`} value={hsv.h / 360} max={360} step={4 / 360} stops={['#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00']} color={`hsl(${hsv.h} 100% 50%)`} onChange={(x) => set({ h: Math.min(359.9, x * 360) })} />
      <HexField label={label} value={value} onChange={onChange} />
      {swatches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {swatches.map((color, i) => (
            <button key={`${color}-${i}`} type="button" title={color} aria-label={`Usar ${color}`} onClick={() => onChange(color)} className="size-6 rounded-[8px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)] transition-transform hover:scale-110" style={{ background: color }} />
          ))}
        </div>
      )}
    </div>
  )
}
