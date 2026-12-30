// Las páginas del panel, en un solo sitio: las leen la barra lateral, la del móvil y el menú de comandos.

import { IconBrandGithub, IconDeviceImac, IconFolderCode, IconLayoutDashboard, IconSettings, IconUser, type Icon } from '@tabler/icons-react'

export interface AdminPage {
  href: string
  label: string
  icon: Icon
}

export const MAIN_PAGES: AdminPage[] = [
  { href: '/admin', label: 'Inicio', icon: IconLayoutDashboard },
  { href: '/admin/projects', label: 'Proyectos', icon: IconFolderCode },
  { href: '/admin/mockups', label: 'Mockups', icon: IconDeviceImac },
  { href: '/admin/github', label: 'GitHub', icon: IconBrandGithub },
]

export const PROFILE_PAGE: AdminPage = { href: '/admin/profile', label: 'Perfil', icon: IconUser }
export const SETTINGS_PAGE: AdminPage = { href: '/admin/settings', label: 'Ajustes', icon: IconSettings }

/** Lo justo de una ficha para poder saltar a ella desde cualquier sitio. */
export interface AdminProject {
  id: number
  title: string
  published: boolean
}

export interface AdminUser {
  name: string
  email: string
  avatar: string
}

export const isCurrent = (href: string, pathname: string) => (href === '/admin' ? pathname === href : pathname.startsWith(href))

/** Pantallas que ocupan todo el móvil y traen su propia barra: allí la de navegación estorba. */
export const isWorkspace = (pathname: string) => /^\/admin\/(mockups|projects\/.)/.test(pathname)
