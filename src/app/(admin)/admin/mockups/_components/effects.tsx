'use client'

// The four effect tiles of the Slide tab, each with its floating window.

import { useDeferredValue, useRef, useState, type ReactNode } from 'react'
import { IconArrowsShuffle, IconChevronLeft, IconChevronRight, IconCircleOff, IconDeviceTv, IconDroplet, IconFocusCentered, IconPhoto, IconShadow, IconTrash, IconUserSquareRounded } from '@tabler/icons-react'
import {
  PORTRAIT_CONTROLS,
  PORTRAIT_MODES,
  SCENES,
  SHADOW_SCENES,
  SHAPE_COMPOSITIONS,
  SHAPE_KINDS,
  VFX_OPTIONS,
  WATERMARK_KINDS,
  WATERMARK_POSITIONS,
  WATERMARK_STYLES,
  focusVeil,
  portraitPatch,
  portraitTuning,
  shadowPicture,
  type MockupState,
  type PortraitMode,
  type SceneBlend,
} from '@/lib/mockup'
import { toast } from '@/lib/toast'
import { readImage } from './media'
import { Preview } from './Preview'
import { Divider, EffectTile, MoreButton, Pad, Popover, RING, Segmented, Slider, SwatchGrid, Tile, Toggle, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'
import { Watermark } from './Watermark'

/** Width of these windows, and what is left inside once padded. */
const WINDOW = 220
const INSIDE = 196
const PICTURE = { width: 62, height: 42 }
const TRIGGER = { width: 96, height: 40 }

/** Three options per row, each one a picture with its name. */
function Options<T extends string>({ label, options, value, onPick, picture }: { label: string; options: { id: T; label: string }[]; value: T; onPick: (id: T) => void; picture: (id: T) => ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-x-[5px] gap-y-2">
      {options.map((option) => (
        <Tile key={option.id} label={option.label} active={value === option.id} onClick={() => onPick(option.id)} height={PICTURE.height}>
          {picture(option.id)}
        </Tile>
      ))}
    </div>
  )
}

const percent = (value: number) => `${Math.round(value)} %`

// ─── VFX ────────────────────────────────────────────────────────────────────

export function VfxTile() {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const { ref, open, toggle, close } = usePopover()
  const on = state.vfx !== 'none'
  return (
    <>
      <EffectTile buttonRef={ref} label="VFX" icon={<IconDeviceTv size={18} />} current={on ? VFX_OPTIONS.find((o) => o.id === state.vfx)!.label : null} onClick={toggle}>
        <Preview slide={shown} {...TRIGGER} cover />
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="under" width={WINDOW} title="VFX" icon={<IconDeviceTv size={17} />}>
        <Options label="Efectos" options={VFX_OPTIONS} value={state.vfx} onPick={(vfx) => update({ vfx })} picture={(vfx) => <Preview slide={shown} patch={{ vfx, vfxIntensity: 80, portraitMode: 'none', watermarkEnabled: false }} {...PICTURE} cover />} />
        <Slider label="Intensidad" min={0} max={100} value={state.vfxIntensity} reset={50} format={percent} disabled={!on} onChange={(vfxIntensity) => update({ vfxIntensity })} />
      </Popover>
    </>
  )
}

// ─── Portrait ───────────────────────────────────────────────────────────────

/** What a lens does is a few pixels wide: a picture this small needs it larger than life. */
function portraitPicture(mode: PortraitMode): Partial<MockupState> {
  const { depth, chromatic } = portraitTuning({ portraitMode: mode, portraitTuning: {} })
  return { portraitMode: mode, portraitAmount: 100, portraitTuning: { depth: depth * 5, chromatic: chromatic * 5 }, vfx: 'none', watermarkEnabled: false }
}

/** The slide itself, clear where the lens focuses. */
function FocusPad() {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const height = Math.round(Math.min(230, (INSIDE * state.height) / state.width))
  const width = Math.round(Math.min(INSIDE, (height * state.width) / state.height))
  return (
    <div className="grid justify-items-center gap-1.5">
      <Pad
        label="Punto de enfoque"
        x={state.portraitX / 100}
        y={state.portraitY / 100}
        onMove={(x, y) => update({ portraitX: Math.round(x * 100), portraitY: Math.round(y * 100) })}
        onReset={() => update({ portraitX: 50, portraitY: 50 })}
        resetIcon={<IconFocusCentered size={14} />}
        className="rounded-[12px]"
        style={{ width, height }}
      >
        <Preview slide={shown} patch={NO_LENS} width={width} height={height} />
        <span className="absolute inset-0" style={{ background: focusVeil(state, state) }} />
      </Pad>
      <p className="text-[11px] leading-4 text-[var(--ink-3)]">Arrastra para mover el enfoque</p>
    </div>
  )
}
const NO_LENS: Partial<MockupState> = { portraitMode: 'none', vfx: 'none', watermarkEnabled: false }

export function PortraitTile() {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const { ref, open, toggle, close } = usePopover()
  const on = state.portraitMode !== 'none'
  const tuning = portraitTuning(state)
  const edited = Object.keys(state.portraitTuning).length > 0
  return (
    <>
      <EffectTile buttonRef={ref} label="Portrait" icon={<IconUserSquareRounded size={18} />} current={on ? PORTRAIT_MODES.find((o) => o.id === state.portraitMode)!.label : null} onClick={toggle}>
        <Preview slide={shown} patch={portraitPicture(state.portraitMode)} {...TRIGGER} cover optics />
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="under" width={WINDOW} title="Portrait" icon={<IconUserSquareRounded size={17} />}>
        <Options label="Modos" options={PORTRAIT_MODES} value={state.portraitMode} onPick={(mode) => update(portraitPatch(state, mode))} picture={(mode) => <Preview slide={shown} patch={portraitPicture(mode)} {...PICTURE} cover optics />} />
        {on && (
          <>
            <div className="grid grid-cols-[1fr_24px] items-center gap-2">
              <Slider label="Intensidad" min={0} max={200} value={state.portraitAmount} reset={100} format={percent} onChange={(portraitAmount) => update({ portraitAmount })} />
              <MoreButton title="Ajustes de la lente" width={WINDOW}>
                <div className="grid gap-2">
                  {PORTRAIT_CONTROLS.map(({ key, label, min, max, unit }) => (
                    <Slider key={key} label={label} min={min} max={max} value={tuning[key]} reset={portraitTuning({ portraitMode: state.portraitMode, portraitTuning: {} })[key]} format={(v) => `${Math.round(v)}${unit}`} onChange={(value) => update({ portraitTuning: { ...state.portraitTuning, [key]: value } })} />
                  ))}
                  <WideButton disabled={!edited} onClick={() => update({ portraitTuning: {} })}>
                    Restablecer
                  </WideButton>
                </div>
              </MoreButton>
            </div>
            <Slider label="Ruido" min={0} max={100} value={state.vfx === 'noise' ? state.vfxIntensity : 0} reset={0} format={percent} onChange={(value) => update(value > 0 ? { vfx: 'noise', vfxIntensity: value } : { vfx: 'none' })} />
            <Divider />
            <div className="grid gap-2">
              <Slider label="Forma" min={0} max={100} value={state.portraitShape} reset={0} format={(v) => (v === 0 ? 'Círculo' : v === 100 ? 'Banda' : percent(v))} onChange={(portraitShape) => update({ portraitShape })} />
              <Slider label="Giro" min={-90} max={90} value={state.portraitAngle} reset={0} format={(v) => `${v}°`} disabled={state.portraitShape === 0} onChange={(portraitAngle) => update({ portraitAngle })} />
              <Slider label="Tamaño" min={5} max={100} value={state.portraitSize} reset={30} format={percent} onChange={(portraitSize) => update({ portraitSize })} />
            </div>
            <FocusPad />
          </>
        )}
      </Popover>
    </>
  )
}

// ─── Watermark ──────────────────────────────────────────────────────────────

/** Stands for the logo in the window while there is none; the canvas shows nothing. */
const LogoSeat = () => (
  <span className="grid place-items-center rounded-full border border-dashed border-current opacity-70" style={{ width: '1.6em', height: '1.6em' }}>
    <IconPhoto style={{ width: '0.9em', height: '0.9em' }} />
  </span>
)

/** Logo and text, only the logo or only the text. */
function KindCarousel() {
  const { state, update } = useStudio()
  const index = Math.max(0, WATERMARK_KINDS.findIndex((k) => k.id === state.watermarkKind))
  const kind = WATERMARK_KINDS[index]
  const pick = (i: number) => update({ watermarkKind: WATERMARK_KINDS[(i + WATERMARK_KINDS.length) % WATERMARK_KINDS.length].id, watermarkEnabled: true })
  const arrow = 'absolute top-1/2 -translate-y-1/2 size-7 grid place-items-center rounded-full text-[var(--ink-3)] hover:bg-[#2c2c2c] hover:text-[var(--ink)]'
  return (
    <div role="group" aria-label={`Qué muestra: ${kind.label}`} className="relative h-[84px] rounded-[14px] bg-[var(--control)]">
      <span aria-hidden className="absolute inset-x-9 top-0 bottom-3 flex items-center justify-center overflow-hidden">
        <Watermark logo={kind.id === 'text' ? null : (state.watermarkImage ?? <LogoSeat />)} text={kind.id === 'logo' ? '' : state.watermarkText.trim() || 'Tu nombre'} size={kind.id === 'logo' ? 20 : 14} watermarkStyle="default" watermarkTheme="light" />
      </span>
      <button type="button" aria-label="Anterior" onClick={() => pick(index - 1)} className={cx(arrow, 'left-1')}>
        <IconChevronLeft size={16} />
      </button>
      <button type="button" aria-label="Siguiente" onClick={() => pick(index + 1)} className={cx(arrow, 'right-1')}>
        <IconChevronRight size={16} />
      </button>
      <span className="absolute inset-x-0 bottom-1 flex justify-center">
        {WATERMARK_KINDS.map(({ id, label }, i) => (
          <button key={id} type="button" title={label} aria-label={label} aria-pressed={i === index} onClick={() => pick(i)} className="p-1.5">
            <span className={cx('block size-[5px] rounded-full transition-colors', i === index ? 'bg-[#f0f0f0]' : 'bg-[#555]')} />
          </button>
        ))}
      </span>
    </div>
  )
}

/** The nine places of the watermark, drawn as the canvas they belong to. */
function PositionTile() {
  const { state, update } = useStudio()
  return (
    <div>
      <div role="radiogroup" aria-label="Posición" className="h-[54px] p-1.5 grid grid-cols-3 rounded-[13px] bg-[var(--control)]">
        {WATERMARK_POSITIONS.map((position, i) => {
          const active = state.watermarkPosition === position
          const name = `${['Arriba', 'En medio', 'Abajo'][Math.floor(i / 3)]}, ${['izquierda', 'centro', 'derecha'][i % 3]}`
          return (
            <button key={position} type="button" role="radio" aria-checked={active} title={name} aria-label={name} onClick={() => update({ watermarkPosition: position })} className="group grid place-items-center">
              <span className={cx('transition-all', active ? 'size-[9px] rounded-[3px] bg-[#f0f0f0]' : 'size-[3px] rounded-full bg-[#5a5a5a] group-hover:size-[6px] group-hover:bg-[#999]')} />
            </button>
          )
        })}
      </div>
      <span className="mt-1.5 block text-center text-[11px] leading-[14px] text-[var(--ink-2)]">Posición</span>
    </div>
  )
}

/** A number in a tile: a click raises it; dragging sideways or the arrows set it finely. */
function ValueTile({ label, value, min, max, step, reset, onChange }: { label: string; value: number; min: number; max: number; step: number; reset: number; onChange: (value: number) => void }) {
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null)
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Math.round(next))))
  return (
    <div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        title="Haz clic para subir o arrastra a los lados"
        className="h-[54px] grid place-items-center rounded-[13px] bg-[var(--control)] text-[17px] tabular-nums touch-none cursor-ew-resize transition-colors hover:bg-[#1c1c1c]"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, from: value, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const dx = e.clientX - d.x
          if (!d.moved && Math.abs(dx) < 4) return
          d.moved = true
          set(d.from + (dx * (max - min)) / 160)
        }}
        onPointerUp={() => {
          if (drag.current && !drag.current.moved) set(value + step > max ? min : value + step)
          drag.current = null
        }}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(reset)}
        onKeyDown={(e) => {
          const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
          if (!move) return
          e.preventDefault()
          e.stopPropagation()
          set(value + move)
        }}
      >
        {value}
      </div>
      <span className="mt-1.5 block text-center text-[11px] leading-[14px] text-[var(--ink-2)]">{label}</span>
    </div>
  )
}

const STYLE_STAGE = 'linear-gradient(145deg, #6aa8ff, #2f62e8)'

export function WatermarkTile() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const logo = useFilePicker(async (file) => {
    try {
      const watermarkImage = await readImage(file)
      update({ watermarkImage, watermarkEnabled: true, watermarkKind: state.watermarkKind === 'text' ? 'both' : state.watermarkKind })
    } catch {
      toast.error('No se ha podido leer el logotipo.')
    }
  })
  const text = state.watermarkText.trim()
  const field = 'h-[34px] rounded-[12px] bg-[var(--control)] hover:bg-[#1c1c1c]'
  return (
    <>
      {logo.input}
      <EffectTile buttonRef={ref} label="Marca de agua" icon={<IconDroplet size={18} />} current={state.watermarkEnabled ? WATERMARK_STYLES.find((s) => s.id === state.watermarkStyle)!.label : null} onClick={toggle}>
        <span className="absolute inset-0" style={{ background: STYLE_STAGE }} />
      </EffectTile>
      <Popover
        open={open}
        onClose={close}
        anchor={ref}
        side="under"
        width={WINDOW}
        title="Marca de agua"
        icon={<IconDroplet size={17} />}
        action={<Toggle bare label="Mostrar la marca de agua" checked={state.watermarkEnabled} onChange={(watermarkEnabled) => update({ watermarkEnabled })} />}
      >
        <KindCarousel />
        <div className="flex gap-2">
          <button type="button" onClick={logo.open} title={state.watermarkImage ? 'Cambiar el logotipo' : 'Elegir un logotipo'} aria-label={state.watermarkImage ? 'Cambiar el logotipo' : 'Elegir un logotipo'} className={cx(field, 'size-[34px] shrink-0 grid place-items-center')}>
            <IconPhoto size={16} />
          </button>
          <input value={state.watermarkText} maxLength={60} aria-label="Texto de la marca de agua" placeholder="Tu nombre o web" onChange={(e) => update({ watermarkText: e.target.value, watermarkEnabled: true })} className={cx(field, 'min-w-0 flex-1 px-3 text-[13px] outline-none select-text placeholder:text-[var(--ink-3)]')} />
          {state.watermarkImage && (
            <button type="button" onClick={() => update({ watermarkImage: null })} title="Quitar el logotipo" aria-label="Quitar el logotipo" className={cx(field, 'size-[34px] shrink-0 grid place-items-center text-[var(--ink-3)] hover:text-[#ff5a5a]')}>
              <IconTrash size={15} />
            </button>
          )}
        </div>
        {state.watermarkEnabled && state.watermarkKind === 'logo' && !state.watermarkImage && <p className="text-[11px] leading-4 text-[var(--ink-3)]">Elige un logotipo: hasta entonces no se ve nada en la imagen.</p>}
        <div role="group" aria-label="Estilo" className="grid grid-cols-4 gap-1.5">
          {WATERMARK_STYLES.map(({ id, label }) => (
            <Tile key={id} label={label} active={state.watermarkStyle === id} onClick={() => update({ watermarkStyle: id, watermarkEnabled: true })} height={42}>
              <span className="absolute inset-0 grid place-items-center" style={{ background: STYLE_STAGE }}>
                <Watermark logo={null} text={text.slice(0, 2) || 'Aa'} size={11} watermarkStyle={id} watermarkTheme={state.watermarkTheme} />
              </span>
            </Tile>
          ))}
        </div>
        <Segmented
          label="Tono"
          options={[
            { id: 'light', label: 'Claro' },
            { id: 'dark', label: 'Oscuro' },
          ]}
          value={state.watermarkTheme}
          onChange={(watermarkTheme) => update({ watermarkTheme })}
        />
        <div className="grid grid-cols-3 gap-2">
          <PositionTile />
          <ValueTile label="Tamaño" min={30} max={200} step={10} value={state.watermarkSize} reset={80} onChange={(watermarkSize) => update({ watermarkSize })} />
          <ValueTile label="Margen" min={0} max={15} step={1} value={state.watermarkInset} reset={5} onChange={(watermarkInset) => update({ watermarkInset })} />
        </div>
      </Popover>
    </>
  )
}

// ─── Scene ──────────────────────────────────────────────────────────────────

const BLENDS: { id: SceneBlend; label: string }[] = [
  { id: 'shade', label: 'Sombra' },
  { id: 'glow', label: 'Luz' },
]

function ShadowOptions() {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const [open, setOpen] = useState(false)
  return (
    <>
      <SwatchGrid
        label="Sombras"
        columns={3}
        rows={3}
        height={PICTURE.height}
        options={SHADOW_SCENES}
        value={state.sceneShadowId}
        picture={({ id }) => `url("${shadowPicture(id, true)}") center / cover`}
        onPick={({ id }) => update({ sceneShadowId: id })}
        open={open}
        onToggle={() => setOpen((o) => !o)}
      />
      <div role="group" aria-label="Qué hace" className="grid grid-cols-2 gap-2">
        {BLENDS.map(({ id, label }) => (
          <Tile key={id} label={label} active={state.sceneBlend === id} onClick={() => update({ sceneBlend: id })} height={PICTURE.height}>
            <Preview slide={shown} patch={{ sceneBlend: id, sceneOpacity: 70, watermarkEnabled: false, vfx: 'none' }} width={94} height={PICTURE.height} cover />
          </Tile>
        ))}
      </div>
      <Slider label="Opacidad" min={0} max={100} value={state.sceneOpacity} reset={50} format={percent} onChange={(sceneOpacity) => update({ sceneOpacity })} />
      <Segmented
        label="Dónde cae"
        options={[
          { id: 'overlay', label: 'Sobre todo' },
          { id: 'underlay', label: 'Solo el fondo' },
        ]}
        value={state.sceneLayer}
        onChange={(sceneLayer) => update({ sceneLayer })}
      />
    </>
  )
}

function ShapeOptions() {
  const { state, update } = useStudio()
  const compositions = SHAPE_COMPOSITIONS.length
  const cycle = (step: number) => update({ shapesComposition: (state.shapesComposition + step + compositions) % compositions, shapesSeed: null })
  return (
    <>
      <div className="grid grid-cols-[34px_1fr_34px] gap-2">
        <WideButton aria-label="Composición anterior" className="px-0" onClick={() => cycle(-1)}>
          <IconChevronLeft size={16} />
        </WideButton>
        <WideButton onClick={() => update({ shapesSeed: Math.floor(Math.random() * 1e6) })}>
          <IconArrowsShuffle size={15} />
          Al azar
        </WideButton>
        <WideButton aria-label="Composición siguiente" className="px-0" onClick={() => cycle(1)}>
          <IconChevronRight size={16} />
        </WideButton>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[{ id: null, label: 'Mezcla' }, ...SHAPE_KINDS].map((kind) => (
          <WideButton key={kind.id ?? 'mix'} active={state.shapesKind === kind.id} aria-pressed={state.shapesKind === kind.id} className={cx('px-1 text-[11px]', state.shapesKind === kind.id && RING)} onClick={() => update({ shapesKind: kind.id })}>
            {kind.label}
          </WideButton>
        ))}
      </div>
    </>
  )
}

export function SceneTile() {
  const { slide, state, update } = useStudio()
  const shown = useDeferredValue(slide)
  const { ref, open, toggle, close } = usePopover()
  const on = state.sceneId !== 'none'
  const shadow = <span className="absolute inset-0" style={{ background: `url("${shadowPicture(state.sceneShadowId, true)}") center / cover` }} />
  return (
    <>
      <EffectTile buttonRef={ref} label="Escena" icon={<IconShadow size={18} />} current={on ? SCENES.find((s) => s.id === state.sceneId)!.label : null} onClick={toggle}>
        {state.sceneId === 'shadow' ? shadow : <Preview slide={shown} patch={{ hideMockup: true, hideText: true, watermarkEnabled: false }} {...TRIGGER} cover />}
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="under" width={WINDOW} title="Escena" icon={<IconShadow size={17} />}>
        <Options
          label="Tipo de escena"
          options={SCENES}
          value={state.sceneId}
          onPick={(sceneId) => update({ sceneId })}
          picture={(id) =>
            id === 'shadow' ? (
              shadow
            ) : id === 'shapes' ? (
              <Preview slide={shown} patch={{ sceneId: 'shapes', hideMockup: true, hideText: true, watermarkEnabled: false, portraitMode: 'none', vfx: 'none' }} {...PICTURE} cover />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-[var(--ink-3)]">
                <IconCircleOff size={17} />
              </span>
            )
          }
        />
        {state.sceneId === 'shadow' && <ShadowOptions />}
        {state.sceneId === 'shapes' && <ShapeOptions />}
      </Popover>
    </>
  )
}
