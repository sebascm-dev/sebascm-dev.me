import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { SettingsForm } from '../SettingsForm'

const mocks = vi.hoisted(() => ({ save: vi.fn() }))
const saved = vi.hoisted(() => ({ id: 1, activityTooltipEnabled: false, updatedAt: null }))

vi.mock('@/lib/db', () => ({
  db: { update: () => ({ set: (values: unknown) => ({ where: () => mocks.save(values) }) }) },
}))
vi.mock('@/lib/settings', () => ({ getSettings: async () => saved, SETTINGS_CACHE_TAG: 'settings' }))
vi.mock('@/lib/auth', () => ({ getAdminUser: async () => ({ id: 'owner' }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

it('guarda la ficha de actividad', async () => {
  const user = userEvent.setup()
  render(<SettingsForm initialData={saved} />)
  await user.click(screen.getByRole('checkbox', { name: 'Ficha de actividad' }))
  await user.click(screen.getByText('Guardar ajustes'))
  await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({ activityTooltipEnabled: true })))
})
