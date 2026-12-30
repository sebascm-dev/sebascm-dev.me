'use client'

// Los extremos de la barra lateral: el buscador, arriba, y la cuenta, abajo.

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTransition } from 'react'
import { IconDots, IconExternalLink, IconLogout, IconSearch } from '@tabler/icons-react'
import { logout } from '@/app/actions/auth'
import { useCommandMenu } from './CommandMenu'
import { PROFILE_PAGE, SETTINGS_PAGE, isCurrent, type AdminUser } from './pages'
import { Kbd, buttonLook, cx } from './ui'
import { Menu, MenuItem, MenuLink } from './ui/Menu'

export function SidebarSearch() {
  const openMenu = useCommandMenu()
  return (
    <button
      type="button"
      onClick={openMenu}
      className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md border border-line bg-card px-2.5 text-sm text-muted transition-colors hover:border-line-strong hover:text-ink"
    >
      <IconSearch size={16} aria-hidden="true" />
      Buscar…
      <span className="ml-auto">
        <Kbd>Ctrl K</Kbd>
      </span>
    </button>
  )
}

export function Avatar({ user, size = 28 }: { user: AdminUser; size?: number }) {
  return (
    <Image
      src={user.avatar}
      alt=""
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover ring-1 ring-line"
      style={{ width: size, height: size }}
    />
  )
}

export function AdminUserRow({ user }: { user: AdminUser }) {
  const active = isCurrent(PROFILE_PAGE.href, usePathname())
  const [leaving, startLeaving] = useTransition()
  return (
    <div className="flex items-center gap-1">
      <Link
        href={PROFILE_PAGE.href}
        prefetch={!active}
        aria-current={active ? 'page' : undefined}
        title="Abrir el perfil"
        className={cx('flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1.5 transition-colors', active ? 'bg-active' : 'hover:bg-hover')}
      >
        <Avatar user={user} />
        <span className="min-w-0">
          <span className="block truncate text-sm leading-5">{user.name}</span>
          <span className="block truncate text-xs text-faint">{user.email}</span>
        </span>
      </Link>
      <Menu label="Opciones de la cuenta" trigger={<IconDots size={16} />} look={buttonLook({ variant: 'ghost', size: 'sm', square: true })}>
        <MenuLink {...PROFILE_PAGE}>{PROFILE_PAGE.label}</MenuLink>
        <MenuLink {...SETTINGS_PAGE}>{SETTINGS_PAGE.label}</MenuLink>
        <MenuLink href="/" icon={IconExternalLink} external>
          Ver la web
        </MenuLink>
        <hr />
        <MenuItem icon={IconLogout} disabled={leaving} onClick={() => startLeaving(() => logout())}>
          {leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </MenuItem>
      </Menu>
    </div>
  )
}
