'use client'

import dynamic from 'next/dynamic'
import { POND_HEIGHT, POND_TEXTURE_SRC, POND_WIDTH } from './pond-shader'

// Carga diferida del shader WebGL fuera del bundle crítico de la portada:
// muestra la textura estática optimizada al instante y activa el agua animada tras hidratar.
const HeroPond = dynamic(() => import('./HeroPond'), {
  ssr: false,
  loading: () => (
    <div className="relative aspect-[5/4] w-full select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={POND_TEXTURE_SRC}
        alt=""
        aria-hidden="true"
        draggable={false}
        width={POND_WIDTH}
        height={POND_HEIGHT}
        decoding="async"
        className="pointer-events-none block h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.72)]"
      />
    </div>
  ),
})

export default function HeroPondLoader() {
  return <HeroPond />
}
