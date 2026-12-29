import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { PlotSummary } from '../PlotSummary'
import { projectView, editionFor } from '@/lib/project-editor'
import { PlotGallery, PlotPanels } from '../PlotGallery'

it('desliza en ambos sentidos, vuelve al inicio y respeta el desplazamiento vertical', () => {
  const media = [1, 2, 3].map(i => ({ kind: 'image' as const, label: 'Foto ' + i, src: '/' + i + '.webp' }))
  const { container } = render(<PlotGallery theme="slab" title="Agenda" media={media} preview />)
  const frame = container.querySelector('[data-project-surface]')!
  const swipe = (x: number, y: number) => {
    fireEvent.touchStart(frame, { touches: [{ clientX: 120, clientY: 100 }] })
    fireEvent.touchEnd(frame, { touches: [], changedTouches: [{ clientX: x, clientY: y }] })
  }
  swipe(200, 105)
  expect(screen.getByAltText('Foto 3')).toBeTruthy()
  swipe(40, 100)
  swipe(40, 100)
  swipe(170, 260)
  swipe(100, 100)
  expect(screen.getByAltText('Foto 2')).toBeTruthy()
})

it('mueve las dos capas con el dedo, invierte el sentido y restaura la foto si se cancela', () => {
  const media = [1, 2, 3].map(i => ({ kind: 'image' as const, label: 'Foto ' + i, src: '/' + i + '.webp' }))
  const { container } = render(<PlotGallery theme="slab" title="Agenda" media={media} preview />)
  const frame = container.querySelector('[data-project-surface]')!
  const layer = (i: number) => frame.querySelector<HTMLElement>(`[data-slide="${i}"]`)!
  frame.getBoundingClientRect = () => new DOMRect(0, 0, 300, 180)
  const touch = (clientX: number) => ({ touches: [{ clientX, clientY: 80 }] })
  fireEvent.touchStart(frame, touch(150))
  fireEvent.touchMove(frame, touch(80))
  expect(layer(0).style.transform).toBe('translateX(-70px)')
  expect(layer(1).style.transform).toBe('translateX(230px)')
  fireEvent.touchMove(frame, touch(190))
  expect(layer(1).style.transform).toBe('')
  expect(layer(2).style.transform).toBe('translateX(-260px)')
  fireEvent.touchCancel(frame)
  expect(layer(0).style.transform).toBe('')
  expect(frame.querySelector('[data-dragging]')).toBeNull()
  expect(screen.getByAltText('Foto 1')).toBeTruthy()
})

it('reutiliza las imágenes de la tira y las vecinas sin descargar el álbum completo', () => {
  const media = Array.from({ length: 10 }, (_, i) => ({
    kind: 'image' as const, src: '/foto-' + i + '.webp', label: 'Foto ' + i,
  }))
  const { container } = render(<PlotGallery theme="slab" title="Agenda" media={media} preview />)
  const surface = container.querySelector('[data-project-surface]')!
  const frames = surface.querySelectorAll('img')
  expect(frames).toHaveLength(5)
  expect(frames[1].getAttribute('loading')).toBe('eager')
  expect(frames[1].getAttribute('fetchpriority')).toBe('low')
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  expect(screen.getByAltText('Foto 1')).toBe(frames[1])
  expect(frames[1].getAttribute('fetchpriority')).toBe('high')
  fireEvent.click(screen.getByRole('button', { name: 'Foto 3' }))
  const next = surface.querySelector('img[src*="foto-4"]')
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  expect(screen.getByAltText('Foto 4')).toBe(next)
})

it('muestra el fotograma inicial en la miniatura y permite volver a las capturas', () => {
  const { container } = render(
    <PlotGallery
      theme="slab"
      title="Proyecto"
      media={[
        { kind: 'image', src: '/portada.png', label: 'Portada' },
        { kind: 'video', src: '/api/project-video/test/1', label: 'Vídeo de presentación' },
        { kind: 'image', src: '/captura.png', label: 'Captura 1' },
      ]}
    />,
  )
  const thumb = screen.getByRole('button', { name: 'Vídeo de presentación' }).querySelector('video')!
  expect(thumb.muted).toBe(true)
  expect(thumb.controls).toBe(false)
  expect(thumb.preload).toBe('metadata')
  Object.defineProperty(thumb, 'duration', { value: 45 })
  fireEvent.loadedMetadata(thumb)
  expect(thumb.currentTime).toBe(0.1)
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  const video = container.querySelector<HTMLVideoElement>('video:not([aria-hidden])')
  expect(video?.getAttribute('preload')).toBe('metadata')
  expect(video?.controls).toBe(false)
  expect(screen.getByRole('button', { name: 'Reproducir vídeo' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Silenciar' }))
  expect(video?.muted).toBe(true)
  fireEvent.playing(video!)
  expect(screen.getByRole('button', { name: 'Pausar vídeo' })).toBeTruthy()
  expect(video?.getAttribute('src')).toBe('/api/project-video/test/1')
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  expect(container.querySelector('video:not([aria-hidden])')).toBeNull()
  expect(screen.getByRole('button', { name: 'Captura 1' }).getAttribute('aria-pressed')).toBe('true')
})

it('abre la captura asociada desde el resumen del móvil', () => {
  const project = {
    title: 'Agenda',
    slug: 'agenda',
    coverUrl: '/inicio.png',
    images: [{ id: 8, key: 'fecha.webp', url: '/fecha.webp', kind: 'content' }],
  }
  const view = projectView(
    project,
    {
      ...editionFor(project),
      features: [{ text: 'Elegir fecha', imageId: 8 }],
      album: [{ id: 8, caption: 'Días libres' }],
    },
    false,
  )
  const { container } = render(
    <PlotPanels
      gallery={<PlotGallery theme="slab" title={view.title} media={view.media} preview />}
      summary={<PlotSummary view={view} />}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Resumen' }))
  fireEvent.click(screen.getByRole('button', { name: 'Ver detalles' }))
  fireEvent.click(screen.getByRole('button', { name: /Elegir fecha/ }))
  expect(container.querySelector('[data-panel]')?.getAttribute('data-panel')).toBe('gallery')
  expect(screen.getByRole('button', { name: 'Días libres' }).getAttribute('aria-pressed')).toBe('true')
})
