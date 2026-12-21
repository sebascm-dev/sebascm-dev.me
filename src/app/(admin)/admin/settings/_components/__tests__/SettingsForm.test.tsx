import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SettingsForm } from '../SettingsForm'

const mocks = vi.hoisted(() => ({
  save: vi.fn(), getSettings: vi.fn(), getAdmin: vi.fn(), repos: vi.fn(), success: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  db: {
    insert: () => ({ values: mocks.save }),
    update: () => ({ set: (values: unknown) => ({ where: () => mocks.save(values) }) }),
  },
}))
vi.mock('@/lib/settings', () => ({ getSettings: mocks.getSettings, SETTINGS_CACHE_TAG: 'settings' }))
vi.mock('@/lib/auth', () => ({ getAdminUser: mocks.getAdmin }))
vi.mock('@/lib/github/queries', () => ({ getActivityRepositories: mocks.repos }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast: { success: mocks.success, error: vi.fn() } }))

const repos = [
  { id: 'a', name: 'web', isPrivate: false },
  { id: 'b', name: 'api', isPrivate: true },
]
const saved = { id: 1, activityRepoIds: ['b'], activityTooltipEnabled: false, updatedAt: null }

describe('public activity selection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getAdmin.mockResolvedValue({ id: 'owner' })
    mocks.getSettings.mockResolvedValue(saved)
    mocks.repos.mockResolvedValue(repos)
  })

  it('starts hidden and saves only chosen IDs, including a private repo when explicitly marked', async () => {
    mocks.getSettings.mockResolvedValue(null)
    const user = userEvent.setup()
    render(<SettingsForm initialData={null} repos={repos} />)
    expect(screen.getByText('Gráfica oculta')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /api/ }))
    await user.click(screen.getByText('Guardar ajustes'))
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      activityRepoIds: ['b'], activityTooltipEnabled: true,
    })))
    expect(screen.getByRole('checkbox', { name: /api/ })).toBeChecked()
  })

  it('restores the selection, switches to public only, then saves an empty list', async () => {
    const user = userEvent.setup()
    render(<SettingsForm initialData={saved} repos={repos} />)
    expect(screen.getByRole('checkbox', { name: /api/ })).toBeChecked()
    await user.click(screen.getByText('Solo públicos'))
    expect(screen.getByRole('checkbox', { name: /api/ })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: /web/ })).toBeChecked()
    await user.click(screen.getByText('Desmarcar todos'))
    await user.click(screen.getByText('Guardar ajustes'))
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      activityRepoIds: [], activityTooltipEnabled: false,
    })))
  })

  it('preserves visibility when GitHub fails to load', async () => {
    const user = userEvent.setup()
    render(<SettingsForm initialData={saved} repos={null} />)
    await user.click(screen.getByRole('checkbox', { name: 'Ficha de actividad' }))
    await user.click(screen.getByText('Guardar ajustes'))
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      activityRepoIds: ['b'], activityTooltipEnabled: true,
    })))
  })
})
