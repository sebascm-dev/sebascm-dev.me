'use client'

import { useState } from 'react'
import { IconChevronDown, IconPhoto } from '@tabler/icons-react'
import { BACKGROUND_CATEGORIES, NOISE_KINDS, analysePalette, type BackgroundPreset } from '@/lib/mockup'
import css from './studio.module.css'
import { ColorPicker } from './ColorPicker'
import { PortraitTile, SceneTile, VfxTile, WatermarkTile } from './effects'
import { ColorField, MoreButton, Popover, RING, Section, Segmented, Slider, Tile, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'

function Swatch({ preset, active, onPick }: { preset: BackgroundPreset; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      title={preset.label}
      aria-label={preset.label}
      aria-pressed={active}
      onClick={onPick}
      className={cx('h-9 rounded-[10px] transition-transform hover:scale-[1.06] active:scale-95', active && RING)}
      style={{ background: preset.thumb ?? preset.css }}
    />
  )
}

/** @param rows Rows of four shown while folded; the last cell unfolds the rest. */
function SwatchGrid({ label, presets, rows = 1 }: { label: string; presets: BackgroundPreset[]; rows?: number }) {
  const { state, update } = useStudio()
  const [open, setOpen] = useState(false)
  const chosen = presets.findIndex((p) => p.id === state.backgroundId)
  // The chosen background is always in sight, even when it is not one of the first.
  const shown = rows * 4 - 1
  const folded = chosen >= shown ? [...presets.slice(0, shown - 1), presets[chosen]] : presets.slice(0, shown)
  const next = presets.find((p) => !folded.includes(p))
  return (
    <div className="grid grid-cols-4 gap-2">
      {(open ? presets : folded).map((preset) => (
        <Swatch key={preset.id} preset={preset} active={preset.id === state.backgroundId} onPick={() => update({ backgroundId: preset.id })} />
      ))}
      {(next || open) && (
        <button
          type="button"
          aria-expanded={open}
          title={open ? 'Ver menos' : `Ver los ${presets.length}`}
          aria-label={open ? `${label}: ver menos` : `${label}: ver los ${presets.length}`}
          onClick={() => setOpen((o) => !o)}
          className="relative h-9 grid place-items-center overflow-hidden rounded-[10px] bg-[#222] hover:brightness-125"
        >
          {!open && next && <span className="absolute inset-0 opacity-45" style={{ background: next.thumb ?? next.css }} />}
          <IconChevronDown size={16} className={cx('relative transition-transform drop-shadow', open && 'rotate-180')} />
        </button>
      )}
    </div>
  )
}

function ImageTile() {
  const { slide, state, update, updateSlide, loadBackground } = useStudio()
  const { ref, open, toggle, close } = usePopover<HTMLDivElement>()
  const picker = useFilePicker((file) => loadBackground(file))
  const active = state.backgroundId === 'image'
  return (
    <div ref={ref}>
      {picker.input}
      <Tile label="Imagen" active={active} onClick={toggle}>
        <span className="absolute inset-0 grid place-items-center text-[var(--ink-2)]" style={slide.backgroundImage ? { background: `url("${slide.backgroundImage}") center / cover` } : undefined}>
          {!slide.backgroundImage && <IconPhoto size={18} />}
        </span>
      </Tile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={260} title="Imagen de fondo">
        <button
          type="button"
          onClick={picker.open}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            const file = e.dataTransfer.files[0]
            if (file) loadBackground(file)
          }}
          className="h-36 grid place-content-center justify-items-center gap-1 rounded-[14px] border border-dashed border-[#444] bg-[var(--control)] text-[13px] hover:border-[#777]"
          style={slide.backgroundImage ? { background: `url("${slide.backgroundImage}") center / cover` } : undefined}
        >
          {!slide.backgroundImage && (
            <>
              <IconPhoto size={22} className="text-[var(--ink-3)]" />
              Suelta una imagen
              <span className="text-[11px] text-[var(--ink-3)]">o haz clic para elegirla</span>
            </>
          )}
          <span className="sr-only">Elegir la imagen de fondo</span>
        </button>
        {slide.backgroundImage && (
          <div className="grid grid-cols-2 gap-2">
            <WideButton active={active} onClick={() => update({ backgroundId: 'image' })}>
              Usar
            </WideButton>
            <WideButton onClick={() => updateSlide((s) => ({ ...s, backgroundImage: null, state: { ...s.state, backgroundId: active ? 'gradient-sunset' : s.state.backgroundId } }))}>Quitar</WideButton>
          </div>
        )}
      </Popover>
    </div>
  )
}

function ColorTile() {
  const { state, update, palette } = useStudio()
  const { ref, open, close, show } = usePopover<HTMLDivElement>()
  return (
    <div ref={ref}>
      <Tile
        label="Color"
        active={state.backgroundId === 'color'}
        onClick={() => {
          update({ backgroundId: 'color' })
          show()
        }}
      >
        <span className="absolute inset-0" style={{ background: state.backgroundId === 'color' ? state.customColor : 'conic-gradient(from 90deg, #ff5b5b, #ffd34f, #5bff8f, #4fd8ff, #8f5bff, #ff5bd0, #ff5b5b)' }} />
      </Tile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={220} title="Color de fondo">
        <ColorPicker label="Color de fondo" value={state.customColor} onChange={(customColor) => update({ customColor, backgroundId: 'color' })} swatches={palette} />
      </Popover>
    </div>
  )
}

function Magic() {
  const { slide, palette, magic, updateSlide } = useStudio()
  if (palette.length === 0) {
    return (
      <Section title="Magic">
        <p className="h-[72px] px-5 grid place-items-center text-center text-[11px] leading-4 text-[var(--ink-3)] rounded-[13px] bg-[var(--control)]">Con tu captura crea fondos a juego con sus colores.</p>
      </Section>
    )
  }
  const { vivid } = analysePalette(palette)
  return (
    <Section
      title="Magic"
      action={
        <MoreButton title="Colores de la captura" width={224}>
          {palette.map((color, i) => (
            <ColorField key={i} label={`Color ${i + 1}`} value={color} onChange={(hex) => updateSlide((s) => ({ ...s, customPalette: palette.map((c, j) => (j === i ? hex : c)) }), `palette:${i}`)} />
          ))}
          {!vivid && <p className="text-[11px] leading-4 text-[var(--ink-3)]">La captura casi no tiene color. Cambia uno para dar vida a los fondos.</p>}
          <WideButton disabled={!slide.customPalette} onClick={() => updateSlide((s) => ({ ...s, customPalette: null }))}>
            Volver a los de la captura
          </WideButton>
        </MoreButton>
      }
    >
      <div className="flex gap-1 p-1.5 rounded-full bg-[var(--control)] w-fit" aria-hidden>
        {palette.map((color, i) => (
          <span key={i} className="size-4 rounded-full shadow-[inset_0_0_0_1px_rgba(255,255,255,0.15)]" style={{ background: color }} />
        ))}
      </div>
      <SwatchGrid label="Magic" presets={magic} rows={4} />
    </Section>
  )
}

export function SlidePanel() {
  const { state, update } = useStudio()
  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid grid-cols-2 gap-x-2 gap-y-2.5">
        <VfxTile />
        <PortraitTile />
        <WatermarkTile />
        <SceneTile />
      </div>

      <Section
        title="Fondo"
        action={
          <MoreButton title="Efectos de fondo" width={240}>
            <Section title="Ruido">
              <Segmented
                label="Tipo de ruido"
                options={[{ id: 'none' as const, label: 'None' }, ...NOISE_KINDS.map(({ id, label }) => ({ id, label }))]}
                value={state.noise === 0 ? 'none' : state.noiseKind}
                onChange={(id) => update(id === 'none' ? { noise: 0 } : { noiseKind: id, noise: state.noise || 35 })}
              />
              <Slider label="Intensidad" min={0} max={100} value={state.noise} reset={0} onChange={(noise) => update({ noise })} />
            </Section>
            <Section title="Filtro">
              <Slider label="Desenfoque" min={0} max={80} value={state.bgBlur} reset={0} onChange={(bgBlur) => update({ bgBlur })} />
            </Section>
          </MoreButton>
        }
      >
        <div className="grid grid-cols-3 gap-2">
          <Tile label="Sin fondo" active={state.backgroundId === 'transparent'} onClick={() => update({ backgroundId: 'transparent' })} className={css.checker} />
          <ColorTile />
          <ImageTile />
        </div>
      </Section>

      <Magic />
      {BACKGROUND_CATEGORIES.map((category) => (
        <Section key={category.id} title={category.label}>
          <SwatchGrid label={category.label} presets={category.presets} />
        </Section>
      ))}
    </div>
  )
}
