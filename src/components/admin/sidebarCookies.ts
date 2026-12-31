/** Si la barra está a la vista en las páginas del panel y en el estudio de mockups; allí es null mientras no se elija. */
export type SidebarState = { panel: boolean; studio: boolean | null }

export const SIDEBAR_COOKIES: Record<keyof SidebarState, string> = {
  panel: 'admin-sidebar',
  studio: 'admin-sidebar-studio',
}

/** @param read Da el valor de una cookie. */
export const readSidebar = (read: (name: string) => string | undefined): SidebarState => {
  const studio = read(SIDEBAR_COOKIES.studio)
  return { panel: read(SIDEBAR_COOKIES.panel) !== 'closed', studio: studio ? studio === 'open' : null }
}
