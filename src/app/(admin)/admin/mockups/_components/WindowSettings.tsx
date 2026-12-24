'use client'

// Settings of the browser windows: whose they are, their shape and address.

import { IconCursorText } from '@tabler/icons-react'
import { DEFAULT_WINDOW, WINDOW_RATIOS, WINDOW_SCALE, browserStyle, deviceForSlot, findDevice, setSlotDevice, windowRadius, type DeviceVariant } from '@/lib/mockup'
import { BrowserFrame } from './devices/BrowserFrame'
import { buildWindowShell } from './shells'
import { Divider, Section, Slider, Tile } from './ui'
import { useStudio } from './useStudio'

/** Width of the window its tile shows a corner of, in px, and its controls in %. */
const PICTURE = { width: 190, scale: 210 }

/** Top left corner of the window. */
function WindowPicture({ variantId }: { variantId: string }) {
  const { browser, dark } = browserStyle(variantId)
  const shell = buildWindowShell(variantId, 10)
  const backdrop = browser === 'arc' ? (dark ? '#8f86c9, #5b5394' : '#ddd6f7, #b9aeee') : dark ? '#0f0f10, #4b4b4f' : '#77777c, #dcdce0'
  return (
    <span className="absolute inset-0" style={{ background: `linear-gradient(100deg, ${backdrop} 85%)` }}>
      <span className="absolute left-3 top-3" style={{ width: PICTURE.width, containerType: 'inline-size', padding: shell?.padding, background: shell?.background, borderRadius: shell ? shell.padding + 1 : undefined }}>
        <BrowserFrame variantId={variantId} options={{ ...DEFAULT_WINDOW, scale: PICTURE.scale }} url="" radius={windowRadius(variantId, PICTURE.scale) * PICTURE.width} shadow="0 2px 10px rgba(0, 0, 0, 0.35)">
          <span className="block h-20" style={{ background: dark ? '#1c1c1e' : '#ffffff' }} />
        </BrowserFrame>
      </span>
    </span>
  )
}

/** Side of the drawing of a shape, in px: about the same area for all of them. */
const SHAPE_SIDE = 21

function ShapePicture({ ratio }: { ratio: number | null }) {
  if (ratio === null) return <span className="text-[11px] font-semibold tracking-normal text-[var(--ink-2)]">AUTO</span>
  const width = Math.min(24, SHAPE_SIDE * Math.sqrt(ratio))
  return <span className="block rounded-[3px] bg-[#6b6b6e]" style={{ width, height: width / ratio }} />
}

export function WindowSettings() {
  const { state, setState, update, activeSlot } = useStudio()
  const current = deviceForSlot(state, activeSlot)
  const { browser } = browserStyle(current.variantId)
  const pick = ({ id }: DeviceVariant) => setState((s) => setSlotDevice(s, activeSlot, { ...current, variantId: id }))
  // Arc shows neither controls nor address.
  const bars = browser !== 'arc'

  return (
    <>
      <Section title="Estilo">
        <div className="grid grid-cols-3 items-start gap-x-2 gap-y-2.5">
          {findDevice(current.deviceId).variants.map((variant) => (
            <Tile key={variant.id} label={variant.label} active={variant.id === current.variantId} onClick={() => pick(variant)}>
              <WindowPicture variantId={variant.id} />
            </Tile>
          ))}
        </div>
      </Section>
      <Divider />
      <Section title="Ventana">
        {bars && <Slider label="Escala" min={WINDOW_SCALE.min} max={WINDOW_SCALE.max} value={state.windowScale} reset={DEFAULT_WINDOW.scale} format={(v) => `${v} %`} onChange={(windowScale) => update({ windowScale })} />}
        <div className="grid grid-cols-4 gap-2">
          {WINDOW_RATIOS.map(({ id, label, ratio }) => (
            <Tile key={id} title={`Proporción: ${label}`} active={state.windowRatio === id} onClick={() => update({ windowRatio: id })} className="!grid place-items-center">
              <ShapePicture ratio={ratio} />
            </Tile>
          ))}
        </div>
      </Section>
      {bars && (
        <Section title="Dirección">
          <label className="h-9 px-3 flex items-center gap-2 rounded-[12px] bg-[var(--control)] text-[var(--ink-3)]">
            <IconCursorText size={17} className="shrink-0" />
            <input
              value={state.windowUrl}
              maxLength={200}
              spellCheck={false}
              autoComplete="off"
              placeholder="URL"
              aria-label="Dirección que muestra el navegador"
              onChange={(e) => update({ windowUrl: e.target.value })}
              className="w-full min-w-0 bg-transparent text-[14px] text-[var(--ink)] outline-none placeholder:text-[var(--ink-3)] select-text"
            />
          </label>
        </Section>
      )}
    </>
  )
}
