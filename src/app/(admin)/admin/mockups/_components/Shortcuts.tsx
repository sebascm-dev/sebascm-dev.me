'use client'

import { IconArrowBackUp, IconArrowForwardUp, IconCommand } from '@tabler/icons-react'
import css from './studio.module.css'
import { IconButton, Pill, Popover, cx, usePopover } from './ui'
import { useStudio } from './useStudio'

type Group = { group: string; keys: [keys: string, action: string][]; /** In pictures or in a film only; in both, by default. */ of?: 'pictures' | 'film' }

const PANELS: Group['keys'] = [
  ['S', 'Diapositiva'],
  ['M', 'Mockup'],
  ['T', 'Texto'],
]

/** Handled by the editor, except for those of the pointer; see useCanvasGestures and Timeline. */
const SHORTCUTS: Group[] = [
  {
    group: 'General',
    keys: [
      ['Ctrl V', 'Pegar una captura'],
      ['Ctrl Z', 'Deshacer'],
      ['Ctrl ⇧ Z', 'Rehacer'],
      ['Ctrl P', 'Vista previa'],
      ['Ctrl E', 'Descargar'],
      ['Ctrl ⇧ C', 'Copiar la imagen'],
      ['Ctrl \\', 'Ocultar los ajustes'],
      ['Ctrl B', 'Panel de administración'],
    ],
  },
  {
    group: 'Reproducción',
    of: 'film',
    keys: [
      ['Espacio', 'Reproducir o parar'],
      ['Mantener Espacio', 'Ver a 2×'],
      ['← →', 'Mover el cabezal'],
      ['Ctrl ← →', 'Diapositiva anterior o siguiente'],
    ],
  },
  {
    group: 'Bloques',
    of: 'film',
    keys: [
      ['⇧ Clic', 'Elegir varios'],
      ['Ctrl C', 'Copiar'],
      ['Ctrl X', 'Cortar'],
      ['Ctrl V', 'Pegar'],
      ['Ctrl D', 'Duplicar'],
      ['Supr', 'Eliminar'],
    ],
  },
  { group: 'Paneles', of: 'pictures', keys: PANELS },
  { group: 'Paneles', of: 'film', keys: [...PANELS, ['A', 'Música y efectos']] },
  {
    group: 'Diapositivas',
    of: 'pictures',
    keys: [
      ['N', 'Nueva'],
      ['Ctrl D', 'Duplicar'],
      ['← →', 'Anterior o siguiente'],
    ],
  },
  { group: 'Diapositivas', of: 'film', keys: [['N', 'Nueva']] },
  {
    group: 'Línea de tiempo',
    of: 'film',
    keys: [
      ['Rueda', 'Recorrerla'],
      ['Ctrl Rueda', 'Acercar o alejar'],
    ],
  },
  {
    group: 'Lienzo',
    keys: [
      ['Rueda', 'Mover el mockup'],
      ['Ctrl Rueda', 'Acercar o alejar'],
      ['⇧ Arrastrar', 'Más precisión'],
      ['Z', 'Zoom o inclinación'],
      ['Intro', 'Ordenar'],
    ],
  },
]

export function ShortcutsButton({ side = 'bottom' }: { side?: 'top' | 'bottom' }) {
  const { doc } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const groups = SHORTCUTS.filter(({ of }) => !of || of === (doc.animated ? 'film' : 'pictures'))
  return (
    <>
      <IconButton ref={ref} title="Atajos de teclado" active={open} onClick={toggle}>
        <IconCommand size={18} />
      </IconButton>
      <Popover open={open} onClose={close} anchor={ref} side={side} width={280} title="Atajos" align="end" bare>
        <div className={cx(css.thinScroll, 'max-h-[420px] p-4 grid gap-5')}>
          {groups.map(({ group, keys }) => (
            <section key={group}>
              <h3 className="mb-0.5 text-[14px] text-[var(--ink-2)]">{group}</h3>
              <dl className="text-[14px]">
                {keys.map(([combo, action]) => (
                  <div key={combo} className="min-h-[37px] py-1.5 flex items-center justify-between gap-3 border-b border-white/[0.06] last:border-0">
                    <dt className="leading-[18px]">{action}</dt>
                    <dd className="shrink-0 flex gap-[5px]">
                      {combo.split(' ').map((key) => (
                        <kbd key={key} className="h-5 min-w-5 px-[5px] grid place-items-center rounded-[6px] bg-[#f0f0f0] font-[inherit] text-[12px] font-medium leading-none text-black shadow-[0_1.5px_0_#8a8a8a]">
                          {key}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Popover>
    </>
  )
}

export function HistoryButtons() {
  const { undo, redo, canUndo, canRedo } = useStudio()
  return (
    <Pill>
      <IconButton data-keep-popover title="Deshacer (Ctrl+Z)" disabled={!canUndo} onClick={undo} className="w-[38px]">
        <IconArrowBackUp size={18} />
      </IconButton>
      <IconButton data-keep-popover title="Rehacer (Ctrl+Mayús+Z)" disabled={!canRedo} onClick={redo} className="w-[38px]">
        <IconArrowForwardUp size={18} />
      </IconButton>
    </Pill>
  )
}
