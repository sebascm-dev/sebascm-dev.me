/** Si la barra está a la vista en las páginas del panel y en el estudio de mockups. */
export type SidebarState = { panel: boolean; studio: boolean }

export const SIDEBAR_COOKIES: Record<keyof SidebarState, string> = {
  panel: 'admin-sidebar',
  studio: 'admin-sidebar-studio',
}

/** @param read Da el valor de una cookie. */
export const readSidebar = (read: (name: string) => string | undefined): SidebarState => ({
  panel: read(SIDEBAR_COOKIES.panel) !== 'closed',
  studio: read(SIDEBAR_COOKIES.studio) === 'open',
})
