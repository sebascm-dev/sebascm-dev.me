'use client'

// How the video of a device is played: how fast, and whether it is heard, if
// there is anything to hear.

import { IconVolume, IconVolumeOff } from '@tabler/icons-react'
import { SPEEDS, changeFootage, changeSlide, speedName, type Footage } from '@/lib/mockup'
import { Segmented, cx } from './ui'
import { useStudio } from './useStudio'

export function VideoSettings({ slideId, slot, raised = false }: { slideId: string; slot: number; raised?: boolean }) {
  const { doc, changeDoc } = useStudio()
  const video = doc.slides.find(({ id }) => id === slideId)?.media[slot]?.video
  if (!video) return null
  const change = (patch: Partial<Footage>) => changeDoc((d) => changeSlide(d, slideId, (slide) => changeFootage(slide, slot, (own) => ({ ...own, ...patch }))))
  const speed = <Segmented raised={raised} label="Velocidad" options={SPEEDS.map((id) => ({ id, label: speedName(id) }))} value={video.speed} onChange={(speed) => change({ speed })} />
  if (video.sound === null) return speed
  const name = video.sound ? 'Quitar el sonido' : 'Poner el sonido'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_34px] gap-1.5">
      {speed}
      <button
        type="button"
        title={name}
        aria-label={name}
        onClick={() => change({ sound: !video.sound })}
        className={cx('h-[34px] grid place-items-center rounded-[8px] transition-colors hover:bg-[var(--over)] hover:text-[var(--ink)] active:scale-95', raised ? 'bg-white/[0.06]' : 'bg-[var(--control)]', video.sound ? 'text-[var(--ink)]' : 'text-[var(--ink-3)]')}
      >
        {video.sound ? <IconVolume size={17} /> : <IconVolumeOff size={17} />}
      </button>
    </div>
  )
}
