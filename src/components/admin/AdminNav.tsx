'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link, { useLinkStatus } from 'next/link'
import { IconLayoutDashboard, IconBrandGithub, IconFolderCode, IconDeviceImac } from '@tabler/icons-react'
import { LinkPendingHint } from './LinkPendingHint'

const navItems = [
  { href: '/admin', label: 'Dashboard', icon: IconLayoutDashboard },
  { href: '/admin/projects', label: 'Proyectos', icon: IconFolderCode },
  { href: '/admin/mockups', label: 'Mockups', icon: IconDeviceImac },
  { href: '/admin/github', label: 'GitHub', icon: IconBrandGithub },
]

type NavIcon = (typeof navItems)[number]['icon']

function NavLinkInner({ icon: Icon, label, active }: { icon: NavIcon; label: string; active: boolean }) {
  // Ilumina la pestaña en 0 ms al pulsar (antes incluso de que responda un fallo frío de caché)
  const { pending } = useLinkStatus()
  const highlighted = active || pending

  return (
    <span
      className={
        highlighted
          ? 'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-[var(--font-fira-sans)] text-white bg-[#1a1a1a] transition-colors'
          : 'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-[var(--font-fira-sans)] text-gray-400 hover:text-white hover:bg-[#1a1a1a] transition-colors'
      }
    >
      <Icon size={16} className={highlighted ? 'text-[#22d3ee]' : undefined} />
      <span>{label}</span>
      <LinkPendingHint />
    </span>
  )
}

export function AdminNav() {
  const pathname = usePathname()
  // Precarga GitHub al mostrar intención (hover/focus/toque) o en segundo plano tras 1 s de inactividad,
  // así también es instantáneo en móvil o en clics rápidos sin pasar antes el cursor.
  const [warmGithub, setWarmGithub] = useState(false)

  useEffect(() => {
    if (warmGithub || pathname.startsWith('/admin/github')) return

    let idleId: number | null = null
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(() => setWarmGithub(true), { timeout: 2000 })
      } else {
        setWarmGithub(true)
      }
    }, 1000)

    return () => {
      window.clearTimeout(timer)
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      }
    }
  }, [pathname, warmGithub])

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href)

  return (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {navItems.map((item) => {
        const active = isActive(item.href)
        const warmIfGithub = () => {
          if (item.href === '/admin/github' && !warmGithub) setWarmGithub(true)
        }
        return (
          <div key={item.href}>
            <Link
              href={item.href}
              prefetch={active ? false : item.href === '/admin/github' && !warmGithub ? null : true}
              onMouseEnter={warmIfGithub}
              onFocus={warmIfGithub}
              onPointerDown={warmIfGithub}
              className="block cursor-pointer"
            >
              <NavLinkInner icon={item.icon} label={item.label} active={active} />
            </Link>
          </div>
        )
      })}
    </nav>
  )
}
