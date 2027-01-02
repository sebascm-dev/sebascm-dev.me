'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { warmPondAssets } from './pond-assets'
import { POND_HEIGHT, POND_TEXTURE_SRC, POND_WIDTH } from './pond-shader'
import { sceneReady } from './scene-ready'

/** En la franja 1024–1279 px (lg:hidden xl:block) el estanque está oculto: no descargamos ni abrimos WebGL. */
const POND_VISIBLE_QUERY = '(max-width: 1023px), (min-width: 1280px)'

// Carga diferida del shader WebGL fuera del bundle crítico de la portada:
// muestra la textura estática optimizada al instante y activa el agua animada tras hidratar.
const loadPond = () => {
  warmPondAssets()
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
    if (saveData) {
      // Sin shader WebGL la imagen estática ya cubre el estanque: avisa a SceneLoader para no esperar 3,8 s.
      sceneReady('pond')
      return
    }
    const query = typeof window.matchMedia === 'function' ? window.matchMedia(POND_VISIBLE_QUERY) : null
    const sync = () => {
      const shown = query ? query.matches : true
      if (shown) {
        warmPondAssets()
        setVisible(true)
      } else {
        setVisible(false)
        sceneReady('pond')
      }
    }
    sync()
    query?.addEventListener('change', sync)
    return () => query?.removeEventListener('change', sync)
  }, [])

  return <div>{visible ? <HeroPond /> : <PondPreview />}</div>
}
