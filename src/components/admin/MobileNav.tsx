'use client'

// En el móvil no hay barra lateral: la navegación flota abajo, al alcance del pulgar.

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { IconChevronRight, IconDots, IconExternalLink, IconLogout, IconSearch } from '@tabler/icons-react'
import { Avatar } from './AdminSidebarLinks'
import { useCommandMenu } from './CommandMenu'
import { MAIN_PAGES, PROFILE_PAGE, SETTINGS_PAGE, isCurrent, isWorkspace, type AdminUser } from './pages'
import { useLogout } from './useLogout'
import { cx } from './ui'
import { useConfirm } from './ui/Confirm'
import css from './ui/ui.module.css'

const CELL = 'flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-[11px] transition-colors'

export function MobileNav({ user }: { user: AdminUser }) {
  const pathname = usePathname()
  const sheet = useRef<HTMLDialogElement>(null)
  const openMenu = useCommandMenu()
  const [leaving, leave] = useLogout()
  const ask = useConfirm()

  // Cierra la hoja si el usuario navega con atrás/adelante del navegador.
  useEffect(() => {
    if (sheet.current?.open) sheet.current.close()
  }, [pathname])

  if (isWorkspace(pathname)) return null

  const more = [PROFILE_PAGE, SETTINGS_PAGE].some(({ href }) => isCurrent(href, pathname))
  const close = () => sheet.current?.close()

  return (
    <div className="lg:hidden">
      <nav
        aria-label="Panel"
        className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 mx-auto flex h-16 max-w-md gap-1 rounded-2xl border border-line bg-[#0f0f0fd9] p-1.5 shadow-[0_8px_30px_#000c] backdrop-blur-xl"
      >
        {MAIN_PAGES.map(({ href, label, icon: Glyph }) => {
          const active = isCurrent(href, pathname)
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={cx(CELL, active ? 'bg-active text-ink' : 'text-muted')}>
              <Glyph size={20} aria-hidden="true" />
              {label}
            </Link>
          )
        })}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => sheet.current?.showModal()}
          className={cx(CELL, more ? 'bg-active text-ink' : 'text-muted')}
        >
          <IconDots size={20} aria-hidden="true" />
          Más
        </button>
      </nav>

      <dialog
        ref={sheet}
        aria-label="Más opciones"
        className={css.sheet}
        // Tanto elegir algo como tocar fuera la cierran.
        onClick={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).closest('a, button')) close()
        }}
      >
        <div aria-hidden="true" className="mx-auto mt-1 mb-3 h-1 w-9 rounded-full bg-line-strong" />
        <Link href={PROFILE_PAGE.href} aria-label={`Perfil de ${user.name}`} className="flex items-center gap-3 rounded-xl border border-line p-3">
          <Avatar user={user} size={40} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium">{user.name}</span>
            <span className="block truncate text-[13px] text-faint">{user.email}</span>
          </span>
          <IconChevronRight size={18} className="shrink-0 text-faint" aria-hidden="true" />
        </Link>
        <hr />
        <button type="button" className={css.menuItem} onClick={openMenu}>
          <IconSearch size={18} aria-hidden="true" />
          Buscar en el panel
        </button>
        <Link href={SETTINGS_PAGE.href} className={css.menuItem}>
          <SETTINGS_PAGE.icon size={18} aria-hidden="true" />
          {SETTINGS_PAGE.label}
        </Link>
        <a href="/" target="_blank" rel="noopener noreferrer" className={css.menuItem}>
          <IconExternalLink size={18} aria-hidden="true" />
          Ver la web
        </a>
        <hr />
        <button
          type="button"
          disabled={leaving}
          className={css.menuItem}
          onClick={() =>
            ask({
              title: '¿Cerrar sesión?',
              description: 'Tendrás que volver a entrar para usar el panel. Si tienes cambios sin guardar, se pierden.',
              action: 'Cerrar sesión',
              onConfirm: leave,
            })
          }
        >
          <IconLogout size={18} aria-hidden="true" />
          {leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}
        </button>
      </dialog>
    </div>
  )
}
