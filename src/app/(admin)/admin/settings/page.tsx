import { Suspense } from 'react'
import { IconKeyboard, IconLogout, IconUserShield } from '@tabler/icons-react'
import { logout } from '@/app/actions/auth'
import { Button, Card, CardFooter, CardTitle, Kbd, Skeleton } from '@/components/admin/ui'
import { Page } from '@/components/admin/ui/Page'
import { requireAdmin } from '@/lib/auth'
import { getSettings } from '@/lib/settings'
import { SettingsForm } from './_components/SettingsForm'

const SHORTCUTS = [
  { keys: ['Ctrl', 'K'], label: 'Buscar una página, una ficha o una acción' },
  { keys: ['Ctrl', 'B'], label: 'Esconder o mostrar la barra lateral' },
  { keys: ['Ctrl', 'S'], label: 'Guardar la ficha o el perfil' },
  { keys: ['Esc'], label: 'Cerrar lo que esté abierto' },
]

async function SettingsContent() {
  return <SettingsForm initialData={await getSettings()} />
}

export default async function SettingsPage() {
  const user = await requireAdmin()

  return (
    <Page title="Ajustes" width="text">
      <div className="grid gap-6">
        <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
          <SettingsContent />
        </Suspense>

        <Card aria-labelledby="shortcuts-title" className="max-lg:hidden">
          <CardTitle id="shortcuts-title" icon={IconKeyboard}>
            Atajos de teclado
          </CardTitle>
          <ul className="divide-y divide-line-soft px-5">
            {SHORTCUTS.map(({ keys, label }) => (
              <li key={label} className="flex min-h-12 items-center justify-between gap-4">
                {label}
                <span className="flex gap-1">
                  {keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          <CardFooter>El estudio de mockups tiene los suyos: están en su botón ⌘.</CardFooter>
        </Card>

        <Card aria-labelledby="session-title">
          <CardTitle id="session-title" icon={IconUserShield}>
            Sesión
          </CardTitle>
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5">
            <p className="min-w-0">
              <span className="block text-[13px] text-muted">Has entrado como</span>
              <span className="mt-0.5 block truncate font-medium">{user.email}</span>
            </p>
            <form action={logout}>
              <Button type="submit" icon={<IconLogout size={16} aria-hidden="true" />}>
                Cerrar sesión
              </Button>
            </form>
          </div>
        </Card>
      </div>
    </Page>
  )
}
