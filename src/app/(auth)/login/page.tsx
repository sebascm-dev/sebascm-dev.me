// Server component — metadata + renders LoginForm
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getAdminUser } from '@/lib/auth'
import Link from 'next/link'
import { IconArrowLeft } from '@tabler/icons-react'
import Landscape from './Landscape'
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
    <div className="relative grid min-h-dvh w-full grid-rows-[clamp(9rem,25svh,16rem)_1fr] md:grid-cols-2 md:grid-rows-1">
      <header className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-5 md:px-[4vw] md:py-10">
        <Link href="/" className="text-xl font-semibold tracking-[-0.055em] text-white">
          sebascm<span className="text-cyan-300">.</span>dev
        </Link>
        <Link href="/" className="group inline-flex items-center gap-2 text-sm text-zinc-300 transition-colors hover:text-white">
          <IconArrowLeft aria-hidden size={16} className="motion-safe:transition-transform group-hover:-translate-x-1" />
          Volver al portfolio
        </Link>
      </header>
      <div className="relative overflow-hidden bg-[#061114]">
        <Landscape />
        <div aria-hidden="true" className="absolute top-[21%] left-[32%] hidden aspect-square w-[min(11%,9vh)] rounded-full bg-[#e0edea] md:block" />
        <div className="absolute bottom-10 left-[4vw] hidden md:block">
          <p className="text-base font-medium tracking-tight text-white">Sebastián Contreras Marín</p>
          <p className="mt-1 font-mono text-xs text-[#97b4b7]">Huelva, España</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 pt-8 pb-[max(2rem,8svh)] md:px-10 md:py-28">
        <LoginForm />
      </div>
    </div>
  )
}
