import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { startCapture } from '@/app/actions/mockup-agent'
import { FilmPrompt } from './FilmPrompt'
import { sessionKey } from './agent-session'

vi.mock('@/app/actions/mockup-agent', () => ({ startCapture: vi.fn(async () => 'token-nuevo') }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const repoUrl = 'https://github.com/demo/app'
const guide = {
  shots: [{ device: 'móvil' as const, caption: 'Agenda', screen: 'Citas', prepare: 'Demo', avoid: 'Datos' }],
  mockups: [],
  beats: ['Elegir día | Hay tres horarios libres.'],
  sources: [],
}
const writeText = vi.fn().mockResolvedValue(undefined)
vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }))
afterEach(() => {
  sessionStorage.clear()
  vi.clearAllMocks()
})
const press = () => fireEvent.click(screen.getByText(/Crear y copiar prompt de vídeo/))

it('abre la sesión con el guion y copia el encargo completo', async () => {
  render(<FilmPrompt id={7} repoUrl={repoUrl} guide={guide} />)
  press()
  const box = await screen.findByLabelText<HTMLTextAreaElement>('Prompt de vídeo para el agente')
  expect(startCapture).toHaveBeenCalledWith(7, location.origin, repoUrl, expect.objectContaining({ beats: guide.beats }))
  for (const text of ['token-nuevo', 'prepare_demo', 'film_guide', 'scout_app', 'promo.json', 'narrate_film', 'record_film', 'film_stills', 'render_film', 'finish_demo', 'Nunca publiques'])
    expect(box.value).toContain(text)
  // La ficha no admite SRT: el encargo no puede decir que los subtítulos se suben desde ella
  expect(box.value).toContain('solo admite MP4 o WebM: los subtítulos no se suben ahí')
  expect(writeText).toHaveBeenCalledWith(box.value)
})

it('reutiliza la sesión que ya abrieron los mockups', async () => {
  sessionStorage.setItem(sessionKey(7), JSON.stringify({ token: 'token-abierto', target: repoUrl, interactive: true, expires: Date.now() + 60000 }))
  render(<FilmPrompt id={7} repoUrl={repoUrl} guide={guide} />)
  press()
  const box = await screen.findByLabelText<HTMLTextAreaElement>('Prompt de vídeo para el agente')
  expect(box.value).toContain('token-abierto')
  expect(startCapture).not.toHaveBeenCalled()
})

it('explica qué falta sin repositorio y qué hacer si hay un lote abierto', async () => {
  const { rerender } = render(<FilmPrompt repoUrl="" guide={guide} />)
  expect(screen.getByText(/Crear y copiar prompt de vídeo/).closest('button')!.disabled).toBe(true)
  vi.mocked(startCapture).mockRejectedValueOnce(Error('ocupado'))
  rerender(<FilmPrompt id={7} repoUrl={repoUrl} guide={guide} />)
  press()
  expect((await screen.findByRole('alert')).textContent).toContain('ciérralo')
})
