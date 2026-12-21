'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { IconLayoutDashboard, IconBrandGithub, IconFolderCode, IconDeviceImac } from '@tabler/icons-react'
import { LinkPendingHint } from './LinkPendingHint'

const navItems = [
  { href: '/admin', label: 'Dashboard', icon: IconLayoutDashboard },
  { href: '/admin/projects', label: 'Proyectos', icon: IconFolderCode },
  { href: '/admin/mockups', label: 'Mockups', icon: IconDeviceImac },
  { href: '/admin/github', label: 'GitHub', icon: IconBrandGithub },
]

export function AdminNav() {
  const pathname = usePathname()
  // Precarga GitHub al mostrar intención (hover/focus/toque) para que el clic sea instantáneo
  // sin lanzar consultas a GitHub en frío nada más entrar al dashboard.
  const [warmGithub, setWarmGithub] = useState(false)

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href)

  return (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {navItems.map((item) => {
        const active = isActive(item.href)
        const Icon = item.icon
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
              className={
                active
                  ? 'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-[var(--font-fira-sans)] text-white bg-[#1a1a1a] cursor-pointer'
                  : 'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-[var(--font-fira-sans)] text-gray-400 hover:text-white hover:bg-[#1a1a1a] transition-colors cursor-pointer'
              }
            >
              <Icon
                size={16}
                className={active ? 'text-[#22d3ee]' : undefined}
              />
              <span>{item.label}</span>
              <LinkPendingHint />
            </Link>
          </div>
        )
      })}
    </nav>
  )
}
