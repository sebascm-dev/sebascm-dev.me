'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { IconChevronUp, IconDots, IconLayoutGridFilled, IconPhotoPlus, IconPlus, IconSelector, IconTrash, IconVideoFilled } from '@tabler/icons-react'
import {
  BORDERS,
  DEVICE_COMBOS,
  STYLES,
  buildShadow,
  canTurn,
  castsShadow,
  comboSlide,
  deviceForSlot,
  deviceRole,
  findDevice,
  formatScreen,
  isCombo,
  removeDevice,
  setSlotDevice,
  shadowModeFor,
  shadowModesFor,
  type BorderId,
  type DeviceCombo,
  type MockupState,
  type ShadowMode,
} from '@/lib/mockup'
import { DevicePicker } from './DevicePicker'
import { DeviceThumb, FinishPicture } from './DeviceThumb'
import { FramingButton } from './Framing'
import { MockupCanvas } from './MockupCanvas'
import { Corner, StylePicture } from './pictures'
import { Divider, HideDelete, MenuItem, MoreButton, Pad, Popover, RING, SCREEN_FILES, Section, Segmented, Slider, Tile, Veiled, WideButton, cx, useFilesPicker, usePopover } from './ui'
import { useStudio } from './useStudio'
import { VideoSettings } from './VideoSettings'
import { WindowSettings } from './WindowSettings'

/** Tiles visible before asking for the rest; the last seat unfolds them. */
const STYLE_PREVIEW = 8
const FINISH_PREVIEW = 5
/** Width of a tile in a row of three. */
const TILE = 62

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

/** Stage of a combo's drawing: the devices and nothing else. */
const COMBO_STAGE: Partial<MockupState> = { width: 1600, height: 880, backgroundId: 'transparent', texts: [], watermarkEnabled: false, vfx: 'none', sceneId: 'none', portraitMode: 'none', noise: 0, vignette: 0 }

function ComboCard({ combo, onPick }: { combo: DeviceCombo; onPick: () => void }) {
  const { slide, state } = useStudio()
  const applied = useMemo(() => {
    const next = comboSlide(slide, combo)
    return { ...next, state: { ...next.state, ...COMBO_STAGE } }
  }, [slide, combo])
  const active = isCombo(state, combo)
  return (
    <button type="button" aria-pressed={active} onClick={onPick} className={cx('h-[132px] flex text-left rounded-[16px] bg-[var(--panel)] transition-colors hover:bg-[#202020]', active && RING)}>
      <span className="w-[155px] shrink-0 p-4 pr-3">
        <span className="block text-[15px] leading-5 font-medium">{combo.label}</span>
        <span className="mt-[3px] block text-[11px] leading-[14px] text-[var(--ink-3)]">{combo.devices.length} dispositivos</span>
      </span>
      <span aria-hidden className="flex-1 grid place-items-center overflow-hidden pointer-events-none">
        <MockupCanvas slide={applied} width={240} preview empty="wallpaper" />
      </span>
    </button>
  )
}

function CombosButton() {
  const { updateSlide, state, activeSlot, setActiveSlot } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const own = deviceRole(deviceForSlot(state, activeSlot))
  const groups = [
    { title: 'Con tu dispositivo', combos: DEVICE_COMBOS.filter((c) => c.devices.some((d) => deviceRole(d) === own)) },
    { title: 'Más combinaciones', combos: DEVICE_COMBOS.filter((c) => !c.devices.some((d) => deviceRole(d) === own)) },
  ].filter((g) => g.combos.length > 0)
  return (
    <>
      <WideButton ref={ref} onClick={toggle} active={open} aria-haspopup="dialog">
        <IconLayoutGridFilled size={14} />
        Combinaciones
      </WideButton>
      <Popover open={open} onClose={close} anchor={ref} side="under" width={440} title="Combinaciones de dispositivos" bare dark>
        <div className="p-4 grid gap-7">
          {groups.map(({ title, combos }) => (
            <section key={title} className="grid gap-2">
              <h3 className="mb-1.5 text-[16px] font-medium">{title}</h3>
              {combos.map((combo) => (
                <ComboCard
                  key={combo.id}
                  combo={combo}
                  onPick={() => {
                    updateSlide((s) => comboSlide(s, combo))
                    setActiveSlot(0)
                  }}
                />
              ))}
            </section>
          ))}
        </div>
      </Popover>
    </>
  )
}

const ORIENTATIONS = [
  { id: 0, label: 'Vertical' },
  { id: 1, label: 'Horizontal' },
]

function DeviceButton() {
  const { state, setState, activeSlot } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = deviceForSlot(state, activeSlot)
  const device = findDevice(current.deviceId)
  const variant = device.variants.find((v) => v.id === current.variantId) ?? device.variants[0]
  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className="w-full h-12 px-2 flex items-center gap-2.5 rounded-[13px] bg-[var(--control)] text-left transition-colors hover:bg-[#141414]">
        <span className="shrink-0 rounded-[7px] bg-[#1f1f1f] p-0.5">
          <DeviceThumb device={device} variant={variant} landscape={current.landscape} width={30} height={28} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] leading-[18px]">{device.label}</span>
          <span className="block truncate text-[10px] leading-[13px] text-[var(--ink-3)]">{formatScreen(device, current.landscape)}</span>
        </span>
        <IconSelector size={15} className="shrink-0 text-[var(--ink-3)]" />
      </button>
      {canTurn(device.kind) && (
        <Segmented label="Orientación" options={ORIENTATIONS} value={current.landscape ? 1 : 0} onChange={(landscape) => setState((s) => setSlotDevice(s, activeSlot, { ...current, landscape: landscape === 1 }))} />
      )}
      <DevicePicker open={open} onClose={close} anchor={ref} />
    </>
  )
}

function MediaField() {
  const { slide, activeSlot, loadScreenshots, clearScreenshot, captures, setLibraryOpen } = useStudio()
  const { input, open } = useFilesPicker((files) => loadScreenshots(files), { accept: SCREEN_FILES })
  const media = slide.media[activeSlot]
  const kind = media.video ? 'el vídeo' : 'la captura'
  return (
    <div className="relative group">
      {input}
      <button type="button" onClick={captures.length > 0 ? () => setLibraryOpen(true) : open} className="w-full h-[100px] grid place-items-center rounded-[13px] bg-[var(--control)] transition-colors hover:bg-[#141414]">
        {media.thumb ? (
          // eslint-disable-next-line @next/next/no-img-element -- in-memory data URL
          <img src={media.thumb} alt={media.video ? 'Vídeo elegido' : 'Captura elegida'} className="max-w-[130px] max-h-[80px] rounded-[5px] shadow-[0_4px_14px_rgba(0,0,0,0.5)]" />
        ) : (
          <span className="w-[101px] h-[76px] grid place-items-center rounded-[5px] bg-[var(--active)] text-[var(--ink-2)]">
            <IconPlus size={20} />
          </span>
        )}
        <span className="sr-only">{media.thumb ? `Cambiar ${kind}` : 'Elegir una captura o un vídeo'}</span>
      </button>
      {media.video && <IconVideoFilled aria-hidden size={14} className="absolute right-2 bottom-2 pointer-events-none" />}
      {media.thumb && (
        <div className="absolute right-1.5 top-1.5 flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button type="button" title={`Quitar ${kind}`} aria-label={`Quitar ${kind}`} onClick={() => clearScreenshot(activeSlot)} className="size-7 grid place-items-center rounded-full bg-black/70 hover:bg-[#ff4444]">
            <IconTrash size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

/** Button of one device of a composition: chooses it, or takes it out from its menu. */
function SlotButton({ index }: { index: number }) {
  const { slide, state, activeSlot, setActiveSlot, updateSlide } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = deviceForSlot(state, index)
  const device = findDevice(current.deviceId)
  const active = index === activeSlot
  const name = `${index + 1}. ${device.label}`
  return (
    <div className="group relative">
      <button type="button" role="radio" aria-checked={active} title={name} aria-label={name} onClick={() => setActiveSlot(index)} className={cx('w-full h-[52px] grid place-items-center rounded-[13px] transition-colors', active ? 'bg-[#f0f0f0]' : 'bg-[var(--control)] hover:bg-[#141414]')}>
        <DeviceThumb device={device} variant={device.variants.find((v) => v.id === current.variantId) ?? device.variants[0]} landscape={current.landscape} image={slide.media[index].thumb} imageAspect={slide.media[index].aspect} width={state.count > 3 ? 34 : 46} height={38} />
      </button>
      <button
        ref={ref}
        type="button"
        title={`Opciones de ${device.label}`}
        aria-label={`Opciones de ${device.label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className={cx('absolute size-6 grid place-items-center rounded-full bg-[#0e0e0e] shadow-[0_0_0_1px_rgba(240,240,240,0.1)] transition-opacity hover:bg-[#2c2c2c] focus-visible:opacity-100 group-hover:opacity-100', open ? 'opacity-100' : 'opacity-0')}
        style={{ top: -6, right: -6 }}
      >
        <IconDots size={14} />
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" align="start" width={150} title={`Opciones de ${device.label}`} bare>
        <div className="p-1.5">
          <MenuItem
            danger
            onClick={() => {
              close()
              updateSlide((s) => removeDevice(s, index))
              if (activeSlot >= index) setActiveSlot(Math.max(0, activeSlot - 1))
            }}
          >
            <IconTrash size={15} /> Quitar
          </MenuItem>
        </div>
      </Popover>
    </div>
  )
}

/** One button per device of the composition, to choose which one is edited. */
function SlotPicker() {
  const { state } = useStudio()
  if (state.count === 1) return null
  return (
    <div role="radiogroup" aria-label="Dispositivo que editas" className="grid grid-flow-col auto-cols-fr gap-2">
      {Array.from({ length: state.count }, (_, i) => (
        <SlotButton key={i} index={i} />
      ))}
    </div>
  )
}

/** Named tiles in rows of three: the first ones, and the rest on demand. */
function TileGrid<Option extends { id: string; label: string }>({ options, value, preview, onPick, children }: { options: Option[]; value: string; preview: number; onPick: (option: Option) => void; children: (option: Option) => ReactNode }) {
  const [all, setAll] = useState(false)
  const folds = options.length > preview + 1
  // Nothing to fold while the chosen one is among the rest.
  const forced = options.findIndex((o) => o.id === value) >= preview
  const unfolded = !folds || all || forced
  return (
    <div className="grid grid-cols-3 items-start gap-x-2 gap-y-[7px]">
      {(unfolded ? options : options.slice(0, preview)).map((option) => (
        <Tile key={option.id} label={option.label} active={option.id === value} onClick={() => onPick(option)}>
          {children(option)}
        </Tile>
      ))}
      {folds && (!unfolded || all) && (
        <Tile title={unfolded ? 'Ver menos' : 'Ver todos'} onClick={() => setAll(!unfolded)} className="!grid place-items-center text-[var(--ink-2)]">
          {unfolded ? <IconChevronUp size={18} /> : <IconDots size={18} />}
        </Tile>
      )}
    </div>
  )
}

/** What a device is made of: its colours, or its screen alone. */
function FinishSettings() {
  const { state, setState, activeSlot } = useStudio()
  const current = deviceForSlot(state, activeSlot)
  const device = findDevice(current.deviceId)
  return (
    <Section title="Estilo">
      <TileGrid key={device.id} options={device.variants} value={current.variantId} preview={FINISH_PREVIEW} onPick={({ id }) => setState((s) => setSlotDevice(s, activeSlot, { ...current, variantId: id }))}>
        {(variant) => <FinishPicture device={device} variant={variant} width={TILE} />}
      </TileGrid>
    </Section>
  )
}

export function MockupPanel() {
  const { state, update } = useStudio()
  if (!state.hasMockup) {
    return (
      <div className="h-full max-[980px]:h-72 min-h-72 grid place-content-center justify-items-center gap-2 text-center">
        <IconPhotoPlus size={30} className="text-[var(--mockup)]" />
        <p className="text-[14px]">Mockup</p>
        <p className="max-w-40 text-[12px] leading-4 text-[var(--ink-3)]">Esta diapositiva solo lleva texto.</p>
        <button type="button" onClick={() => update({ hasMockup: true, hideMockup: false })} className="mt-2 h-8 px-4 rounded-full bg-[var(--mockup)] text-[13px] text-white hover:brightness-110">
          + Añadir
        </button>
      </div>
    )
  }
  return (
    <Veiled on={state.hideMockup} title="El mockup está oculto" onShow={() => update({ hideMockup: false })}>
      <MockupSettings />
    </Veiled>
  )
}

function MockupSettings() {
  const { slide, state, update, activeSlot } = useStudio()
  const { deviceId, variantId } = deviceForSlot(state, activeSlot)
  const device = findDevice(deviceId)
  const { kind } = device
  const shadowMode = shadowModeFor(kind, state.shadowMode)
  const reflection = (
    <Section title="Reflejo en la pantalla">
      <Slider label="Intensidad" min={0} max={100} value={state.lightIntensity} reset={0} onChange={(lightIntensity) => update({ lightIntensity })} />
      <Slider label="Ángulo" min={0} max={360} value={state.lightAngle} reset={135} format={(v) => `${v}°`} onChange={(lightAngle) => update({ lightAngle })} />
    </Section>
  )

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid gap-2">
        <CombosButton />
        <SlotPicker />
      </div>
      <Section title="Dispositivo">
        <DeviceButton />
      </Section>
      <Section title={slide.media[activeSlot].video ? 'Vídeo' : 'Captura'} action={<FramingButton />}>
        <MediaField />
        <VideoSettings slideId={slide.id} slot={activeSlot} />
      </Section>

      {kind === 'browser' && <WindowSettings />}

      {kind === 'screenshot' && (
        <Section title="Estilo">
          <TileGrid options={STYLES} value={state.styleId} preview={STYLE_PREVIEW} onPick={({ id }) => update({ styleId: id })}>
            {({ id }) => <StylePicture id={id} />}
          </TileGrid>
        </Section>
      )}

      {device.screen && <FinishSettings />}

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

      {castsShadow(device, variantId) ? (
        <Section
          title="Sombra"
          action={
            <MoreButton bare title="Luz" width={184}>
              <Pad
                label="Dirección de la luz"
                hint="La sombra cae al otro lado"
                knob="solid"
                x={0.5 + state.lightX / 2}
                y={0.5 + state.lightY / 2}
                onMove={(x, y) => update({ lightX: Math.round((x - 0.5) * 200) / 100, lightY: Math.round((y - 0.5) * 200) / 100 })}
                onReset={() => update({ lightX: 0, lightY: -0.4 })}
                className="m-1 h-44 rounded-[14px]"
              />
              <div className="px-2 pt-2 pb-2.5">{reflection}</div>
            </MoreButton>
          }
        >
          <div className="grid grid-cols-4 gap-[7px]">
            {shadowModesFor(kind).map((mode) => (
              <Tile key={mode.id} label={mode.label} height={45} active={shadowMode === mode.id} onClick={() => update({ shadowMode: mode.id })}>
                <ShadowPicture mode={mode.id} />
              </Tile>
            ))}
          </div>
          <Slider label="Opacidad" min={0} max={100} value={state.shadowOpacity} reset={40} onChange={(shadowOpacity) => update({ shadowOpacity })} />
        </Section>
      ) : (
        reflection
      )}

      <Divider />
      <HideDelete onHide={() => update({ hideMockup: true })} onDelete={() => update({ hasMockup: false })} />
    </div>
  )
}
