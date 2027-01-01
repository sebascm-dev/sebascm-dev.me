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

it('en pantalla completa amplía al tocar la imagen, cierra al tocar fuera y difiere la descarga original', () => {
  const media = [
    { kind: 'image' as const, src: 'https://pub-demo.r2.dev/proyectos/demo/cover.webp', label: 'Portada' },
    { kind: 'image' as const, src: 'https://pub-demo.r2.dev/proyectos/demo/2.webp', label: 'Captura 1' },
  ]
  const { container } = render(<PlotGallery theme="slab" title="Demo" media={media} preview />)
  const dialog = container.querySelector('dialog')!
  dialog.showModal = () => {
    dialog.setAttribute('open', '')
    dialog.querySelector<HTMLButtonElement>('button')?.focus()
  }
  dialog.close = () => {
    dialog.removeAttribute('open')
    fireEvent(dialog, new Event('close'))
  }

  fireEvent.click(screen.getByRole('button', { name: 'Ampliar imagen · Portada' }))
  expect(dialog.hasAttribute('open')).toBe(true)
  expect(document.activeElement).toBe(dialog)
  expect(screen.getByText(/Toca la imagen para ampliar y moverte/i)).toBeTruthy()
  // Encima de la imagen de la ficha va otra a la resolución del visor; solo en la abierta.
  const opened = dialog.querySelectorAll<HTMLImageElement>('[data-slide="0"] img')
  expect(opened).toHaveLength(2)
  expect(opened[1].getAttribute('sizes')).toBe('100vw')
  expect(dialog.querySelectorAll('[data-slide="1"] img')).toHaveLength(1)
  // Sin zoom no se carga todavía la copia original sin optimizar.
  expect(dialog.querySelector('img[src^="/api/images"]')).toBeNull()

  const zoomBtn = screen.getByRole('button', { name: 'Acercar imagen' })
  zoomBtn.getBoundingClientRect = () => new DOMRect(0, 0, 400, 800)
  const slideImg = dialog.querySelector<HTMLImageElement>('[data-slide="0"] img')!
  Object.defineProperty(slideImg, 'naturalWidth', { value: 1600 })
  Object.defineProperty(slideImg, 'naturalHeight', { value: 800 })
  // La imagen ocupa y ∈ [300, 500]. Tocar dentro amplía y usa /api/images en lugar de r2.dev.
  fireEvent.click(zoomBtn, { detail: 1, clientX: 200, clientY: 400 })
  expect(zoomBtn.getAttribute('aria-pressed')).toBe('true')
  const zoomImgs = dialog.querySelectorAll<HTMLImageElement>('[data-slide="0"] img')
  expect(zoomImgs).toHaveLength(3)
  expect(zoomImgs[2].getAttribute('src')).toBe('/api/images/proyectos/demo/cover.webp')

  // Tocar dentro de nuevo reduce.
  fireEvent.click(zoomBtn, { detail: 1, clientX: 200, clientY: 400 })
  expect(zoomBtn.getAttribute('aria-pressed')).toBe('false')

  // Tocar fuera (y = 120) cierra el visor.
  fireEvent.click(zoomBtn, { detail: 1, clientX: 200, clientY: 120 })
  expect(dialog.hasAttribute('open')).toBe(false)
})

it('permite agarrar y arrastrar la tira de miniaturas sin disparar un clic accidental', () => {
  const media = Array.from({ length: 8 }, (_, i) => ({
    kind: 'image' as const,
    src: '/tira-' + i + '.webp',
    label: 'Captura ' + i,
  }))
  const { container } = render(<PlotGallery theme="slab" title="Demo" media={media} preview />)
  const strip = container.querySelector<HTMLElement>('[data-scrollable="true"]')!
  expect(strip).toBeTruthy()
  expect(strip.querySelectorAll('button')).toHaveLength(8)

  Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 400 })
  Object.defineProperty(strip, 'scrollWidth', { configurable: true, value: 800 })
  strip.scrollLeft = 0

  const thumb2 = screen.getByRole('button', { name: 'Captura 2' })
  // Arrastrar 90 px hacia la izquierda desplaza scrollLeft +90 y bloquea el clic al soltar.
  fireEvent.pointerDown(thumb2, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 240 })
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: 'mouse', clientX: 150 })
  expect(strip.dataset.dragging).toBe('true')
  expect(strip.scrollLeft).toBe(90)
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: 'mouse', clientX: 150 })
  expect(strip.dataset.dragging).toBeUndefined()
  fireEvent.click(thumb2, { detail: 1 })
  expect(screen.getByAltText('Captura 0')).toBeTruthy()

  // Un clic normal tras el arrastre selecciona directamente cualquier miniatura de la tira.
  const thumb6 = screen.getByRole('button', { name: 'Captura 6' })
  fireEvent.pointerDown(thumb6, { pointerId: 2, pointerType: 'mouse', button: 0, clientX: 300 })
  fireEvent.pointerUp(window, { pointerId: 2, pointerType: 'mouse', clientX: 301 })
  fireEvent.click(thumb6, { detail: 1 })
  expect(screen.getByAltText('Captura 6')).toBeTruthy()
  expect(thumb6.getAttribute('aria-pressed')).toBe('true')
})

it('activa el modo compacto de desplazamiento con 4 elementos para que móvil muestre 3 miniaturas a la vez', () => {
  const four = Array.from({ length: 4 }, (_, i) => ({
    kind: 'image' as const,
    src: '/cuatro-' + i + '.webp',
    label: 'Foto ' + i,
  }))
  const { container, rerender } = render(<PlotGallery theme="slab" title="Demo" media={four} preview />)
  const compactStrip = container.querySelector<HTMLElement>('[data-scrollable="compact"]')
  expect(compactStrip).toBeTruthy()
  expect(compactStrip?.style.getPropertyValue('--thumb-count')).toBe('4')

  rerender(<PlotGallery theme="slab" title="Demo" media={four.slice(0, 3)} preview />)
  expect(container.querySelector('[data-scrollable]')).toBeNull()
})
