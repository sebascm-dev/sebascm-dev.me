'use client'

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

  const isActive = (href: string) =>
    href === '/admin' ? pathname === '/admin' : pathname.startsWith(href)

  return (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {navItems.map((item) => {
        const active = isActive(item.href)
        return (
          <div key={item.href}>
            {/* /admin/github lee ahora del snapshot en Supabase (~20 ms): se precarga igual que el resto */}
            <Link
              href={item.href}
              prefetch={active ? false : true}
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
