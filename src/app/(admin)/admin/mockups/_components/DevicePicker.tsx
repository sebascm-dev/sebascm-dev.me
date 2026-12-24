'use client'

import { useMemo, useState, type ReactNode, type RefObject } from 'react'
import { IconCheck, IconDeviceDesktop, IconDeviceIpad, IconDeviceLaptop, IconDeviceMobile, IconDeviceWatch } from '@tabler/icons-react'
import { DEFAULT_WINDOW, DEVICES, DEVICE_CATEGORIES, deviceForSlot, formatScreen, mockupAspect, mockupEm, setSlotDevice, windowRadius, type DeviceCategoryId, type DevicePreset, type DeviceVariant } from '@/lib/mockup'
import { DeviceFrame } from './DeviceFrame'
import { buildWindowShell } from './shells'
import css from './studio.module.css'
import { Popover, Segmented, cx } from './ui'
import { useStudio } from './useStudio'

/** Drawing of a device that fits a box, for cards and buttons. */
export function DeviceThumb({ device, variant, landscape = false, image = null, imageAspect = null, width, height }: { device: DevicePreset; variant: DeviceVariant; landscape?: boolean; image?: string | null; imageAspect?: number | null; width: number; height: number }) {
  const aspect = mockupAspect(device, imageAspect, { ...DEFAULT_WINDOW, variantId: variant.id, landscape })
  const own = Math.min(width, height * aspect)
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

const FILTERS: { id: Filter; label: ReactNode; title: string }[] = [
  { id: 'all', label: 'Todos', title: 'Todos los dispositivos' },
  { id: 'phone', label: <IconDeviceMobile size={17} />, title: 'Móviles' },
  { id: 'tablet', label: <IconDeviceIpad size={17} />, title: 'Tabletas' },
  { id: 'laptop', label: <IconDeviceLaptop size={17} />, title: 'Portátiles' },
  { id: 'desktop', label: <IconDeviceDesktop size={17} />, title: 'Escritorio' },
  { id: 'watch', label: <IconDeviceWatch size={17} />, title: 'Relojes' },
]

/** Cards shown per section before «Ver todos». */
const SECTION_PREVIEW = 4

type Group = { id: string; label: string; category: DeviceCategoryId; devices: DevicePreset[] }

const GROUPS: Group[] = DEVICE_CATEGORIES.flatMap(({ id, label }) => {
  const devices = DEVICES.filter((d) => d.category === id)
  const series = [...new Set(devices.map((d) => d.series ?? label))]
  return series.map((name) => ({ id: `${id}-${name}`, label: name, category: id, devices: devices.filter((d) => (d.series ?? label) === name) }))
})

function DeviceCard({ device, selected, onPick }: { device: DevicePreset; selected: string | null; onPick: (variantId: string) => void }) {
  const variant = device.variants.find((v) => v.id === selected) ?? device.variants[0]
  return (
    <div className={cx('group relative rounded-[14px] bg-[var(--control)] transition-shadow', selected && 'shadow-[0_0_0_2px_var(--panel),0_0_0_3px_#f0f0f0]')}>
      <button type="button" onClick={() => onPick(variant.id)} aria-pressed={Boolean(selected)} className="block w-full p-3 text-left rounded-[14px] hover:bg-[#141414]">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px]">{device.label}</span>
          {device.isNew && <span className="shrink-0 px-1.5 rounded-full bg-[#2c2c2c] text-[9px] leading-4 text-[var(--ink-2)]">Nuevo</span>}
          {selected && <IconCheck size={13} className="ml-auto shrink-0" />}
        </span>
        <span className="block text-[10px] leading-4 text-[var(--ink-3)]">{formatScreen(device)}</span>
        <span className="mt-2 flex justify-center">
          <DeviceThumb device={device} variant={variant} width={150} height={96} />
        </span>
        <span className="block h-6" />
      </button>
      {device.variants.length > 1 && (
        <div className="absolute inset-x-3 bottom-2.5 flex gap-1.5 justify-center">
          {device.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              title={v.label}
              aria-label={`${device.label}, ${v.label}`}
              onClick={() => onPick(v.id)}
              className={cx('size-3.5 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)] transition-transform hover:scale-125', selected === v.id && 'outline outline-1 outline-offset-2 outline-white')}
              style={{ background: v.color }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function DevicePicker({ open, onClose, anchor }: { open: boolean; onClose: () => void; anchor: RefObject<HTMLElement | null> }) {
  const { state, setState, activeSlot } = useStudio()
  const [filter, setFilter] = useState<Filter>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const current = deviceForSlot(state, activeSlot)
  const groups = useMemo(() => GROUPS.filter((g) => filter === 'all' || g.category === filter), [filter])

  return (
    <Popover open={open} onClose={onClose} anchor={anchor} side="over" width={440} title="Dispositivo">
      <Segmented label="Tipo de dispositivo" options={FILTERS} value={filter} onChange={setFilter} />
      <div className={cx(css.scroll, '-mx-3 px-3 pt-1 pb-8 -mb-3 h-[min(860px,calc(100vh-230px))] grid gap-5 content-start')}>
        {groups.map((group) => {
          const all = filter !== 'all' || expanded === group.id
          return (
            <section key={group.id}>
              <div className="h-5 mb-2 flex items-center justify-between text-[13px] text-[var(--ink-2)]">
                <h3>{group.label}</h3>
                {!all && group.devices.length > SECTION_PREVIEW && (
                  <button type="button" onClick={() => setExpanded(group.id)} className="text-[12px] text-[var(--ink-3)] hover:text-[var(--ink)]">
                    Ver los {group.devices.length}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(all ? group.devices : group.devices.slice(0, SECTION_PREVIEW)).map((device) => (
                  <DeviceCard
                    key={device.id}
                    device={device}
                    selected={device.id === current.deviceId ? current.variantId : null}
                    onPick={(variantId) => setState((s) => setSlotDevice(s, activeSlot, { deviceId: device.id, variantId, landscape: current.landscape }))}
                  />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </Popover>
  )
}
