'use client'

import type { ReactNode } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import type { Icon } from '@tabler/icons-react'
import { LinkPendingHint } from './LinkPendingHint'
import { MAIN_PAGES, SETTINGS_PAGE, isCurrent, type AdminProject } from './pages'
import { cx } from './ui'

const ROW = 'flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors'

function RowContent({ active, children }: { active: boolean; children: ReactNode }) {
  // Se ilumina en 0 ms al pulsar, antes incluso de que responda un fallo frío de caché.
  const { pending } = useLinkStatus()
  return (
    <span className={cx(ROW, active || pending ? 'bg-active text-ink' : 'text-muted hover:bg-hover hover:text-ink')}>
      {children}
      <LinkPendingHint />
    </span>
  )
}

function NavRow({ href, icon: Glyph, label }: { href: string; icon: Icon; label: string }) {
  const active = isCurrent(href, usePathname())
  return (
    <Link href={href} prefetch={!active} aria-current={active ? 'page' : undefined} className="block rounded-md">
      <RowContent active={active}>
        <Glyph size={16} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </RowContent>
    </Link>
  )
}

export const SettingsRow = () => <NavRow {...SETTINGS_PAGE} />

export function AdminNav({ projects }: { projects: AdminProject[] }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Panel" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <div className="space-y-0.5">
        {MAIN_PAGES.map((page) => (
          <NavRow key={page.href} {...page} />
        ))}
      </div>

      {projects.length > 0 && (
        <section aria-labelledby="nav-projects" className="mt-3 border-t border-line pt-3">
          <h2 id="nav-projects" className="px-2.5 pb-1.5 text-xs text-faint">
            Fichas recientes
          </h2>
          <div className="space-y-0.5">
            {projects.map(({ id, title, published }) => {
              const href = `/admin/projects/${id}`
              const active = pathname === href
              return (
                <Link key={id} href={href} prefetch={false} aria-current={active ? 'page' : undefined} className="block rounded-md">
                  <RowContent active={active}>
                    <span aria-hidden="true" className={cx('mx-1 size-2 shrink-0 rounded-full', published ? 'bg-ok' : 'bg-faint')} />
                    <span className="truncate">{title}</span>
                    <span className="sr-only">{published ? 'Publicada' : 'Borrador'}</span>
                  </RowContent>
                </Link>
              )
            })}
          </div>
        </section>
      )}
    </nav>
  )
}
