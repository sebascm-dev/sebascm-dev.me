'use client'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconDeviceDesktop, IconDeviceMobile, IconMaximize, IconMinimize } from '@tabler/icons-react'
import type { ProjectView } from '@/lib/project-editor'
import type { GroveTheme } from '@/lib/project-plot'
import ProjectSheet from '@/components/plot/ProjectSheet'
import s from './editor.module.css'

export function ProjectPreview({
  view,
  theme,
  progress = '',
}: {
  view: ProjectView
  theme: GroveTheme
  progress?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [mobile, setMobile] = useState(false)
  const [wide, setWide] = useState(false)
  const [scale, setScale] = useState(1)
  const [width, height] = mobile ? [390, 844] : [1440, 900]
  useLayoutEffect(() => {
    const element = box.current!
    const observer = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      const fit = Math.min(w / width, h / height)
      setScale(wide ? fit * 0.97 : Math.min(1, fit * 0.9))
    })
    observer.observe(element)
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWide(false)
    }
    window.addEventListener('keydown', close)
    target?.ownerDocument.addEventListener('keydown', close)
    return () => {
      observer.disconnect()
      window.removeEventListener('keydown', close)
      target?.ownerDocument.removeEventListener('keydown', close)
    }
  }, [width, height, target, wide])

  const mount = useCallback((frame: HTMLIFrameElement | null) => {
    const doc = frame?.contentDocument
    if (!doc?.body || doc.documentElement.dataset.mounted) return
    doc.documentElement.dataset.mounted = 'true'
    doc.documentElement.className = document.documentElement.className
    document
      .querySelectorAll('style,link[rel="stylesheet"]')
      .forEach((node) => doc.head.append(node.cloneNode(true)))
    doc.body.className = document.body.className
    doc.body.style.margin = '0'
    setTarget(doc.body)
  }, [])
  return (
    <section className={s.preview} data-wide={wide}>
      <header>
        <span className={s.eyebrow} role="status" style={{ color: progress ? 'var(--gold)' : undefined }}>
          {progress || 'Vista previa'}
        </span>
        <div className={s.segment}>
          <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>
            <IconDeviceDesktop size={16} />
            Escritorio
          </button>
          <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>
            <IconDeviceMobile size={16} />
            Móvil
          </button>
        </div>
        <button type="button" aria-label={wide ? 'Reducir vista' : 'Ampliar vista'} onClick={() => setWide(!wide)}>
          {wide ? <IconMinimize size={17} /> : <IconMaximize size={17} />}
        </button>
      </header>
      <div className={s.viewport} ref={box}>
        <iframe
          title="Ficha interactiva"
          srcDoc="<!doctype html><html lang='es'><head></head><body></body></html>"
          style={{
            width,
            height,
            transform: 'translate(-50%,-50%) scale(' + scale + ')',
            borderRadius: mobile ? 26 : 8,
          }}
          ref={mount}
          onLoad={(event) => mount(event.currentTarget)}
        />
        {target &&
          createPortal(<ProjectSheet view={view} theme={theme} preview previewSummary={!!progress} />, target)}
      </div>
      <footer>
        <span>
          {width} × {height}
        </span>
        <span>
          {view.media.length} archivos · {Math.round(scale * 100)} %
        </span>
      </footer>
    </section>
  )
}
