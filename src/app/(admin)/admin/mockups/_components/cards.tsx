// What the lists of cards of the right column have in common.

import type { ReactNode } from 'react'
import css from './studio.module.css'
import { cx } from './ui'

/** Width of the columns, as in the style sheet, and of what fills them once padded. */
const COLUMN = 264
export const CARD_WIDTH = COLUMN - 20

/** Room that a list of cards scrolls in, up to the edges of the column. */
export const ROOM = 'min-h-0 flex-1 -mx-[10px] px-[10px] pb-14'
export const CARDS = 'grid auto-rows-max'

export const List = ({ children }: { children: ReactNode }) => <div className={cx(css.scroll, css.cards, ROOM, CARDS, 'gap-2.5 pt-2')}>{children}</div>

/** A list under its name, which stays in sight. */
export const NamedList = ({ title, note, action, children }: { title: string; /** Why there is nothing to choose, when that is so. */ note?: string; action?: ReactNode; children: ReactNode }) => (
  <>
    <div className="shrink-0 min-h-6 mt-1.5 flex items-center justify-between">
      <div>
        <h2 className="text-[14px] text-[var(--ink-2)]">{title}</h2>
        {note && <p className="text-[12px] leading-4 text-[var(--ink-3)]">{note}</p>}
      </div>
      {action}
    </div>
    <List>
      {note ? (
        <div inert className="contents [&>*]:opacity-35">
          {children}
        </div>
      ) : (
        children
      )}
    </List>
  </>
)
