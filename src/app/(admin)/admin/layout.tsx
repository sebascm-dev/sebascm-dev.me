// Admin shell layout — Server Component with defense-in-depth auth check
import './admin.css'
import styles from './github/dashboard.module.css'
import { cookies } from 'next/headers'
import { Toaster } from 'sonner'
import { requireAdmin } from '@/lib/auth'
import { logout } from '@/app/actions/auth'
import { about } from '@/data/about'
import { getProfile } from '@/app/actions/profile'
import { IconLogout } from '@tabler/icons-react'
import { AdminNav } from '@/components/admin/AdminNav'
import { AdminPortalReveal } from '@/components/admin/AdminPortalReveal'
import { AdminProfileLink, AdminSettingsLink } from '@/components/admin/AdminSidebarLinks'
import { Breadcrumb } from '@/components/admin/Breadcrumb'
import { Sidebar, SidebarProvider, SidebarToggle } from '@/components/admin/Sidebar'
import { readSidebar } from '@/components/admin/sidebarCookies'
import { Fira_Code, Fira_Sans } from 'next/font/google'

const firaCode = Fira_Code({
  subsets: ['latin'],
  variable: '--font-fira-code',
  display: 'swap',
})

const firaSans = Fira_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-fira-sans',
  display: 'swap',
})

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requireAdmin()

  const profileData = await getProfile()
  const avatarSrc = profileData?.avatarUrl ?? about.photo
  const cookieStore = await cookies()
  const sidebar = readSidebar((name) => cookieStore.get(name)?.value)

  return (
    <AdminPortalReveal>
      <SidebarProvider initial={sidebar}>
        <div className={`${styles.shell} min-h-screen bg-[#0a0a0a] text-white flex ${firaCode.variable} ${firaSans.variable} font-[var(--font-fira-sans)]`}>

          {/* Sidebar */}
          <Sidebar>

            {/* User profile — click to go to profile settings */}
            <AdminProfileLink avatarSrc={avatarSrc} name={about.name} email={about.email} />

            <AdminNav />

            {/* Ajustes + Logout — pinned to bottom */}
            <div className="px-3 py-4 border-t border-[#1a1a1a] space-y-1">
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1"><AdminSettingsLink /></div>
                <SidebarToggle besideSettings />
              </div>
              <form action={logout}>
                <button
                  type="submit"
                  className="flex items-center gap-2.5 w-full px-3 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer"
                >
                  <IconLogout size={16} />
                  Cerrar sesión
                </button>
              </form>
            </div>
          </Sidebar>

          {/* Main content */}
          <main className="min-w-0 flex-1 p-8 overflow-auto">
            <div className="w-full">
              <div className="mb-6 flex items-center gap-2">
                <SidebarToggle />
                <Breadcrumb />
              </div>
              {children}
            </div>
          </main>
          <Toaster position="top-right" richColors closeButton />
        </div>
      </SidebarProvider>
    </AdminPortalReveal>
  )
}
