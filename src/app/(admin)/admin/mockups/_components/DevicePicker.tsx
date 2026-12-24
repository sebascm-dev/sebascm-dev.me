'use client'

import { memo, useCallback, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { IconChevronLeft, IconChevronRight, IconDeviceDesktop, IconDeviceIpad, IconDeviceLaptop, IconDeviceMobile, IconDeviceWatch, IconLayoutGridFilled } from '@tabler/icons-react'
import {
  DEFAULT_WINDOW,
  DEVICES,
  DEVICE_CATEGORIES,
  STYLES,
  deviceForSlot,
  formatScreen,
  mockupAspect,
  mockupEm,
  setSlotDevice,
  windowRadius,
  type DeviceCategoryId,
  type DeviceKind,
  type DevicePreset,
  type DeviceVariant,
  type StyleId,
} from '@/lib/mockup'
import { DeviceFrame } from './DeviceFrame'
import { StylePicture } from './pictures'
import { buildWindowShell } from './shells'
import css from './studio.module.css'
import { Popover, cx } from './ui'
import { useStudio } from './useStudio'

/** Drawing of a device that fits a box, or as wide as asked when no height is given. */
export function DeviceThumb({ device, variant, landscape = false, image = null, imageAspect = null, width, height }: { device: DevicePreset; variant: DeviceVariant; landscape?: boolean; image?: string | null; imageAspect?: number | null; width: number; height?: number }) {
  const aspect = mockupAspect(device, imageAspect, { ...DEFAULT_WINDOW, variantId: variant.id, landscape })
  const own = height ? Math.min(width, height * aspect) : width
  const em = mockupEm(own, aspect)
  const browser = device.kind === 'browser'
  const shell = browser ? buildWindowShell(variant.id, em) : null
  const radius = browser ? windowRadius(variant.id, DEFAULT_WINDOW.scale) * own : own * 0.03
  return (
    <span aria-hidden className="grid place-items-center pointer-events-none" style={{ width, height }}>
      <span className="block box-content" style={{ width: own, padding: shell?.padding, background: shell?.background, borderRadius: radius + (shell?.padding ?? 0) }}>
        <DeviceFrame device={device} variant={variant} landscape={landscape} image={image} radius={device.kind === 'resting' ? `${radius}px ${radius}px 0 0` : radius} em={em} shadow="none" light="none" empty="wallpaper" />
      </span>
    </span>
  )
}

type Filter = 'all' | DeviceCategoryId

const FILTERS: { id: Filter; icon: ReactNode; title: string }[] = [
  { id: 'all', icon: <IconLayoutGridFilled size={16} />, title: 'Todos los dispositivos' },
  { id: 'phone', icon: <IconDeviceMobile size={19} />, title: 'Móviles' },
  { id: 'tablet', icon: <IconDeviceIpad size={19} />, title: 'Tabletas' },
  { id: 'laptop', icon: <IconDeviceLaptop size={19} />, title: 'Portátiles' },
  { id: 'desktop', icon: <IconDeviceDesktop size={19} />, title: 'Escritorio' },
  { id: 'watch', icon: <IconDeviceWatch size={19} />, title: 'Relojes' },
]

type Group = { id: string; label: string; category: DeviceCategoryId; devices: DevicePreset[] }

const GROUPS: Group[] = DEVICE_CATEGORIES.flatMap(({ id, label }) => {
  const devices = DEVICES.filter((d) => d.category === id)
  const series = [...new Set(devices.map((d) => d.series ?? label))]
  return series.map((name) => ({ id: `${id}-${name}`, label: name, category: id, devices: devices.filter((d) => (d.series ?? label) === name) }))
})

// ─── Card ───────────────────────────────────────────────────────────────────

const CARD = { width: 196, height: 294 }
/** Finishes a card shows before «+N». */
const FINISHES = 3

/** How big a device is drawn in the picture of a finish, where only its top shows. */
const PEEK: Record<DeviceKind, { width: number; top: number }> = {
  screenshot: { width: 40, top: 0 },
  resting: { width: 40, top: 0 },
  browser: { width: 66, top: 8 },
  phone: { width: 25, top: 6 },
  fold: { width: 32, top: 6 },
  tablet: { width: 30, top: 6 },
  laptop: { width: 34, top: 6 },
  desktop: { width: 32, top: 5 },
  watch: { width: 24, top: -1 },
}

type Picked = { variantId: string; styleId: StyleId }

function FinishButton({ label, selected, onClick, children }: { label: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={cx('relative h-[30px] w-10 shrink-0 overflow-hidden rounded-[9px] bg-[#111] transition-shadow', selected ? 'shadow-[0_0_0_1.5px_#f0f0f0]' : 'shadow-[0_0_0_1px_rgba(240,240,240,0.1)] hover:shadow-[0_0_0_1px_rgba(240,240,240,0.4)]')}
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
  const peek = PEEK[device.kind]
  return (
    <div className={cx('absolute inset-x-3 bottom-3 flex flex-wrap justify-center gap-1', all && 'rounded-[10px] bg-[#1b1b1b] shadow-[0_0_0_4px_#1b1b1b,0_-14px_14px_4px_#1b1b1b]')} onPointerLeave={() => setAll(false)}>
      {shown.map((option) => (
        <FinishButton key={option.id} label={`${device.label}, ${option.label}`} selected={option.id === chosen} onClick={() => onPick(device, styled ? { styleId: option.id as StyleId } : { variantId: option.id })}>
          {styled ? (
            <span className="absolute left-0 top-0 origin-top-left" style={{ width: 64, height: 48, transform: 'scale(0.625)' }}>
              <StylePicture id={option.id as StyleId} />
            </span>
          ) : (
            <span className="absolute" style={{ left: device.kind === 'browser' ? 8 : (40 - peek.width) / 2, top: peek.top, width: peek.width }}>
              <DeviceThumb device={device} variant={option as DeviceVariant} width={peek.width} />
            </span>
          )}
        </FinishButton>
      ))}
      {shown.length < options.length && (
        <button type="button" onClick={() => setAll(true)} aria-label={`Ver los ${options.length} acabados de ${device.label}`} className="h-[30px] px-1 text-[12px] text-[var(--ink-2)] hover:text-[var(--ink)]">
          +{rest}
        </button>
      )}
    </div>
  )
}

const DeviceCard = memo(function DeviceCard({ device, picked, onPick }: { device: DevicePreset; /** Its finish when it is the device in use. */ picked: Picked | null; onPick: (device: DevicePreset, finish: Partial<Picked>) => void }) {
  const variant = device.variants.find((v) => v.id === picked?.variantId) ?? device.variants[0]
  return (
    <div
      className={cx('relative shrink-0 rounded-[18px] bg-[#1b1b1b] transition-[background-color,box-shadow] hover:bg-[#202020]', picked && 'shadow-[0_0_0_1.5px_#f0f0f0]')}
      style={{ minWidth: CARD.width, height: CARD.height, contentVisibility: 'auto', containIntrinsicSize: `${CARD.width}px ${CARD.height}px` }}
    >
      <button type="button" onClick={() => onPick(device, {})} aria-pressed={Boolean(picked)} className="absolute inset-0 rounded-[18px] p-4 pt-3.5 flex flex-col items-start text-left">
        <span className="w-full truncate text-[16px] leading-[22px]">{device.label}</span>
        <span className="w-full flex items-center justify-between text-[11px] leading-4 text-[var(--ink-3)]">
          {formatScreen(device)}
          {device.isNew && <span className="px-1.5 rounded-full bg-[#f0f0f0] text-[10px] text-[#0e0e0e]">Nuevo</span>}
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
    <Popover open={open} onClose={onClose} anchor={anchor} side="over" width={440} title="Dispositivo" bare>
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
  const groups = GROUPS.filter((g) => filter === 'all' || g.category === filter)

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
    <div ref={top} className="min-h-[calc(100vh-130px)] rounded-[20px] bg-[#111]">
      <div role="radiogroup" aria-label="Tipo de dispositivo" className="sticky top-0 z-[2] flex gap-1.5 px-4 pt-4 pb-6 rounded-t-[20px] bg-[linear-gradient(#111_calc(100%-20px),transparent)]">
        {FILTERS.map(({ id, icon, title }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={filter === id}
            title={title}
            aria-label={title}
            onClick={() => {
              setFilter(id)
              top.current?.closest('[data-popover]')?.scrollTo({ top: 0 })
            }}
            className={cx('h-9 grid grid-flow-col place-content-center items-center gap-1.5 rounded-full text-[14px] transition-colors', id === 'all' ? 'w-[104px]' : 'w-[54px]', filter === id ? 'bg-[#f0f0f0] text-[#0e0e0e]' : 'bg-[#1f1f1f] text-[var(--ink-2)] hover:bg-[#292929] hover:text-[var(--ink)]')}
          >
            {icon}
            {id === 'all' && 'Todos'}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-7 pb-5">
        {groups.map((group) => {
          const all = filter !== 'all' || unfolded.includes(group.id)
          const cards = group.devices.map((device) => (
            <DeviceCard key={device.id} device={device} picked={device.id === current.deviceId ? { variantId: current.variantId, styleId: state.styleId } : null} onPick={pick} />
          ))
          return (
            <section key={group.id} className="min-w-0 grid grid-cols-1 gap-3">
              {(filter === 'all' || groups.length > 1) && (
                <div className="h-7 px-4 flex items-center justify-between">
                  <h3 className="text-[16px] font-medium">{group.label}</h3>
                  {filter === 'all' && group.devices.length > 2 && (
                    <button type="button" aria-expanded={all} onClick={() => setUnfolded((u) => (all ? u.filter((id) => id !== group.id) : [...u, group.id]))} className="h-7 px-3 rounded-full bg-[#1f1f1f] text-[12px] text-[var(--ink-2)] transition-colors hover:bg-[#292929] hover:text-[var(--ink)]">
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
