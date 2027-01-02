'use client'

// Menú de comandos (Ctrl K o ⌘ K): saltar a cualquier página, ficha o acción
// del panel escribiendo un trozo de su nombre.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { IconChartBar, IconExternalLink, IconGitBranch, IconLayoutSidebar, IconLogout, IconPlus, IconSearch, type Icon } from '@tabler/icons-react'
import { MAIN_PAGES, PROFILE_PAGE, SETTINGS_PAGE, type AdminProject } from './pages'
import { useSidebar } from './Sidebar'
import { useLogout } from './useLogout'
import { Kbd } from './ui'
import { useConfirm } from './ui/Confirm'
import css from './ui/ui.module.css'

type Command = {
  id: string
  group: string
  label: string
  /** Otras palabras con las que también se encuentra. */
  words?: string
  hint?: string
  icon?: Icon
  /** Punto de estado de una ficha, en lugar del icono. */
  published?: boolean
  href?: string
  external?: boolean
  run?: () => void
}

const CommandContext = createContext<() => void>(() => {})

/** Abre el menú de comandos. */
export const useCommandMenu = () => useContext(CommandContext)

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Todas las palabras escritas tienen que estar, en cualquier orden y sin mirar tildes. */
export function findCommands<T extends Pick<Command, 'group' | 'label' | 'words'>>(commands: T[], query: string): T[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  return commands.filter(({ group, label, words: more = '' }) => {
    const text = plain(`${label} ${more} ${group}`)
    return words.every((word) => text.includes(word))
  })
}

export function CommandMenuProvider({ projects, children }: { projects: AdminProject[]; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const sidebar = useSidebar()
  const pathname = usePathname()
  const [query, setQuery] = useState('')
  const [picked, pick] = useState(0)
  const [, leave] = useLogout()
  const ask = useConfirm()

  const open = useCallback(() => {
    if (dialog.current?.open) return
    setQuery('')
    pick(0)
    dialog.current?.showModal()
  }, [])
  const close = () => dialog.current?.close()

  // Cierra el menú si el usuario navega con atrás/adelante del navegador.
  useEffect(() => {
    if (dialog.current?.open) dialog.current.close()
  }, [pathname])

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      if (event.repeat) return
      if (dialog.current?.open) dialog.current.close()
      else open()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  const commands = useMemo<Command[]>(
    () => [
      ...[...MAIN_PAGES, PROFILE_PAGE, SETTINGS_PAGE].map((page) => ({ ...page, id: page.href, group: 'Páginas' })),
      { id: 'repos', group: 'Páginas', label: 'GitHub · Repositorios', icon: IconGitBranch, href: '/admin/github?view=repos' },
      { id: 'analytics', group: 'Páginas', label: 'GitHub · Análisis', words: 'racha lenguajes', icon: IconChartBar, href: '/admin/github?view=analytics' },
      { id: 'new', group: 'Acciones', label: 'Crear una ficha', words: 'nuevo proyecto añadir', icon: IconPlus, href: '/admin/projects/new' },
      { id: 'web', group: 'Acciones', label: 'Ver la web', words: 'portada abrir sitio', icon: IconExternalLink, href: '/', external: true },
      ...(sidebar
        ? [
            {
              id: 'sidebar',
              group: 'Acciones',
              label: sidebar.open ? 'Ocultar la barra lateral' : 'Mostrar la barra lateral',
              words: 'menú',
              hint: 'Ctrl B',
              icon: IconLayoutSidebar,
              run: sidebar.toggle,
            },
          ]
        : []),
      {
        id: 'logout',
        group: 'Acciones',
        label: 'Cerrar sesión',
        words: 'salir',
        icon: IconLogout,
        run: () =>
          ask({
            title: '¿Cerrar sesión?',
            description: 'Tendrás que volver a entrar para usar el panel. Si tienes cambios sin guardar, se pierden.',
            action: 'Cerrar sesión',
            onConfirm: leave,
          }),
      },
      ...projects.map(({ id, title, published }) => ({
        id: `project-${id}`,
        group: 'Fichas',
        label: title,
        words: published ? 'publicada' : 'borrador',
        hint: published ? 'Publicada' : 'Borrador',
        published,
        href: `/admin/projects/${id}`,
      })),
    ],
    [projects, sidebar, leave, ask],
  )
  const found = findCommands(commands, query)
  const current = Math.min(picked, found.length - 1)

  const move = (to: number) => {
    const next = (to + found.length) % found.length
    pick(next)
    list.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (event: KeyboardEvent) => {
    // Lo que se teclea aquí no es para los atajos de la página de detrás.
    if (!(event.ctrlKey || event.metaKey)) event.nativeEvent.stopPropagation()
    if (!found.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      move(current + (event.key === 'ArrowDown' ? 1 : -1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.click()
    }
  }

  return (
    <CommandContext.Provider value={open}>
      {children}
      <dialog
        ref={dialog}
        className={css.command}
        aria-label="Menú de comandos"
        onKeyDown={onKeyDown}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
          <IconSearch size={18} className="shrink-0 text-faint" aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={found[current] && `command-${found[current].id}`}
            aria-label="Buscar en el panel"
            autoComplete="off"
            spellCheck={false}
            placeholder="¿Qué necesitas?"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              pick(0)
              list.current?.scrollTo(0, 0)
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none! placeholder:text-faint"
          />
          <button type="button" onClick={close} aria-label="Cerrar" className="cursor-pointer rounded">
            <Kbd>Esc</Kbd>
          </button>
        </div>
        <div ref={list} id="command-list" role="listbox" aria-label="Resultados" className={css.commandList}>
          {found.map((command, i) => {
            const { id, group, label, hint, icon: Glyph, published, href, external, run } = command
            const props = {
              id: `command-${id}`,
              role: 'option',
              tabIndex: -1,
              'aria-selected': i === current,
              className: css.commandItem,
              onPointerMove: () => i !== current && pick(i),
              onClick: () => {
                close()
                run?.()
              },
            }
            const inside = (
              <>
                {Glyph ? (
                  <Glyph size={18} aria-hidden="true" />
                ) : (
                  <span aria-hidden="true" className={`mx-[5px] size-2 shrink-0 rounded-full ${published ? 'bg-ok' : 'bg-faint'}`} />
                )}
                <span className="truncate">{label}</span>
                {hint && <span className="ml-auto shrink-0 text-xs text-faint">{hint}</span>}
              </>
            )
            return (
              <div key={id} role="presentation">
                {group !== found[i - 1]?.group && (
                  <p role="presentation" className="px-3 pt-3 pb-1.5 text-xs text-faint">
                    {group}
                  </p>
                )}
                {!href ? (
                  <button type="button" {...props}>
                    {inside}
                  </button>
                ) : external ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
                    {inside}
                  </a>
                ) : (
                  <Link href={href} prefetch={false} {...props}>
                    {inside}
                  </Link>
                )}
              </div>
            )
          })}
          {!found.length && (
            <p role="status" className="px-3 py-10 text-center text-sm text-muted">
              Nada coincide con «{query}».
            </p>
          )}
        </div>
      </dialog>
    </CommandContext.Provider>
  )
}
