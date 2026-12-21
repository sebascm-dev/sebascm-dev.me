// Static Server Component — metadata + renders LoginForm.
// Already-signed-in admins are redirected in src/proxy.ts so /login stays
// statically prerendered on the CDN and prefetches in full from /.
import type { Metadata } from 'next'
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

export default function LoginPage() {
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0a0a0a]">
      <HeroBackground />
      <LoginForm />
    </div>
  )
}
