// Server component — metadata + renders LoginForm
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getAdminUser } from '@/lib/auth'
import HeroBackground from '@/components/ui/HeroBackground'
import LoginForm from './LoginForm'

// Keep this page off search engines — the admin panel is a secret easter egg
export const metadata: Metadata = {
  title: 'Acceso al panel · sebascm.dev',
  robots: {
    index: false,
    follow: false,
  },
}

export default async function LoginPage() {
  // Send the signed-in admin straight to the panel. Only the admin: redirecting
  // any session would loop, because /admin sends non-admins back here.
  const admin = await getAdminUser()
  if (admin) redirect('/admin')

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0a0a0a]">
      <HeroBackground />
      <LoginForm />
    </div>
  )
}
