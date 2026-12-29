'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { warmPondAssets } from './pond-assets'
import { POND_HEIGHT, POND_TEXTURE_SRC, POND_WIDTH } from './pond-shader'
import { SCENE_MIN_WIDTH } from './scene-stage'

// Carga diferida del shader WebGL fuera del bundle crítico de la portada:
// muestra la textura estática optimizada al instante y activa el agua animada tras hidratar.
const loadPond = () => {
  warmPondAssets()
  // El modelo 3D de los patos lo pide HeroDuckLayer; se adelanta para que no espere a que llegue el estanque
  if (window.innerWidth >= SCENE_MIN_WIDTH) void import('./duck-three').catch(() => {})
  return import('./HeroPond')
}
function PondPreview() {
  return (
    <div className="relative aspect-[5/4] w-full select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={POND_TEXTURE_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={POND_WIDTH}
        height={POND_HEIGHT}
        fetchPriority="high"
        decoding="async"
        className="pointer-events-none block h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.72)]"
      />
    </div>
  )
}
const HeroPond = dynamic(loadPond, { ssr: false, loading: PondPreview })

export default function HeroPondLoader() {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    warmPondAssets()
    const wake = window.setTimeout(() => setVisible(true), 0)
    return () => window.clearTimeout(wake)
  }, [])

  return <div>{visible ? <HeroPond /> : <PondPreview />}</div>
}
