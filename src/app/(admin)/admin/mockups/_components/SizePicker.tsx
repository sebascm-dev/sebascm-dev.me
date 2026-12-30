'use client'

import { Fragment, useState } from 'react'
import { IconBrandAppstore, IconBrandDribbble, IconBrandInstagram, IconBrandLinkedin, IconBrandPinterest, IconBrandTwitterFilled, IconBrandYoutubeFilled, type Icon } from '@tabler/icons-react'
import { SIZE_GROUPS, clampNumber, findSize, resizeDoc, type MockupState, type SizePreset } from '@/lib/mockup'
import css from './studio.module.css'
import { Divider, Popover, RING, cx, usePopover } from './ui'
import { useStudio } from './useStudio'

const LIMITS = { min: 200, max: 6000 }

/** The networks each group is for; the plain proportions have none. */
const BRANDS: Record<string, { icon: Icon; color: string }> = {
  instagram: { icon: IconBrandInstagram, color: '#f0467c' },
  twitter: { icon: IconBrandTwitterFilled, color: '#1d9bf0' },
  youtube: { icon: IconBrandYoutubeFilled, color: '#ff2d2d' },
  pinterest: { icon: IconBrandPinterest, color: '#e93b4c' },
  dribbble: { icon: IconBrandDribbble, color: '#ea4c89' },
  appstore: { icon: IconBrandAppstore, color: '#1f9bff' },
  linkedin: { icon: IconBrandLinkedin, color: '#3d8fdb' },
}

/** A size drawn to scale: no larger than 80 × 90, and a square one would look too big at that. */
function shapeSize({ width, height }: Pick<SizePreset, 'width' | 'height'>) {
  const scale = width === height ? 71 / width : Math.min(80 / width, 90 / height)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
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
    <input
      aria-label={label}
      title={label}
      inputMode="numeric"
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={apply}
      onKeyDown={(e) => {
        if (e.key === 'Enter') apply()
      }}
      className="h-8 w-full min-w-0 rounded-[6px] bg-[var(--control)] text-center text-[16px] font-medium tabular-nums text-[var(--ink)] outline-none select-text transition-colors hover:bg-[var(--over)] focus:bg-[var(--over)]"
    />
  )
}

function SizeTile({ size, brand, active, onPick }: { size: SizePreset; brand?: (typeof BRANDS)[string]; active: boolean; onPick: () => void }) {
  const Logo = brand?.icon
  return (
    <button type="button" aria-pressed={active} title={`${size.width} × ${size.height}`} onClick={onPick} className="group/size grid justify-items-center content-start">
      <span className="min-h-[70px] flex items-end">
        <span className={cx('grid place-items-center rounded-[8px] border border-white/[0.06] bg-white/[0.08] transition-colors group-hover/size:bg-white/[0.14]', active && RING)} style={shapeSize(size)}>
          {Logo && <Logo size={17} color={brand.color} />}
        </span>
      </span>
      {brand && <span className="mt-[9px] max-w-full truncate text-[11px] leading-[14px]">{size.label}</span>}
      <span className={cx('max-w-full truncate text-[11px] font-semibold leading-4', brand ? 'mt-0.5' : 'mt-[9px]', active && !brand ? 'text-[var(--ink)]' : 'text-[var(--ink-2)]')}>{brand ? size.hint : size.label}</span>
    </button>
  )
}

export function SizePicker() {
  const { state, changeDoc } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = findSize(state.sizeId)
  const resize = (size: Pick<MockupState, 'sizeId' | 'width' | 'height'>) => changeDoc((d) => resizeDoc(d, size), 'size')

  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} title="Tamaño del lienzo" className={cx('h-11 px-3 flex items-center gap-2.5 rounded-[8px] text-[14px] whitespace-nowrap transition-colors hover:bg-[var(--over)]', open && 'bg-[var(--over)]')}>
        <span aria-hidden className="block rounded-[3px] bg-[rgba(240,240,240,0.36)]" style={swatchSize(state)} />
        {current ? (current.hint ? `${current.label} ${current.hint}` : current.label) : `${state.width} × ${state.height}`}
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="top" width={320} title="Tamaño" align="start" bare dark>
        <div className={cx(css.thinScroll, 'max-h-[min(560px,calc(100vh-190px))]')}>
          <div className="sticky top-0 z-10 bg-[var(--control)] px-2.5 pt-2.5">
            <div className="grid grid-cols-[1fr_8px_1fr] items-center gap-2">
              <Dimension label="Ancho" value={state.width} onCommit={(width) => resize({ sizeId: 'custom', width, height: state.height })} />
              <span aria-hidden className="text-center text-[14px] text-[var(--ink-3)]">
                ×
              </span>
              <Dimension label="Alto" value={state.height} onCommit={(height) => resize({ sizeId: 'custom', width: state.width, height })} />
            </div>
            <div className="px-1.5 pt-[9px]">
              <Divider />
            </div>
          </div>
          <div className="px-4 pt-[26px] pb-5 grid gap-5">
            {SIZE_GROUPS.map((group, i) => {
              const brand = BRANDS[group.id]
              const Logo = brand?.icon
              return (
                <Fragment key={group.id}>
                  {i > 0 && <Divider />}
                  <section aria-label={group.label}>
                    {Logo && (
                      <h3 className="mb-[18px] flex items-center gap-2 px-1 text-[16px] font-medium leading-[22px]">
                        <Logo size={20} color={brand.color} />
                        {group.label}
                      </h3>
                    )}
                    <div className="grid grid-cols-3 items-end gap-x-2 gap-y-[13px]">
                      {group.sizes.map((size) => (
                        <SizeTile key={size.id} size={size} brand={brand} active={state.sizeId === size.id} onPick={() => resize({ sizeId: size.id, width: size.width, height: size.height })} />
                      ))}
                    </div>
                  </section>
                </Fragment>
              )
            })}
          </div>
        </div>
      </Popover>
    </>
  )
}
