'use client'

import { memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { IconChevronLeft, IconChevronRight, IconDeviceDesktop, IconDeviceIpad, IconDeviceLaptop, IconDeviceMobile, IconDeviceWatch, IconLayoutGridFilled } from '@tabler/icons-react'
import { DEVICES, DEVICE_CATEGORIES, STYLES, deviceForSlot, findVariant, formatScreen, setSlotDevice, type DeviceCategoryId, type DevicePreset, type DeviceVariant, type StyleId } from '@/lib/mockup'
import { DeviceThumb, FinishPicture } from './DeviceThumb'
import { StylePicture } from './pictures'
import css from './studio.module.css'
import { Popover, cx } from './ui'
import { useStudio } from './useStudio'

type Filter = 'all' | DeviceCategoryId

const FILTERS: { id: Filter; icon: ReactNode; name: string }[] = [
  { id: 'all', icon: <IconLayoutGridFilled size={16} />, name: 'Todos' },
  { id: 'phone', icon: <IconDeviceMobile size={19} />, name: 'Móviles' },
  { id: 'tablet', icon: <IconDeviceIpad size={19} />, name: 'Tabletas' },
  { id: 'laptop', icon: <IconDeviceLaptop size={19} />, name: 'Portátiles' },
  { id: 'desktop', icon: <IconDeviceDesktop size={19} />, name: 'Escritorio' },
  { id: 'watch', icon: <IconDeviceWatch size={19} />, name: 'Relojes' },
]

type Group = { id: string; label: string; devices: DevicePreset[] }

/** Every device, by series. */
const SERIES: Group[] = DEVICE_CATEGORIES.flatMap(({ id, label }) => {
  const devices = DEVICES.filter((d) => d.category === id)
  const names = [...new Set(devices.map((d) => d.series ?? label))]
  return names.map((name) => ({ id: `${id}-${name}`, label: name, devices: devices.filter((d) => (d.series ?? label) === name) }))
})
/** The ones of a kind together, in the order of the catalogue. */
const groupsOf = (filter: Filter): Group[] => (filter === 'all' ? SERIES : [{ id: filter, label: '', devices: DEVICES.filter((d) => d.category === filter) }])

// ─── Card ───────────────────────────────────────────────────────────────────

const CARD = { width: 196, height: 294 }
/** Letters of a name that leave room for the label next to it, and that fit in the card. */
const NAME = { withLabel: 17, whole: 19 }
/** Finishes a card shows before «+N». */
const FINISHES = 3

/** Room for the picture of a finish. */
const FINISH = { width: 40, height: 30 }

type Picked = { variantId: string; styleId: StyleId }

function FinishButton({ label, selected, onClick, children }: { label: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      style={FINISH}
      className={cx('relative shrink-0 overflow-hidden rounded-[6px] bg-[#111] transition-shadow', selected ? 'shadow-[0_0_0_1.5px_#f0f0f0]' : 'shadow-[0_0_0_1px_rgba(240,240,240,0.1)] hover:shadow-[0_0_0_1px_rgba(240,240,240,0.4)]')}
    >
      {children}
    </button>
  )
}

/** The finishes of a device: its colours, the windows of a browser or the styles of a screenshot. */
function Finishes({ device, picked, onPick }: { device: DevicePreset; picked: Picked | null; onPick: (device: DevicePreset, finish: Partial<Picked>) => void }) {
  const [all, setAll] = useState(false)
  const styled = device.kind === 'screenshot'
  const options: { id: string; label: string }[] = styled ? STYLES : device.variants
  if (options.length < 2) return null
  const chosen = picked ? (styled ? picked.styleId : picked.variantId) : null
  const rest = options.length - FINISHES
  const shown = all || rest <= 1 ? options : options.slice(0, FINISHES)
  return (
    <div className={cx('absolute inset-x-3 bottom-3 flex flex-wrap gap-1', all && 'rounded-[8px] bg-[var(--over)] shadow-[0_0_0_4px_var(--over),0_-14px_14px_4px_var(--over)]')} onPointerLeave={() => setAll(false)}>
      {shown.map((option) => (
        <FinishButton key={option.id} label={`${device.label}, ${option.label}`} selected={option.id === chosen} onClick={() => onPick(device, styled ? { styleId: option.id as StyleId } : { variantId: option.id })}>
          {styled ? (
            <span className="absolute left-0 top-0 origin-top-left" style={{ width: 64, height: 48, transform: 'scale(0.625)' }}>
              <StylePicture id={option.id as StyleId} />
            </span>
          ) : (
            <FinishPicture device={device} variant={option as DeviceVariant} width={FINISH.width} />
          )}
        </FinishButton>
      ))}
      {shown.length < options.length && (
        <button type="button" onClick={() => setAll(true)} aria-label={`Ver los ${options.length} acabados de ${device.label}`} className="h-[30px] w-10 rounded-[6px] border border-[rgba(240,240,240,0.09)] text-[12px] text-[var(--ink-2)] transition-colors hover:border-[rgba(240,240,240,0.3)] hover:text-[var(--ink)]">
          +{rest}
        </button>
      )}
    </div>
  )
}

const DeviceCard = memo(function DeviceCard({ device, picked, onPick }: { device: DevicePreset; /** Its finish when it is the device in use. */ picked: Picked | null; onPick: (device: DevicePreset, finish: Partial<Picked>) => void }) {
  const variant = findVariant(device, picked?.variantId)
  const letters = device.label.length
  const label = device.isNew && <span className="-mr-1.5 shrink-0 px-[5px] rounded-[5px] bg-[#f0f0f0] text-[10px] leading-[17px] font-medium text-[#0e0e0e]">Nuevo</span>
  return (
    <div
      className={cx('relative shrink-0 rounded-[10px] bg-[var(--panel)] transition-[background-color,box-shadow] hover:bg-[var(--over)]', picked ? 'shadow-[0_0_0_1.5px_#f0f0f0]' : 'shadow-[inset_0_0_0_1px_var(--ds-line-soft)]')}
      style={{ minWidth: CARD.width, height: CARD.height, contentVisibility: 'auto', containIntrinsicSize: `${CARD.width}px ${CARD.height}px` }}
    >
      <button type="button" onClick={() => onPick(device, {})} aria-pressed={Boolean(picked)} className="absolute inset-0 rounded-[12px] px-[13px] pt-3.5 flex flex-col items-start text-left">
        <span className="w-full flex items-center gap-1">
          <span className={cx('min-w-0 flex-1 truncate leading-[22px]', letters > NAME.whole ? 'text-[12.2px] tracking-[-0.02em]' : 'text-[15.5px] tracking-[-0.01em]')}>{device.label}</span>
          {letters <= NAME.withLabel && label}
        </span>
        <span className="w-full h-4 flex items-center justify-between text-[11px] text-[var(--ink-3)]">
          {formatScreen(device)}
          {letters > NAME.withLabel && label}
        </span>
        <span className="mt-3 w-full grid place-items-center">
          <DeviceThumb device={device} variant={variant} width={164} height={156} />
        </span>
      </button>
      <Finishes device={device} picked={picked} onPick={onPick} />
    </div>
  )
})

// ─── Rows ───────────────────────────────────────────────────────────────────

/** Cards side by side: they slide with the wheel, by touch or with the arrows at both ends. */
function CardRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })
  const measure = useCallback(() => {
    const node = ref.current
    if (!node) return
    const next = { start: node.scrollLeft < 4, end: node.scrollLeft > node.scrollWidth - node.clientWidth - 4 }
    setEnds((e) => (e.start === next.start && e.end === next.end ? e : next))
  }, [])
  useLayoutEffect(measure, [measure, children])
  const slide = (direction: 1 | -1) => ref.current?.scrollBy({ left: direction * (CARD.width + 8) * 2, behavior: 'smooth' })
  const arrow = 'absolute top-1/2 -mt-4 size-8 grid place-items-center rounded-full bg-[#f0f0f0] text-[#0e0e0e] shadow-[0_4px_16px_rgba(0,0,0,0.6)] opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100'
  return (
    <div className="group/row relative">
      <div ref={ref} onScroll={measure} className={cx(css.row, 'flex gap-2 overflow-x-auto px-4 py-0.5')}>
        {children}
      </div>
      {!ends.start && (
        <button type="button" aria-label="Anteriores" onClick={() => slide(-1)} className={cx(arrow, 'left-2')}>
          <IconChevronLeft size={18} />
        </button>
      )}
      {!ends.end && (
        <button type="button" aria-label="Siguientes" onClick={() => slide(1)} className={cx(arrow, 'right-2')}>
          <IconChevronRight size={18} />
        </button>
      )}
    </div>
  )
}

export function DevicePicker({ open, onClose, anchor }: { open: boolean; onClose: () => void; anchor: RefObject<HTMLElement | null> }) {
  return (
    <Popover open={open} onClose={onClose} anchor={anchor} side="over" width={440} title="Dispositivo" bare dark>
      <Catalogue />
    </Popover>
  )
}

function Catalogue() {
  const { state, setState, activeSlot } = useStudio()
  const [filter, setFilter] = useState<Filter>('all')
  const [unfolded, setUnfolded] = useState<string[]>([])
  const top = useRef<HTMLDivElement>(null)
  const current = deviceForSlot(state, activeSlot)

  const pick = useCallback(
    (device: DevicePreset, { variantId, styleId }: Partial<Picked>) =>
      setState((s) => {
        const slot = deviceForSlot(s, activeSlot)
        const kept = slot.deviceId === device.id ? slot.variantId : device.variants[0].id
        return { ...setSlotDevice(s, activeSlot, { deviceId: device.id, variantId: variantId ?? kept, landscape: slot.landscape }), ...(styleId && { styleId }) }
      }),
    [setState, activeSlot],
  )

  return (
    <div ref={top} className="min-h-[calc(100vh-144px)]">
      <div role="radiogroup" aria-label="Tipo de dispositivo" className="sticky top-0 z-[2] flex gap-1.5 px-4 pt-4 pb-6 bg-[linear-gradient(#000_calc(100%-20px),transparent)]">
        {FILTERS.map(({ id, icon, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={filter === id}
            title={name}
            aria-label={name}
            onClick={() => {
              setFilter(id)
              top.current?.closest('[data-popover]')?.scrollTo({ top: 0 })
            }}
            className={cx('h-9 px-4 flex items-center rounded-[8px] text-[14px] transition-colors', filter === id ? 'bg-[var(--active)] text-[var(--ink)]' : 'bg-white/[0.06] text-[var(--ink-2)] hover:bg-white/[0.1] hover:text-[var(--ink)]')}
          >
            {icon}
            {/* The name unfolds next to the icon of the one in use. */}
            <span className={cx('grid transition-[grid-template-columns] duration-200', filter === id ? 'grid-cols-[1fr]' : 'grid-cols-[0fr]')}>
              <span className="overflow-hidden">
                <span className="pl-1.5">{name}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-7 pb-5">
        {groupsOf(filter).map((group) => {
          const all = filter !== 'all' || unfolded.includes(group.id)
          const cards = group.devices.map((device) => (
            <DeviceCard key={device.id} device={device} picked={device.id === current.deviceId ? { variantId: current.variantId, styleId: state.styleId } : null} onPick={pick} />
          ))
          return (
            <section key={group.id} className="min-w-0 grid grid-cols-1 gap-3">
              {filter === 'all' && (
                <div className="h-7 px-4 flex items-center justify-between">
                  <h3 className="text-[16px] font-medium">{group.label}</h3>
                  {group.devices.length > 2 && (
                    <button type="button" aria-expanded={all} onClick={() => setUnfolded((u) => (all ? u.filter((id) => id !== group.id) : [...u, group.id]))} className="h-7 px-3 rounded-[6px] bg-[var(--over)] text-[12px] text-[var(--ink-2)] transition-colors hover:bg-[var(--active)] hover:text-[var(--ink)]">
                      {all ? 'Ver menos' : 'Ver todos'}
                    </button>
                  )}
                </div>
              )}
              {all ? <div className="px-4 grid grid-cols-2 gap-2">{cards}</div> : <CardRow>{cards}</CardRow>}
            </section>
          )
        })}
      </div>
    </div>
  )
}
