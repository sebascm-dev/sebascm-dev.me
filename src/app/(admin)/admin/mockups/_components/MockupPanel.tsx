'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import { IconChevronUp, IconDots, IconPhotoPlus, IconPlus, IconSelector, IconSparkles, IconTrash } from '@tabler/icons-react'
import {
  BORDERS,
  DEVICE_COMBOS,
  EMPTY_MEDIA,
  STYLES,
  applyCombo,
  buildShadow,
  deviceForSlot,
  findDevice,
  formatScreen,
  setDeviceCount,
  shadowModeFor,
  shadowModesFor,
  type BorderId,
  type ShadowMode,
  type StyleId,
} from '@/lib/mockup'
import { DevicePicker, DeviceThumb } from './DevicePicker'
import { MockupCanvas } from './MockupCanvas'
import { buildShell } from './shells'
import { Divider, HideDelete, MoreButton, Pad, Popover, RING, Section, Segmented, Slider, Tile, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'
import { WindowSettings } from './WindowSettings'

/** Styles visible before asking for the rest; the last seat unfolds them. */
const STYLE_PREVIEW = 8

const PAPER = 'linear-gradient(100deg, #8e8e93, #dcdce0 80%)'
/** Glass only shows over something. */
const STRIPES = 'repeating-linear-gradient(118deg, #ff9a2b 0 4px, #d65a05 7px, #a83e00 9px, #ff8412 13px)'
const SEE_THROUGH: StyleId[] = ['liquid', 'clear', 'outline', 'inset-light', 'inset-dark']

/** Bottom left corner of a card: what the styles and the shadows change. */
function Corner({ backdrop, children, style }: { backdrop: string; children?: ReactNode; style: CSSProperties }) {
  return (
    <span className="absolute inset-0" style={{ background: backdrop }}>
      <span className="absolute" style={{ inset: '-40px -40px 14px 15px', ...style }}>
        {children}
      </span>
    </span>
  )
}

function StylePicture({ id }: { id: StyleId }) {
  const shell = buildShell(id, 11)
  const padding = shell?.padding ?? 0
  return (
    <Corner
      backdrop={SEE_THROUGH.includes(id) ? STRIPES : PAPER}
      style={{ padding, borderRadius: 9 + padding, background: shell?.background, boxShadow: [shell?.inset, shell?.outer].filter(Boolean).join(', ') || undefined }}
    >
      <span className="block w-full h-full rounded-[9px]" style={{ background: 'linear-gradient(20deg, #e4e4e7, #fafafa 60%)' }} />
    </Corner>
  )
}

/** Backdrop of each shadow, chosen so that it can be told apart. */
const SHADOW_BACKDROP: Record<ShadowMode, string> = {
  none: 'linear-gradient(100deg, #d3d7e0, #e6e9f0 80%)',
  spread: 'linear-gradient(100deg, #a9acb4, #e0e3ea 80%)',
  hug: 'linear-gradient(100deg, #c2c5cd, #e6e9f0 80%)',
  realistic: 'linear-gradient(115deg, #ffb43a, #ff7a12 45%, #e24d00)',
  adaptive: 'linear-gradient(100deg, #f1d9d6, #ead2d4)',
}

function ShadowPicture({ mode }: { mode: ShadowMode }) {
  return (
    <Corner
      backdrop={SHADOW_BACKDROP[mode]}
      style={{
        borderRadius: mode === 'realistic' ? 3 : 8,
        background: mode === 'adaptive' ? 'linear-gradient(30deg, #ff5a3c, #ff8d6b 40%, #ffd0bd 75%)' : '#ffffff',
        boxShadow: buildShadow(mode, mode === 'adaptive' ? 65 : 60, '#ff5a3c', mode === 'spread' ? 2.6 : 4.5),
      }}
    />
  )
}

const CORNERS: Record<BorderId, string> = { sharp: 'M4 20V4H20', curved: 'M4 20V11a7 7 0 0 1 7-7h9', round: 'M4 20C4 11.2 11.2 4 20 4' }

function BorderOption({ id, label }: { id: BorderId; label: string }) {
  return (
    <span className="grid justify-items-center gap-1">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d={CORNERS[id]} />
      </svg>
      <span className="text-[11px] font-normal">{label}</span>
    </span>
  )
}

function CombosButton() {
  const { setState, slide, state, setActiveSlot } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  return (
    <>
      <WideButton ref={ref} onClick={toggle} active={open} aria-haspopup="dialog">
        <IconSparkles size={15} />
        Combinaciones
      </WideButton>
      <Popover open={open} onClose={close} anchor={ref} side="over" width={440} title="Combinaciones de dispositivos">
        <div className="grid grid-cols-2 gap-2">
          {DEVICE_COMBOS.map((combo) => {
            const applied = applyCombo(state, combo)
            return (
              <button
                key={combo.id}
                type="button"
                onClick={() => {
                  setState((s) => applyCombo(s, combo))
                  setActiveSlot(0)
                }}
                className={cx('p-3 text-left rounded-[14px] bg-[var(--control)] hover:bg-[#141414]', state.arrangementId === combo.arrangementId && RING)}
              >
                <span className="block truncate text-[13px]">{combo.label}</span>
                <span className="block text-[10px] leading-4 text-[var(--ink-3)]">{combo.devices.length} dispositivos</span>
                <span className="mt-2 block rounded-[8px] overflow-hidden pointer-events-none" aria-hidden>
                  <MockupCanvas
                    slide={{ ...slide, state: { ...applied, width: 1600, height: 1000, backgroundId: 'transparent', texts: [], watermarkEnabled: false, vfx: 'none', sceneId: 'none', portraitMode: 'none', noise: 0, vignette: 0, hasMockup: true, hideMockup: false } }}
                    width={178}
                    preview
                    empty="wallpaper"
                  />
                </span>
              </button>
            )
          })}
        </div>
      </Popover>
    </>
  )
}

function DeviceButton() {
  const { state, activeSlot } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = deviceForSlot(state, activeSlot)
  const device = findDevice(current.deviceId)
  const variant = device.variants.find((v) => v.id === current.variantId) ?? device.variants[0]
  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className="w-full h-12 px-2 flex items-center gap-2.5 rounded-[13px] bg-[var(--control)] text-left transition-colors hover:bg-[#141414]">
        <span className="shrink-0 rounded-[7px] bg-[#1f1f1f] p-0.5">
          <DeviceThumb device={device} variant={variant} width={30} height={28} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] leading-[18px]">{device.label}</span>
          <span className="block truncate text-[10px] leading-[13px] text-[var(--ink-3)]">{formatScreen(device)}</span>
        </span>
        <IconSelector size={15} className="shrink-0 text-[var(--ink-3)]" />
      </button>
      <DevicePicker open={open} onClose={close} anchor={ref} />
    </>
  )
}

function MediaField() {
  const { slide, activeSlot, loadScreenshot, clearScreenshot } = useStudio()
  const { input, open } = useFilePicker((file) => loadScreenshot(file))
  const media = slide.media[activeSlot]
  return (
    <div className="relative group">
      {input}
      <button type="button" onClick={open} className="w-full h-[100px] grid place-items-center rounded-[13px] bg-[var(--control)] transition-colors hover:bg-[#141414]">
        {media.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory data URL
          <img src={media.thumb} alt="Captura elegida" className="max-w-[130px] max-h-[80px] rounded-[5px] shadow-[0_4px_14px_rgba(0,0,0,0.5)]" />
        ) : (
          <span className="w-[101px] h-[76px] grid place-items-center rounded-[5px] bg-[var(--active)] text-[var(--ink-2)]">
            <IconPlus size={20} />
          </span>
        )}
        <span className="sr-only">{media.thumb ? 'Cambiar la captura' : 'Elegir una captura'}</span>
      </button>
      {media.thumb && (
        <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button type="button" title="Quitar la captura" aria-label="Quitar la captura" onClick={() => clearScreenshot(activeSlot)} className="size-7 grid place-items-center rounded-full bg-black/70 hover:bg-[#ff4444]">
            <IconTrash size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

/** One button per device of the composition, to choose which one is edited. */
function SlotPicker() {
  const { slide, state, activeSlot, setActiveSlot } = useStudio()
  if (state.count === 1) return null
  return (
    <div role="radiogroup" aria-label="Dispositivo que editas" className="grid grid-flow-col auto-cols-fr gap-2">
      {Array.from({ length: state.count }, (_, i) => {
        const ref = deviceForSlot(state, i)
        const device = findDevice(ref.deviceId)
        return (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={i === activeSlot}
            title={`${i + 1}. ${device.label}`}
            aria-label={`${i + 1}. ${device.label}`}
            onClick={() => setActiveSlot(i)}
            className={cx('h-[52px] grid place-items-center rounded-[13px] transition-colors', i === activeSlot ? 'bg-[#f0f0f0]' : 'bg-[var(--control)] hover:bg-[#141414]')}
          >
            <DeviceThumb device={device} variant={device.variants.find((v) => v.id === ref.variantId) ?? device.variants[0]} image={slide.media[i].thumb} imageAspect={slide.media[i].aspect} width={46} height={38} />
          </button>
        )
      })}
    </div>
  )
}

export function MockupPanel() {
  const { state, update, setState, activeSlot, updateSlide } = useStudio()
  const [allStyles, setAllStyles] = useState(false)

  if (!state.hasMockup) {
    return (
      <div className="h-full min-h-72 grid place-content-center justify-items-center gap-2 text-center">
        <IconPhotoPlus size={30} className="text-[var(--mockup)]" />
        <p className="text-[14px]">Mockup</p>
        <p className="max-w-40 text-[12px] leading-4 text-[var(--ink-3)]">Esta diapositiva solo lleva texto.</p>
        <button type="button" onClick={() => update({ hasMockup: true, hideMockup: false })} className="mt-2 h-8 px-4 rounded-full bg-[var(--mockup)] text-[13px] text-white hover:brightness-110">
          + Añadir
        </button>
      </div>
    )
  }

  const kind = findDevice(deviceForSlot(state, activeSlot).deviceId).kind
  const shadowMode = shadowModeFor(kind, state.shadowMode)
  const unfolded = allStyles || STYLES.findIndex((s) => s.id === state.styleId) >= STYLE_PREVIEW

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid gap-2">
        <CombosButton />
        <SlotPicker />
      </div>
      <Section title="Dispositivo">
        <DeviceButton />
      </Section>
      <Section title="Captura">
        <MediaField />
      </Section>

      {kind === 'browser' && <WindowSettings />}

      {kind === 'screenshot' && (
        <Section title="Estilo">
          <div className="grid grid-cols-3 items-start gap-x-2 gap-y-2.5">
            {(unfolded ? STYLES : STYLES.slice(0, STYLE_PREVIEW)).map((style) => (
              <Tile key={style.id} label={style.label} active={state.styleId === style.id} onClick={() => update({ styleId: style.id })}>
                <StylePicture id={style.id} />
              </Tile>
            ))}
            {/* Nothing to fold while the chosen style is one of the rest. */}
            {(!unfolded || allStyles) && (
              <Tile title={unfolded ? 'Ver menos estilos' : 'Ver todos los estilos'} onClick={() => setAllStyles(!unfolded)} className="!grid place-items-center text-[var(--ink-2)]">
                {unfolded ? <IconChevronUp size={18} /> : <IconDots size={18} />}
              </Tile>
            )}
          </div>
        </Section>
      )}

      <Divider />

      {(kind === 'screenshot' || kind === 'resting') && (
        <Section title="Borde">
          <Segmented
            label="Forma de las esquinas"
            height={56}
            options={BORDERS.map((b) => ({ id: b.id as BorderId | null, label: <BorderOption id={b.id} label={b.label} />, title: b.label }))}
            value={BORDERS.find((b) => b.radius === state.radius)?.id ?? null}
            onChange={(id) => id && update({ borderId: id, radius: BORDERS.find((b) => b.id === id)!.radius })}
          />
          <Slider label="Radio" variant="knob" min={0} max={60} value={state.radius} reset={20} onChange={(radius) => update({ radius })} />
        </Section>
      )}

      <Section
        title="Sombra"
        action={
          <MoreButton title="Luz" width={224}>
            <Pad
              label="Dirección de la luz"
              x={0.5 + state.lightX / 2}
              y={0.5 + state.lightY / 2}
              onMove={(x, y) => update({ lightX: Math.round((x - 0.5) * 200) / 100, lightY: Math.round((y - 0.5) * 200) / 100 })}
              onReset={() => update({ lightX: 0, lightY: -0.4 })}
              className="h-[150px] rounded-[14px]"
              style={{ background: `radial-gradient(circle at ${50 + state.lightX * 50}% ${50 + state.lightY * 50}%, #4a4a4e, #121213 70%)` }}
            >
              <span className="absolute left-1/2 top-1/2 size-12 -ml-6 -mt-6 rounded-[10px] bg-[#77777c]" style={{ boxShadow: buildShadow('spread', 60, null, 3, { x: state.lightX, y: state.lightY }) }} />
            </Pad>
            <p className="text-[11px] leading-4 text-[var(--ink-3)]">Arrastra la luz: la sombra cae al otro lado.</p>
            <Section title="Reflejo en la pantalla">
              <Slider label="Intensidad" min={0} max={100} value={state.lightIntensity} reset={0} onChange={(lightIntensity) => update({ lightIntensity })} />
              <Slider label="Ángulo" min={0} max={360} value={state.lightAngle} reset={135} format={(v) => `${v}°`} onChange={(lightAngle) => update({ lightAngle })} />
            </Section>
          </MoreButton>
        }
      >
        <div className="grid grid-cols-4 gap-2">
          {shadowModesFor(kind).map((mode) => (
            <Tile key={mode.id} label={mode.label} active={shadowMode === mode.id} onClick={() => update({ shadowMode: mode.id })}>
              <ShadowPicture mode={mode.id} />
            </Tile>
          ))}
        </div>
        <Slider label="Opacidad" min={0} max={100} value={state.shadowOpacity} reset={40} onChange={(shadowOpacity) => update({ shadowOpacity })} />
      </Section>

      <Divider />
      <HideDelete
        hidden={state.hideMockup}
        onToggle={() => update({ hideMockup: !state.hideMockup })}
        onDelete={() => {
          if (state.count > 1) {
            // Removing one device of several keeps the others and their images.
            updateSlide((s) => {
              const media = s.media.filter((_, i) => i !== activeSlot)
              const slotDevices = Array.from({ length: s.state.count }, (_, i) => deviceForSlot(s.state, i)).filter((_, i) => i !== activeSlot)
              const count = (s.state.count - 1) as 1 | 2
              const next = setDeviceCount({ ...s.state, ...slotDevices[0], slotDevices }, count)
              return { ...s, media: [...media, EMPTY_MEDIA], state: count === 1 ? { ...next, slotDevices: [] } : next }
            })
          } else setState((s) => ({ ...s, hasMockup: false }))
        }}
      />
    </div>
  )
}
