import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AgentGallery } from './AgentGallery'
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error'
import { candidates, preparedBatch, acceptCandidate, startCapture } from '@/app/actions/mockup-agent'
import { approvedKey, sessionKey } from './agent-session'

vi.mock('@/app/actions/mockup-agent', () => ({
  preparedBatch: vi.fn(async () => null),
  startCapture: vi.fn(async () => 'demo-token'),
  candidates: vi.fn(async () => [{ order: 1, kind: 'mockup', caption: 'Agenda', hash: 'demo' }]),
  inspectCandidate: vi.fn(async () => 'data:image/webp;base64,AAAA'),
  acceptCandidate: vi.fn(async () => ({ id: 42, caption: 'Agenda' })),
}))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn() } }))
afterEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})
it('solo conecta la demo local y exige abrir, cargar y aprobar antes de subir', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
  const append = vi.fn()
  const guide = {
    shots: [{ device: 'móvil' as const, caption: 'Agenda', screen: 'Citas', prepare: 'Demo', avoid: 'Datos' }],
    mockups: [],
    beats: [],
    sources: ['private.ts'],
  }
  const { container } = render(
    <AgentGallery repoUrl="https://github.com/demo/app" id={7} guide={guide} append={append} cover={vi.fn()} />,
  )
  expect(screen.queryByRole('textbox')).toBeNull()
  fireEvent.click(screen.getByText(/Crear y copiar prompt/))
  const review = await screen.findByText('Revisar')
  expect(startCapture).toHaveBeenCalledWith(7, location.origin, 'https://github.com/demo/app', {
    shots: guide.shots,
    mockups: [],
    beats: [],
  })
  expect(writeText).toHaveBeenCalledTimes(1)
  expect(writeText.mock.calls[0][0]).not.toMatch(/index\.html|demo\.js|demo\.css|en output/i)
  for (const text of [
    'demo-token',
    'prepare_demo',
    'load_demo',
    'finish_demo',
    'create_mockup',
    'detail:',
    'upload_asset',
    'Nunca publiques',
  ])
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(text))
  const dialog = container.querySelector('dialog')!
  dialog.showModal = vi.fn()
  dialog.close = vi.fn()
  fireEvent.click(review)
  const approve = await screen.findByText(/Sin datos privados/)
  expect(approve.hasAttribute('disabled')).toBe(true)
  fireEvent.load(container.querySelector('img')!)
  fireEvent.click(approve)
  expect(review.textContent).toBe('Aceptada')
  expect(review.dataset.accepted).toBe('true')
  expect(screen.getByText('Por revisar · 0')).toBeTruthy()
  expect(acceptCandidate).not.toHaveBeenCalled()
  fireEvent.click(await screen.findByText(/Subir a la biblioteca/))
  await waitFor(() => expect(append).toHaveBeenCalledWith([{ id: 42, caption: 'Agenda' }]))
})

it('abre el lote local sin iniciar una captura ni publicar', async () => {
  vi.mocked(preparedBatch).mockResolvedValueOnce({
    token: 'pending',
    count: 11,
    reviewOnly: true,
    expires: Date.now() + 60000,
    target: 'Demo',
    interactive: false,
  })
  render(
    <AgentGallery
      repoUrl="https://github.com/demo/app"
      id={4}
      guide={{ shots: [], mockups: [], beats: [], sources: [] }}
      append={vi.fn()}
      cover={vi.fn()}
    />,
  )
  fireEvent.click(await screen.findByText(/Ejemplo anterior sin verificar/))
  await screen.findByText('Revisar')
  expect(startCapture).not.toHaveBeenCalled()
  expect(acceptCandidate).not.toHaveBeenCalled()
})

const repoUrl = 'https://github.com/demo/app'
function openTray() {
  sessionStorage.setItem(
    sessionKey(7),
    JSON.stringify({ token: 'demo-token', target: repoUrl, interactive: true, expires: Date.now() + 60000 }),
  )
  return render(
    <AgentGallery
      repoUrl={repoUrl}
      id={7}
      guide={{ shots: [], mockups: [], beats: [], sources: [] }}
      append={vi.fn()}
      cover={vi.fn()}
    />,
  )
}

it('conserva las aprobadas al recargar, pero no aprueba una imagen distinta', async () => {
  const first = openTray()
  const dialog = first.container.querySelector('dialog')!
  dialog.showModal = vi.fn()
  dialog.close = vi.fn()
  fireEvent.click(await screen.findByText('Revisar'))
  await screen.findByText(/Sin datos privados/)
  fireEvent.load(first.container.querySelector('img')!)
  fireEvent.click(screen.getByText(/Sin datos privados/))
  first.unmount()

  const second = openTray()
  expect(await screen.findByText('Aceptada')).toBeTruthy()
  expect(screen.getByText('Por revisar · 0')).toBeTruthy()
  expect(screen.getByText(/Subir a la biblioteca.* · 1/)).toBeTruthy()
  expect(acceptCandidate).not.toHaveBeenCalled()
  second.unmount()

  vi.mocked(candidates).mockResolvedValueOnce([{ order: 1, kind: 'mockup', caption: 'Agenda', hash: 'otra' }])
  openTray()
  expect(await screen.findByText('Revisar')).toBeTruthy()
  expect(screen.queryByText(/Subir a la biblioteca/)).toBeNull()
  await waitFor(() => expect(localStorage.getItem(approvedKey(7))).toBeNull())
})

it('en una pestaña anterior al despliegue pide recargar y no dice que la sesión ha caducado', async () => {
  vi.mocked(candidates).mockRejectedValueOnce(new UnrecognizedActionError('no encontrada'))
  openTray()
  expect((await screen.findByRole('alert')).textContent).toMatch(/versión nueva.*recarga la página/)
})

it('mantiene las aprobadas al pasar de la sesión del agente a la bandeja privada', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  localStorage.setItem(approvedKey(7), '["demo"]')
  const inbox = {
    token: 'review',
    count: 1,
    reviewOnly: true,
    expires: Date.now() + 60000,
    target: 'Bandeja privada',
    interactive: false,
  }
  vi.mocked(preparedBatch).mockResolvedValueOnce(inbox).mockResolvedValueOnce(inbox)
  vi.mocked(candidates).mockRejectedValueOnce(Error('Sesión no disponible'))
  openTray()
  expect(await screen.findByText(/Bandeja privada del proyecto/)).toBeTruthy()
  expect(await screen.findByText('Aceptada')).toBeTruthy()
  expect(candidates).toHaveBeenLastCalledWith(7, 'review')
})
