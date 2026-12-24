'use client'

import { useMemo, useState } from 'react'
import { IconAdjustmentsHorizontal, IconArrowBackUp, IconArrowsShuffle, IconChevronDown, IconPhoto, IconSparkles } from '@tabler/icons-react'
import { BACKGROUND_CATEGORIES, MAGIC_FAMILIES, NOISE_KINDS, analysePalette, type BackgroundPreset } from '@/lib/mockup'
import css from './studio.module.css'
import { ColorPicker } from './ColorPicker'
import { magicBackgroundsFor } from './MockupCanvas'
import { PortraitTile, SceneTile, VfxTile, WatermarkTile } from './effects'
import { canPaint, swatch } from './painter'
import { MoreButton, Popover, RING, Section, Segmented, Slider, Tile, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'

function Swatch({ preset, active, onPick, again }: { preset: BackgroundPreset; active: boolean; onPick: () => void; again?: boolean }) {
  return (
    <button
      type="button"
      title={active && again ? `${preset.label}: otra versión` : preset.label}
      aria-label={active && again ? `${preset.label}: otra versión` : preset.label}
      aria-pressed={active}
      onClick={onPick}
      className={cx('relative h-9 rounded-[10px] transition-transform hover:scale-[1.06] active:scale-95', active && RING)}
      style={{ background: swatch(preset) }}
    >
      {active && again && (
        <span className="absolute inset-0 grid place-items-center text-white">
          <IconArrowsShuffle size={15} className="drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
        </span>
      )}
    </button>
  )
}

/**
 * Three backgrounds and a tile that fans out the rest.
 *
 * @param shuffle Picking the chosen one again asks for another version of it.
 */
function SwatchGrid({ label, presets, open, onToggle, shuffle }: { label: string; presets: BackgroundPreset[]; open: boolean; onToggle: () => void; shuffle?: boolean }) {
  const { state, update } = useStudio()
  const chosen = presets.findIndex((p) => p.id === state.backgroundId)
  // The chosen background is always in sight, even when it is not one of the first.
  const folded = chosen >= 3 ? [...presets.slice(0, 2), presets[chosen]] : presets.slice(0, 3)
  const hidden = presets.filter((p) => !folded.includes(p))
  return (
    <div className="grid grid-cols-4 gap-2">
      {(open ? presets : folded).map((preset) => {
        const active = preset.id === state.backgroundId
        return (
          <Swatch
            key={preset.id}
            preset={preset}
            active={active}
            again={shuffle}
            onPick={() => update(active && shuffle ? { magicSeed: state.magicSeed + 1 } : { backgroundId: preset.id, magicSeed: 0 })}
          />
        )
      })}
      {hidden.length > 0 && (
        <button
          type="button"
          aria-expanded={open}
          title={open ? 'Ver menos' : `Ver los ${presets.length}`}
          aria-label={open ? `${label}: ver menos` : `${label}: ver los ${presets.length}`}
          onClick={onToggle}
          className={cx('relative h-9 grid place-items-center rounded-[10px]', open ? 'bg-[#222] hover:bg-[#2c2c2c]' : css.deck)}
        >
          {!open && [hidden[1] ?? hidden[0], hidden[0]].map((preset, i) => <span key={i} style={{ background: swatch(preset) }} />)}
          <IconChevronDown size={15} className={cx('relative transition-transform drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]', open && 'rotate-180')} />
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

/**
 * Where the colours of Magic come from: one bar per screenshot, and a row to
 * correct them one by one.
 */
function PaletteStrip() {
  const { slide, state, palette, updateSlide } = useStudio()
  const { ref, open, close, show } = usePopover<HTMLDivElement>()
  const [editing, setEditing] = useState(false)
  const [index, setIndex] = useState(0)
  const chosen = Math.min(index, palette.length - 1)
  const sources = slide.media.slice(0, state.count).flatMap(({ image, thumb, palette: colors }, slot) => (image ? [{ slot, thumb, colors }] : []))
  const leader = sources.find((s) => s.slot === slide.paletteSlot) ?? sources[0]
  return (
    <>
      <div className="h-5 flex items-center gap-1.5">
        {sources.map(({ slot, thumb, colors }) => {
          const active = slot === leader.slot
          return (
            <button
              key={slot}
              type="button"
              aria-pressed={active}
              title={sources.length > 1 ? `Usar los colores de la captura ${slot + 1}` : 'Cambiar los colores'}
              aria-label={sources.length > 1 ? `Usar los colores de la captura ${slot + 1}` : 'Cambiar los colores'}
              onClick={() => (active ? setEditing((e) => !e) : updateSlide((s) => ({ ...s, paletteSlot: slot, customPalette: null })))}
              className={cx('h-[18px] p-1 flex items-center gap-1 rounded-[7px] transition-shadow', active ? 'shadow-[0_0_0_1px_#f0f0f0]' : 'opacity-60 hover:opacity-100')}
            >
              {sources.length > 1 && <span className="h-2.5 w-3.5 rounded-[2px] bg-cover bg-top" style={{ backgroundImage: `url("${thumb}")` }} />}
              <span className="h-2.5 w-12 flex overflow-hidden rounded-[3px]">
                {(active ? palette : colors).map((color, i) => (
                  <span key={i} className="flex-1" style={{ background: color }} />
                ))}
              </span>
            </button>
          )
        })}
        <button
          type="button"
          title="Cambiar los colores"
          aria-label="Cambiar los colores"
          aria-expanded={editing}
          onClick={() => setEditing((e) => !e)}
          className={cx('ml-auto -mr-1 size-6 grid place-items-center rounded-full transition-colors hover:bg-[#2c2c2c] hover:text-[var(--ink)]', editing ? 'bg-[#2c2c2c] text-[var(--ink)]' : 'text-[var(--ink-2)]')}
        >
          <IconAdjustmentsHorizontal size={15} />
        </button>
      </div>
      {editing && (
        <div ref={ref} className="p-2 rounded-[13px] bg-[var(--control)]">
          <div className="flex gap-1">
            {palette.map((color, i) => (
              <button
                key={i}
                type="button"
                title={color}
                aria-label={`Color ${i + 1} de Magic: ${color}`}
                aria-expanded={open && i === chosen}
                onClick={() => {
                  setIndex(i)
                  show()
                }}
                className={cx('h-7 flex-1 rounded-[7px] transition-transform hover:scale-y-110', open && i === chosen ? 'shadow-[0_0_0_1.5px_var(--control),0_0_0_3px_#f0f0f0]' : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.12)]')}
                style={{ background: color }}
              />
            ))}
          </div>
          <p className="mt-2 text-center text-[11px] leading-[14px] text-[var(--ink-3)]">
            {slide.customPalette ? (
              <button type="button" onClick={() => updateSlide((s) => ({ ...s, customPalette: null }))} className="inline-flex items-center gap-1 text-[var(--ink-2)] hover:text-[var(--ink)]">
                <IconArrowBackUp size={13} />
                Volver a los de la captura
              </button>
            ) : (
              'Pulsa un color para cambiarlo'
            )}
          </p>
        </div>
      )}
      <Popover open={open && editing} onClose={close} anchor={ref} side="right" width={220} title={`Color ${chosen + 1} de Magic`}>
        <ColorPicker
          label={`Color ${chosen + 1}`}
          value={palette[chosen]}
          onChange={(hex) => updateSlide((s) => ({ ...s, customPalette: palette.map((c, i) => (i === chosen ? hex : c)) }), `palette:${chosen}`)}
        />
      </Popover>
    </>
  )
}

function Magic({ open, onToggle }: { open: string | null; onToggle: (id: string) => void }) {
  const { palette, magic, state } = useStudio()
  const families = useMemo(() => {
    // Only the chosen background shows its shuffled version; the rest stay put.
    const steady = magicBackgroundsFor(palette)
    return MAGIC_FAMILIES.map(({ id, label }) => ({
      id,
      label,
      presets: steady.filter((p) => p.group === id && (id !== 'texture' || canPaint())).map((p) => (p.id === state.backgroundId ? (magic.find((m) => m.id === p.id) ?? p) : p)),
    })).filter((family) => family.presets.length > 0)
  }, [palette, magic, state.backgroundId])

  if (palette.length === 0) {
    return (
      <Section title="Magic">
        <p className="h-[72px] px-5 grid place-items-center text-center text-[11px] leading-4 text-[var(--ink-3)] rounded-[13px] bg-[var(--control)]">Con tu captura crea fondos a juego con sus colores.</p>
      </Section>
    )
  }
  return (
    <Section
      title={
        <span className="flex items-center gap-1">
          Magic
          <IconSparkles size={13} className="text-[#ff6b8b]" />
        </span>
      }
    >
      <PaletteStrip />
      {!analysePalette(palette).vivid && <p className="text-[11px] leading-4 text-[var(--ink-3)]">La captura casi no tiene color. Cambia alguno para dar vida a los fondos.</p>}
      {families.map(({ id, label, presets }) => (
        <SwatchGrid key={id} label={label} presets={presets} shuffle={id !== 'color'} open={open === `magic-${id}`} onToggle={() => onToggle(`magic-${id}`)} />
      ))}
    </Section>
  )
}

export function SlidePanel() {
  const { state, update } = useStudio()
  // One family open at a time: two of them would push the rest out of sight.
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (id: string) => setOpen((current) => (current === id ? null : id))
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

      <Magic open={open} onToggle={toggle} />
      {BACKGROUND_CATEGORIES.map((category) => (
        <Section key={category.id} title={category.label}>
          <SwatchGrid label={category.label} presets={category.presets} open={open === category.id} onToggle={() => toggle(category.id)} />
        </Section>
      ))}
    </div>
  )
}
