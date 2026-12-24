'use client'

// What is done to the background alone: its grain, its blur and its vignette.

import { useDeferredValue, useState, type ReactNode } from 'react'
import { IconCircleOff } from '@tabler/icons-react'
import { NOISE_KINDS, type MockupState, type NoiseKind } from '@/lib/mockup'
import { IconTexture } from './icons'
import { Preview } from './Preview'
import { MoreButton, Segmented, Slider, Tile } from './ui'
import { useStudio } from './useStudio'

type Group = 'noise' | 'filter'

const GROUPS: { id: Group; label: string }[] = [
  { id: 'noise', label: 'Ruido' },
  { id: 'filter', label: 'Filtro' },
]

const WIDTH = 220
const TILE_HEIGHT = 41
/** Strength an effect starts with. */
const START = { noise: 50, bgBlur: 24, vignette: 50 }

const PAPER = 'linear-gradient(130deg, #2b303c, #8d95a7)'

const BACKDROP: Partial<MockupState> = { hideMockup: true, hideText: true, watermarkEnabled: false, vfx: 'none', portraitMode: 'none', sceneId: 'none' }

const Nothing = () => (
  <span className="absolute inset-0 grid place-items-center text-[var(--ink-2)]">
    <IconCircleOff size={18} />
  </span>
)

const NoisePicture = ({ kind }: { kind: NoiseKind }) => {
  const { background, tile } = NOISE_KINDS.find((k) => k.id === kind)!
  return (
    <span className="absolute inset-0" style={{ background: PAPER }}>
      <span className="absolute inset-0 mix-blend-overlay" style={{ background, backgroundSize: tile / 3 }} />
    </span>
  )
}

/** The backdrop of the window: the background itself, with its effects. */
function Header({ children }: { children: ReactNode }) {
  const { slide } = useStudio()
  const shown = useDeferredValue(slide)
  return (
    <header className="relative -m-[10px] mb-0 h-[58px]">
      <span aria-hidden className="absolute inset-x-0 top-0 h-[84px] overflow-hidden rounded-t-[20px] brightness-[0.62] [mask-image:linear-gradient(#000_20%,transparent)]">
        <Preview slide={shown} patch={BACKDROP} width={WIDTH} height={84} cover />
      </span>
      <h2 className="relative px-3 pt-[33px] text-[16px] leading-5 font-medium [text-shadow:0_1px_6px_rgba(0,0,0,0.45)]">{children}</h2>
    </header>
  )
}

function Effects() {
  const { state, update } = useStudio()
  const [group, setGroup] = useState<Group>('noise')
  const { noise, noiseKind, bgBlur, vignette } = state
  return (
    <div className="p-[10px] grid gap-3">
      <Header>Efectos de fondo</Header>
      <Segmented round label="Qué se cambia" className="relative gap-2 !p-0 !bg-transparent" options={GROUPS} value={group} onChange={setGroup} />
      {group === 'noise' ? (
        <>
          <div role="group" aria-label="Tipo de ruido" className="grid grid-cols-3 gap-x-2 gap-y-[7px]">
            <Tile label="None" height={TILE_HEIGHT} active={noise === 0} onClick={() => update({ noise: 0 })}>
              <Nothing />
            </Tile>
            {NOISE_KINDS.map(({ id, label }) => (
              <Tile key={id} label={label} height={TILE_HEIGHT} active={noise > 0 && noiseKind === id} onClick={() => update({ noiseKind: id, noise: noise || START.noise })}>
                <NoisePicture kind={id} />
              </Tile>
            ))}
          </div>
          <Slider label="Intensidad" min={0} max={100} value={noise} reset={0} onChange={(value) => update({ noise: value })} />
        </>
      ) : (
        <>
          <div role="group" aria-label="Filtros" className="grid grid-cols-3 gap-x-2">
            <Tile label="None" height={TILE_HEIGHT} active={bgBlur === 0 && vignette === 0} onClick={() => update({ bgBlur: 0, vignette: 0 })}>
              <Nothing />
            </Tile>
            <Tile label="Blur" height={TILE_HEIGHT} active={bgBlur > 0} onClick={() => update({ bgBlur: bgBlur > 0 ? 0 : START.bgBlur })}>
              <span className="absolute inset-0" style={{ background: 'radial-gradient(circle at 28% 30%, #f4efe6, transparent 38%), radial-gradient(circle at 72% 74%, #8f8478, transparent 48%), linear-gradient(120deg, #cfc6bb, #a89c90)' }} />
            </Tile>
            <Tile label="Viñeta" height={TILE_HEIGHT} active={vignette > 0} onClick={() => update({ vignette: vignette > 0 ? 0 : START.vignette })}>
              <span className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 32%, rgba(0, 0, 0, 0.85) 92%), linear-gradient(120deg, #d9d2c8, #a89c90)' }} />
            </Tile>
          </div>
          <div className="grid gap-2">
            <Slider label="Desenfoque" min={0} max={80} value={bgBlur} reset={0} onChange={(value) => update({ bgBlur: value })} />
            <Slider label="Viñeta" min={0} max={100} value={vignette} reset={0} onChange={(value) => update({ vignette: value })} />
          </div>
        </>
      )}
    </div>
  )
}

export function BackgroundEffects() {
  return (
    <MoreButton bare title="Efectos de fondo" width={WIDTH} icon={<IconTexture size={18} />}>
      <Effects />
    </MoreButton>
  )
}
