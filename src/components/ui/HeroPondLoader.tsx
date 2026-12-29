'use client'

import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import { POND_HEIGHT, POND_TEXTURE_SRC, POND_WIDTH } from './pond-shader'
import { SCENE_MIN_WIDTH } from './scene-stage'

// Carga diferida del shader WebGL fuera del bundle crítico de la portada:
// muestra la textura estática optimizada al instante y activa el agua animada tras hidratar.
const loadPond = () => {
  // El modelo 3D de los patos lo pide HeroDuckLayer; se adelanta para que no espere a que llegue el estanque
  if (window.innerWidth >= SCENE_MIN_WIDTH) void import('three').catch(() => {})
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
        loading="lazy"
        decoding="async"
        className="pointer-events-none block h-full w-full object-contain drop-shadow-[0_18px_36px_rgba(0,0,0,0.72)]"
      />
    </div>
  )
}
const HeroPond = dynamic(loadPond, { ssr: false, loading: PondPreview })

export default function HeroPondLoader() {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const element = ref.current
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (!element || visible || saveData) return
    if (typeof IntersectionObserver === 'undefined') {
      const wake = window.setTimeout(() => setVisible(true), 0)
      return () => clearTimeout(wake)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      setVisible(true)
    }, { rootMargin: '96px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [visible])

  return <div ref={ref}>{visible ? <HeroPond /> : <PondPreview />}</div>
}
