// What the lists of cards of the right column have in common.

import type { ReactNode } from 'react'
import css from './studio.module.css'
import { cx } from './ui'

export const CARD_WIDTH = 200

/** Room that a list of cards scrolls in, up to the edges of the column. */
export const ROOM = 'min-h-0 flex-1 -mx-[10px] px-[10px] pb-14'
export const CARDS = 'grid auto-rows-max'

export const List = ({ children }: { children: ReactNode }) => <div className={cx(css.scroll, css.cards, ROOM, CARDS, 'gap-2.5 pt-2')}>{children}</div>

/** A list under its name, which stays in sight. */
export const NamedList = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <>
    <div className="shrink-0 h-6 mt-1.5 flex items-center justify-between">
      <h2 className="text-[14px] text-[var(--ink-2)]">{title}</h2>
      {action}
    </div>
    <List>{children}</List>
  </>
)
