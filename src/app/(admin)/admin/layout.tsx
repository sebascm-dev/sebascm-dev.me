// Admin shell layout — Server Component with defense-in-depth auth check
import './admin.css'
import { cookies } from 'next/headers'
import { Toaster } from 'sonner'
import { requireAdmin } from '@/lib/auth'
import { about } from '@/data/about'
import { getProfile } from '@/app/actions/profile'
import { listProjects } from '@/app/actions/projects'
import { AdminNav, SettingsRow } from '@/components/admin/AdminNav'
import { AdminPortalReveal } from '@/components/admin/AdminPortalReveal'
import { AdminUserRow, SidebarSearch } from '@/components/admin/AdminSidebarLinks'
import { CommandMenuProvider } from '@/components/admin/CommandMenu'
import { MobileNav } from '@/components/admin/MobileNav'
import { Sidebar, SidebarProvider, SidebarToggle } from '@/components/admin/Sidebar'
import { readSidebar } from '@/components/admin/sidebarCookies'
import { ConfirmProvider } from '@/components/admin/ui/Confirm'

/** Fichas que caben en la barra lateral; en el menú de comandos están todas. */
const RECENT_PROJECTS = 6

/** Al salir de la caché, la fecha ya es un texto. */
const time = (date: Date | string | null) => new Date(date ?? 0).getTime()

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin()

  const [profile, rows, cookieStore] = await Promise.all([
    getProfile(),
    // La navegación tiene que salir aunque falle la lista.
    listProjects().catch(() => []),
    cookies(),
  ])
  const sidebar = readSidebar((name) => cookieStore.get(name)?.value)
  const user = {
    name: [profile?.firstName, profile?.lastName1].filter(Boolean).join(' ') || about.name,
    email: profile?.email || about.email,
    avatar: profile?.avatarUrl ?? about.photo,
  }
  const projects = rows
    .toSorted((a, b) => time(b.updatedAt) - time(a.updatedAt))
    .map(({ id, title, published }) => ({ id, title, published: !!published }))

  return (
    <AdminPortalReveal>
      <SidebarProvider initial={sidebar}>
        <ConfirmProvider>
          <CommandMenuProvider projects={projects}>
            <div className="flex min-h-dvh bg-canvas text-sm text-ink">
              <Sidebar>
                {/* Tan alta como la cabecera de las páginas, que queda al lado. */}
                <div className="flex h-14 shrink-0 items-center gap-1 px-2">
                  <SidebarSearch />
                  <SidebarToggle inside />
                </div>
                <AdminNav projects={projects.slice(0, RECENT_PROJECTS)} />
                <div className="space-y-1 border-t border-line p-2">
                  <SettingsRow />
                  <AdminUserRow user={user} />
                </div>
              </Sidebar>

              <main className="min-w-0 flex-1 max-lg:pb-(--admin-tabbar)">{children}</main>
              <MobileNav user={user} />
            </div>
            <Toaster
              theme="dark"
              position="bottom-right"
              mobileOffset={{ bottom: 'var(--admin-tabbar)' }}
              closeButton
              toastOptions={{
                style: {
                  background: 'var(--ds-card)',
                  border: '1px solid var(--ds-line)',
                  color: 'var(--ds-ink)',
                  borderRadius: 12,
                  fontFamily: 'var(--font-geist-sans)',
                },
              }}
            />
          </CommandMenuProvider>
        </ConfirmProvider>
      </SidebarProvider>
    </AdminPortalReveal>
  )
}
