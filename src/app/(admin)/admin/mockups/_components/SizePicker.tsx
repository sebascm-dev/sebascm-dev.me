'use client'

import { useState } from 'react'
import { SIZE_GROUPS, clampNumber, findSize, resizePatch, type SizePreset } from '@/lib/mockup'
import css from './studio.module.css'
import { Popover, RING, cx, usePopover } from './ui'
import { useStudio } from './useStudio'

const LIMITS = { min: 200, max: 6000 }

/** Outline with the proportions of a size, inside a square box. */
function Shape({ size, box }: { size: Pick<SizePreset, 'width' | 'height'>; box: number }) {
  const scale = box / Math.max(size.width, size.height)
  return <span aria-hidden className="block rounded-[3px] border-[1.5px] border-current" style={{ width: Math.max(5, size.width * scale), height: Math.max(5, size.height * scale) }} />
}

/** The canvas in small, no larger than 26 × 22. */
function swatchSize({ width, height }: Pick<SizePreset, 'width' | 'height'>) {
  const scale = Math.min(26 / width, 22 / height)
  return { width: Math.max(5, width * scale), height: Math.max(5, height * scale) }
}

function Dimension({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const apply = () => {
    if (draft !== null && draft.trim()) onCommit(Math.round(clampNumber(Number(draft), LIMITS.min, LIMITS.max)))
    setDraft(null)
  }
  return (
    <label className="h-9 px-3 flex items-center gap-2 rounded-[12px] bg-[var(--control)] text-[12px] text-[var(--ink-3)]">
      {label}
      <input
        inputMode="numeric"
        value={draft ?? value}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter') apply()
        }}
        className="w-full min-w-0 bg-transparent text-right text-[13px] tabular-nums text-[var(--ink)] outline-none select-text"
      />
    </label>
  )
}

export function SizePicker() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = findSize(state.sizeId)
  const pick = (size: SizePreset) => update(resizePatch(state, { sizeId: size.id, width: size.width, height: size.height }))

  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} title="Tamaño del lienzo" className={cx('h-11 px-3 flex items-center gap-2.5 rounded-full text-[14px] whitespace-nowrap transition-colors hover:bg-[#222]', open && 'bg-[#222]')}>
        <span aria-hidden className="block rounded-[3px] bg-[rgba(240,240,240,0.36)]" style={swatchSize(state)} />
        {current ? (current.hint ? `${current.label} ${current.hint}` : current.label) : `${state.width} × ${state.height}`}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="top" width={328} title="Tamaño" align="start">
        <div className="grid grid-cols-2 gap-2">
          <Dimension label="Ancho" value={state.width} onCommit={(width) => update(resizePatch(state, { sizeId: 'custom', width, height: state.height }))} />
          <Dimension label="Alto" value={state.height} onCommit={(height) => update(resizePatch(state, { sizeId: 'custom', width: state.width, height }))} />
        </div>
        <div className={cx(css.thinScroll, 'grid gap-4 max-h-[min(460px,calc(100vh-260px))] -mx-3 px-3 pt-1 pb-1')}>
          {SIZE_GROUPS.map((group) => (
            <section key={group.id}>
              <h3 className="mb-2 text-[13px] text-[var(--ink-2)]">{group.label}</h3>
              <div className={cx('grid gap-2', group.id === 'ratios' ? 'grid-cols-5' : 'grid-cols-3')}>
                {group.sizes.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    aria-pressed={state.sizeId === size.id}
                    title={`${size.width} × ${size.height}`}
                    onClick={() => pick(size)}
                    className={cx('py-2.5 px-1 grid justify-items-center gap-1.5 rounded-[12px] bg-[var(--control)] text-[11px] hover:bg-[#141414]', state.sizeId === size.id ? `${RING} text-[var(--ink)]` : 'text-[var(--ink-2)]')}
                  >
                    <span className="h-7 grid place-items-center">
                      <Shape size={size} box={26} />
                    </span>
                    <span className="max-w-full truncate">{size.label}</span>
                    {size.hint && <span className="-mt-1 max-w-full truncate text-[10px] text-[var(--ink-3)]">{size.hint}</span>}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </Popover>
    </>
  )
}
