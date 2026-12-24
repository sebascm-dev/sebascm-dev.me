'use client'

// The four effect tiles of the Slide tab, each with its floating panel.

import { useDeferredValue } from 'react'
import { IconArrowsShuffle, IconChevronLeft, IconChevronRight, IconDeviceTv, IconPhoto, IconRubberStamp, IconShadow, IconTrash, IconUserSquareRounded } from '@tabler/icons-react'
import {
  PORTRAIT_MODES,
  SCENES,
  SHADOW_SCENES,
  SHAPE_COMPOSITIONS,
  SHAPE_KINDS,
  VFX_OPTIONS,
  WATERMARK_POSITIONS,
  WATERMARK_PRESETS,
  WATERMARK_STYLES,
  type MockupState,
} from '@/lib/mockup'
import { readImage } from './media'
import { Preview } from './Preview'
import { EffectTile, Popover, RING, Section, Segmented, Slider, Tile, Toggle, WideButton, cx, useFilePicker, usePopover } from './ui'
import { useStudio } from './useStudio'
import { toast } from '@/lib/toast'

const TILE = { width: 92, height: 69 }

function OptionGrid<T extends string>({ options, value, onPick, patchFor }: { options: { id: T; label: string }[]; value: T; onPick: (id: T) => void; patchFor: (id: T) => Partial<MockupState> }) {
  const { slide } = useStudio()
  const shown = useDeferredValue(slide)
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((option) => (
        <Tile key={option.id} label={option.label} active={value === option.id} onClick={() => onPick(option.id)} height={TILE.height}>
          <Preview slide={shown} patch={patchFor(option.id)} width={TILE.width} height={TILE.height} cover />
        </Tile>
      ))}
    </div>
  )
}

const caption = 'absolute inset-0 px-2.5 flex items-center gap-1.5 text-[11px] text-[var(--ink-2)]'

export function VfxTile() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = VFX_OPTIONS.find((o) => o.id === state.vfx)!
  return (
    <>
      <EffectTile buttonRef={ref} label="VFX" active={state.vfx !== 'none'} onClick={toggle}>
        <span className={caption}>
          <IconDeviceTv size={16} className="shrink-0" />
          <span className="truncate">{current.label}</span>
        </span>
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={316} title="VFX">
        <OptionGrid options={VFX_OPTIONS} value={state.vfx} onPick={(vfx) => update({ vfx })} patchFor={(vfx) => ({ vfx, vfxIntensity: 70 })} />
        <Slider label="Intensidad" min={0} max={100} value={state.vfxIntensity} reset={50} onChange={(vfxIntensity) => update({ vfxIntensity })} />
      </Popover>
    </>
  )
}

export function PortraitTile() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const current = PORTRAIT_MODES.find((o) => o.id === state.portraitMode)!
  return (
    <>
      <EffectTile buttonRef={ref} label="Portrait" active={state.portraitMode !== 'none'} onClick={toggle}>
        <span className={caption}>
          <IconUserSquareRounded size={16} className="shrink-0" />
          <span className="truncate">{current.label}</span>
        </span>
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={316} title="Portrait">
        <OptionGrid options={PORTRAIT_MODES} value={state.portraitMode} onPick={(portraitMode) => update({ portraitMode })} patchFor={(portraitMode) => ({ portraitMode, portraitIntensity: 70 })} />
        <Slider label="Intensidad" min={0} max={100} value={state.portraitIntensity} reset={50} onChange={(portraitIntensity) => update({ portraitIntensity })} />
        <Slider label="Viñeta" min={0} max={100} value={state.vignette} reset={0} onChange={(vignette) => update({ vignette })} />
      </Popover>
    </>
  )
}

export function WatermarkTile() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const logo = useFilePicker(async (file) => {
    try {
      update({ watermarkImage: await readImage(file), watermarkEnabled: true })
    } catch {
      toast.error('No se ha podido leer el logotipo.')
    }
  })
  return (
    <>
      {logo.input}
      <EffectTile buttonRef={ref} label="Marca de agua" active={state.watermarkEnabled} onClick={toggle}>
        <span className={caption}>
          <IconRubberStamp size={16} className="shrink-0" />
          <span className="truncate">{state.watermarkEnabled ? (state.watermarkImage ? 'Logotipo' : state.watermarkText) : 'None'}</span>
        </span>
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={280} title="Marca de agua">
        <Toggle label="Mostrar en la imagen" checked={state.watermarkEnabled} onChange={(watermarkEnabled) => update({ watermarkEnabled })} />
        <div className={cx('grid gap-3 transition-opacity', !state.watermarkEnabled && 'opacity-40')}>
          <div className="grid grid-cols-3 gap-2">
            {WATERMARK_PRESETS.filter((p) => p.patch.watermarkEnabled).map((preset) => (
              <WideButton key={preset.id} onClick={() => update(preset.patch)}>
                {preset.label}
              </WideButton>
            ))}
          </div>
          {state.watermarkImage ? (
            <div className="h-[52px] px-3 flex items-center justify-between rounded-[12px] bg-[var(--control)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- in-memory data URL */}
              <img src={state.watermarkImage} alt="Logotipo" className="max-h-8 max-w-36" />
              <button type="button" aria-label="Quitar el logotipo" title="Quitar el logotipo" onClick={() => update({ watermarkImage: null })} className="size-7 grid place-items-center rounded-full hover:bg-[#2c2c2c]">
                <IconTrash size={15} />
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={state.watermarkText}
                maxLength={60}
                aria-label="Texto de la marca de agua"
                placeholder="Tu nombre o web"
                onChange={(e) => update({ watermarkText: e.target.value, watermarkEnabled: true })}
                className="min-w-0 flex-1 h-[34px] px-3 rounded-[12px] bg-[var(--control)] text-[13px] outline-none select-text placeholder:text-[var(--ink-3)]"
              />
              <button type="button" onClick={logo.open} title="Usar un logotipo" aria-label="Usar un logotipo" className="size-[34px] shrink-0 grid place-items-center rounded-[12px] bg-[var(--control)] hover:bg-[#222]">
                <IconPhoto size={16} />
              </button>
            </div>
          )}
          <Segmented label="Estilo" options={WATERMARK_STYLES} value={state.watermarkStyle} onChange={(watermarkStyle) => update({ watermarkStyle, watermarkEnabled: true })} />
          <Segmented
            label="Tono"
            options={[
              { id: 'light', label: 'Claro' },
              { id: 'dark', label: 'Oscuro' },
            ]}
            value={state.watermarkTheme}
            onChange={(watermarkTheme) => update({ watermarkTheme })}
          />
          <Section title="Posición">
            <div role="radiogroup" aria-label="Posición" className="grid grid-cols-3 gap-1 p-1.5 rounded-[14px] bg-[var(--control)]">
              {WATERMARK_POSITIONS.map((position, i) => (
                <button
                  key={position}
                  type="button"
                  role="radio"
                  aria-checked={state.watermarkPosition === position}
                  aria-label={`${['Arriba', 'En medio', 'Abajo'][Math.floor(i / 3)]}, ${['izquierda', 'centro', 'derecha'][i % 3]}`}
                  onClick={() => update({ watermarkPosition: position })}
                  className={cx('h-7 grid place-items-center rounded-[8px] hover:bg-[#222]', state.watermarkPosition === position && 'bg-[var(--active)]')}
                >
                  <span className={cx('h-1 w-5 rounded-full', state.watermarkPosition === position ? 'bg-white' : 'bg-[#555]')} />
                </button>
              ))}
            </div>
            <Slider label="Tamaño" min={30} max={200} value={state.watermarkSize} reset={80} onChange={(watermarkSize) => update({ watermarkSize })} />
            <Slider label="Margen" min={0} max={15} step={0.5} value={state.watermarkInset} reset={4} format={(v) => `${v} %`} onChange={(watermarkInset) => update({ watermarkInset })} />
          </Section>
        </div>
      </Popover>
    </>
  )
}

export function SceneTile() {
  const { state, update } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const compositions = SHAPE_COMPOSITIONS.length
  const cycle = (step: number) => update({ shapesComposition: (state.shapesComposition + step + compositions) % compositions, shapesSeed: null })
  return (
    <>
      <EffectTile buttonRef={ref} label="Escena" active={state.sceneId !== 'none'} onClick={toggle}>
        <span className={caption}>
          <IconShadow size={16} className="shrink-0" />
          <span className="truncate">{SCENES.find((s) => s.id === state.sceneId)!.label}</span>
        </span>
      </EffectTile>
      <Popover open={open} onClose={close} anchor={ref} side="right" width={316} title="Escena">
        <Segmented label="Tipo de escena" options={SCENES} value={state.sceneId} onChange={(sceneId) => update({ sceneId })} />

        {state.sceneId === 'none' && <p className="py-4 text-center text-[12px] text-[var(--ink-3)]">Añade sombras de ventana y hojas, o figuras en 3D.</p>}

        {state.sceneId === 'shadow' && (
          <>
            <div className="grid grid-cols-4 gap-2">
              {SHADOW_SCENES.map((scene) => (
                <button
                  key={scene.id}
                  type="button"
                  title={scene.label}
                  aria-label={scene.label}
                  aria-pressed={state.sceneShadowId === scene.id}
                  onClick={() => update({ sceneShadowId: scene.id })}
                  className={cx('relative h-[52px] overflow-hidden rounded-[12px] bg-[#e4e2dd] hover:brightness-110', state.sceneShadowId === scene.id && RING)}
                >
                  <span className="absolute inset-0" style={{ background: scene.css, filter: `blur(${scene.blur * 0.09}px)`, transform: scene.transform ?? 'scale(1.15)' }} />
                </button>
              ))}
            </div>
            <Slider label="Opacidad" min={0} max={100} value={state.sceneOpacity} reset={40} onChange={(sceneOpacity) => update({ sceneOpacity })} />
            <Segmented
              label="Dónde cae la sombra"
              options={[
                { id: 'overlay', label: 'Sobre el mockup' },
                { id: 'underlay', label: 'Solo en el fondo' },
              ]}
              value={state.sceneLayer}
              onChange={(sceneLayer) => update({ sceneLayer })}
            />
          </>
        )}

        {state.sceneId === 'shapes' && (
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
            <div className="grid grid-cols-4 gap-2">
              {[{ id: null, label: 'Mezcla' }, ...SHAPE_KINDS].map((kind) => (
                <WideButton key={kind.id ?? 'mix'} active={state.shapesKind === kind.id} aria-pressed={state.shapesKind === kind.id} className={cx('px-1 text-[11px]', state.shapesKind === kind.id && RING)} onClick={() => update({ shapesKind: kind.id })}>
                  {kind.label}
                </WideButton>
              ))}
            </div>
          </>
        )}
      </Popover>
    </>
  )
}
