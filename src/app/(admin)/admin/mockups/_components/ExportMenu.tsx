'use client'

// The menu of the button that exports: a picture of what is on the canvas or,
// in an animated document, the film that its slides make.

import { useState } from 'react'
import { IconCheck, IconCircleArrowDown, IconCopy, IconLoader2, IconUpload, type Icon } from '@tabler/icons-react'
import { EXPORT_FORMATS, EXPORT_SCALES, FILM_FORMATS, clockTime, filmLength, filmSize, findFilmFormat, formatResolution, qualityLabel, resolveOutputSize, sideName, slideHasContent, type Fineness } from '@/lib/mockup'
import { drawsFast } from './export/stage'
import css from './studio.module.css'
import { Divider, Popover, Section, Segmented, cx, usePopover } from './ui'
import type { FilmExport } from './useFilmExport'
import { useStudio } from './useStudio'

/** What there is to export: all the slides, or what is on the canvas. */
type Scope = 'all' | 'one'

function ExportButton({ icon: Glyph, busy = false, disabled = false, onClick, children }: { icon: Icon; busy?: boolean; disabled?: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="h-10 flex items-center justify-center gap-2 rounded-[8px] bg-white/[0.12] text-[15px] font-medium transition hover:bg-white/[0.2] active:scale-[0.98] disabled:opacity-60">
      {busy ? <IconLoader2 size={18} className="animate-spin" /> : <Glyph size={18} />}
      {children}
    </button>
  )
}

/** What the file will be like. */
function Facts({ facts }: { facts: [name: string, value: string][] }) {
  return (
    <dl className="min-h-[38px] px-3 py-2 grid content-center gap-1.5 rounded-[10px] border border-white/[0.06] text-[11px] leading-[14px]">
      {facts.map(([name, value]) => (
        <div key={name} className="flex items-center justify-between">
          <dt className="text-[var(--ink-3)]">{name}</dt>
          <dd className="tabular-nums text-[var(--ink-2)]">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const useSlideNumber = () => {
  const { doc, slide } = useStudio()
  return doc.slides.findIndex(({ id }) => id === slide.id) + 1
}

// ─── Pictures ───────────────────────────────────────────────────────────────

function PictureMenu() {
  const { doc, state, changeDoc, exporting, download, copy } = useStudio()
  const number = useSlideNumber()
  const [done, setDone] = useState<'copy' | 'download' | null>(null)
  // Of a film, what is wanted is the frame that is in sight.
  const [chosen, setScope] = useState<Scope>(doc.animated ? 'one' : 'all')
  const ready = doc.slides.filter(slideHasContent)
  const scope = ready.length > 1 ? chosen : 'one'
  // Format and quality belong to the whole document: exporting several slides
  // each in its own format would only be confusing.
  const set = (patch: Partial<Pick<typeof state, 'exportFormat' | 'exportScale'>>) =>
    changeDoc((d) => ({ ...d, slides: d.slides.map((s) => ({ ...s, state: { ...s.state, ...patch } })) }))

  const finish = async (kind: 'copy' | 'download', action: Promise<boolean>) => {
    if (!(await action)) return
    setDone(kind)
    setTimeout(() => setDone(null), 1600)
  }

  return (
    <>
      {ready.length > 1 && (
        <Segmented
          raised
          label="Qué diapositivas"
          options={[
            { id: 'all' as Scope, label: 'Todas' },
            { id: 'one' as Scope, label: doc.animated ? 'Este fotograma' : `Diapositiva ${number}` },
          ]}
          value={scope}
          onChange={setScope}
        />
      )}
      <Section title="Formato">
        <Segmented raised label="Formato" options={EXPORT_FORMATS} value={state.exportFormat} onChange={(exportFormat) => set({ exportFormat })} />
      </Section>
      <Section title="Calidad">
        <Segmented
          raised
          label="Calidad"
          height={56}
          options={EXPORT_SCALES.map((scale) => ({
            id: scale,
            title: `${scale}x`,
            label: (
              <span className="block text-[18px] leading-6">
                {scale}
                <span className="text-[15px]">×</span>
                <span className="block text-[11px] leading-[14px]">{qualityLabel(resolveOutputSize(state.width, state.height, scale).width)}</span>
              </span>
            ),
          }))}
          value={state.exportScale}
          onChange={(exportScale) => set({ exportScale })}
        />
      </Section>
      <Facts facts={[['Resolución final', formatResolution(resolveOutputSize(state.width, state.height, state.exportScale))]]} />
      <Divider />
      {scope === 'all' ? (
        <ExportButton icon={done === 'download' ? IconCheck : IconCircleArrowDown} busy={exporting} disabled={exporting} onClick={() => finish('download', download(true))}>
          {exporting ? 'Generando…' : done === 'download' ? 'Descargadas' : `Descargar las ${ready.length}`}
        </ExportButton>
      ) : (
        <>
          <ExportButton icon={done === 'copy' ? IconCheck : IconCopy} disabled={exporting} onClick={() => finish('copy', copy())}>
            {done === 'copy' ? 'Copiada' : 'Copiar imagen'}
          </ExportButton>
          <ExportButton icon={done === 'download' ? IconCheck : IconCircleArrowDown} busy={exporting} disabled={exporting} onClick={() => finish('download', download())}>
            {exporting ? 'Generando…' : done === 'download' ? 'Descargada' : 'Descargar'}
          </ExportButton>
        </>
      )}
    </>
  )
}

// ─── Films ──────────────────────────────────────────────────────────────────

/** Ms from which a GIF weighs too much for what it is. */
const LONG_GIF = 12_000

function FilmMenu({ film: { choice, setChoice, start }, onStart }: { film: FilmExport; onStart: () => void }) {
  const { doc, slide } = useStudio()
  const number = useSlideNumber()
  const [scope, setScope] = useState<Scope>('all')
  const [fast] = useState(drawsFast)
  const { id, sides, rates, clear } = findFilmFormat(choice.format)
  const { side, rate } = choice.fine[id]
  const setFine = (patch: Partial<Fineness>) => setChoice({ fine: { ...choice.fine, [id]: { side, rate, ...patch } } })

  const only = scope === 'one' && doc.slides.length > 1 ? doc.slides[number - 1] : null
  const slides = only ? [only] : doc.slides
  const length = filmLength({ slides })
  const bare = clear && (choice.bare || slides.some(({ state }) => state.backgroundId === 'transparent'))
  const note =
    id === 'gif' && bare
      ? 'En un GIF no hay transparencia a medias: las sombras salen punteadas. En WebM se ven enteras.'
      : id === 'gif' && length > LONG_GIF
        ? 'Un GIF tan largo ocupa mucho. En MP4 pesará bastante menos.'
        : fast
          ? null
          : 'Este navegador tarda más en crear vídeos. En Chrome es mucho más rápido.'

  return (
    <>
      {doc.slides.length > 1 && (
        <Segmented
          raised
          label="Qué diapositivas"
          options={[
            { id: 'all' as Scope, label: 'Todas' },
            { id: 'one' as Scope, label: `Diapositiva ${number}` },
          ]}
          value={scope}
          onChange={setScope}
        />
      )}
      <Section title="Formato">
        <Segmented raised label="Formato" options={FILM_FORMATS} value={id} onChange={(format) => setChoice({ format })} />
        {clear && slides.some(({ state }) => state.backgroundId !== 'transparent') && (
          <Segmented
            raised
            label="Fondo"
            options={[
              { id: 0, label: 'Con fondo' },
              { id: 1, label: 'Transparente' },
            ]}
            value={Number(choice.bare)}
            onChange={(on) => setChoice({ bare: on === 1 })}
          />
        )}
      </Section>
      <Section title="Resolución">
        <Segmented raised label="Resolución" options={sides.map((px) => ({ id: px, label: sideName(px) }))} value={side} onChange={(px) => setFine({ side: px })} />
      </Section>
      <Section title="Fotogramas por segundo">
        <Segmented raised label="Fotogramas por segundo" options={rates.map((fps) => ({ id: fps, label: fps }))} value={rate} onChange={(fps) => setFine({ rate: fps })} />
      </Section>
      <Facts
        facts={[
          ['Resolución final', formatResolution(filmSize(slide.state, side))],
          ['Duración', clockTime(length)],
        ]}
      />
      {note && <p className="px-1 text-[11px] leading-[14px] text-[var(--ink-3)]">{note}</p>}
      <Divider />
      <ExportButton
        icon={IconCircleArrowDown}
        onClick={() => {
          onStart()
          start(only?.id)
        }}
      >
        {id === 'gif' ? 'Exportar GIF' : 'Exportar vídeo'}
      </ExportButton>
    </>
  )
}

export function ExportMenu({ film }: { film: FilmExport }) {
  const { doc, exporting } = useStudio()
  const { ref, open, toggle, close } = usePopover()
  const [still, setStill] = useState(false)
  return (
    <>
      <button ref={ref} type="button" onClick={toggle} aria-haspopup="dialog" aria-expanded={open} className={cx(css.edge, 'h-9 flex items-center gap-1.5 rounded-[8px] bg-[var(--control)] text-[14px] transition-colors hover:bg-[var(--over)]', doc.animated ? 'px-2.5' : 'px-3.5')}>
        {exporting ? <IconLoader2 size={17} className="animate-spin" /> : <IconUpload size={17} />}
        Exportar
      </button>
      <Popover open={open} onClose={close} anchor={ref} side="bottom" width={240} title="Exportar" align="end" bare dark>
        <div className="p-3 grid grid-cols-1 gap-3">
          {doc.animated && (
            <Segmented
              raised
              label="Qué exportar"
              options={[
                { id: 0, label: 'Vídeo' },
                { id: 1, label: 'Imagen' },
              ]}
              value={Number(still)}
              onChange={(on) => setStill(on === 1)}
            />
          )}
          {doc.animated && !still ? (
            <FilmMenu
              film={film}
              onStart={() => {
                close()
                // Where the keyboard goes back to once the film is made.
                ref.current?.focus()
              }}
            />
          ) : (
            <PictureMenu />
          )}
        </div>
      </Popover>
    </>
  )
}
