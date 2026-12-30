'use client'

import { useMemo, useState, type KeyboardEvent } from 'react'
import { IconX } from '@tabler/icons-react'
import { cx, inputClass } from '@/components/admin/ui'
import { TECH_OPTIONS, findTechIcon } from '@/lib/tech-icons'

const MAX_SUGGESTIONS = 8
/** Las que caben en la ficha pública. */
const SHOWN = 6

/** Buscador con autocompletado: Intro o Tab añaden, y cada tecnología sale con su icono si se conoce. */
export function TechStackPicker({ id, value, onChange }: { id: string; value: string[]; onChange: (next: string[]) => void }) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const selectedLower = useMemo(() => new Set(value.map((tech) => tech.toLowerCase())), [value])

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return TECH_OPTIONS
      .filter((tech) => tech.name.toLowerCase().includes(q) && !selectedLower.has(tech.name.toLowerCase()))
      .slice(0, MAX_SUGGESTIONS)
  }, [query, selectedLower])

  const addTech = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed || selectedLower.has(trimmed.toLowerCase())) return
    onChange([...value, trimmed])
    setQuery('')
    setActiveIndex(0)
  }

  const removeTech = (name: string) => {
    onChange(value.filter((tech) => tech !== name))
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, Math.max(suggestions.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      if (!query.trim()) return
      e.preventDefault()
      addTech(suggestions[activeIndex]?.name ?? query)
    } else if (e.key === 'Backspace' && !query && value.length > 0) {
      removeTech(value[value.length - 1])
    } else if (e.key === 'Escape') {
      setQuery('')
    }
  }

  return (
    <div className="grid min-w-0 gap-2.5">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((tech, i) => {
            const Icon = findTechIcon(tech)
            return (
              <li
                key={tech}
                title={i < SHOWN ? undefined : 'No se ve en la ficha: solo salen las seis primeras'}
                className={cx(
                  'inline-flex h-8 items-center gap-2 rounded-md border border-line bg-card pl-2.5 text-[13px]',
                  i >= SHOWN && 'border-dashed text-faint',
                )}
              >
                {Icon && <Icon size={14} className="text-muted" aria-hidden="true" />}
                {tech}
                <button
                  type="button"
                  onClick={() => removeTech(tech)}
                  className="grid h-full w-7 cursor-pointer place-items-center rounded-r-md text-faint transition-colors hover:bg-active hover:text-ink"
                  aria-label={`Quitar ${tech}`}
                >
                  <IconX size={13} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="relative">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={`${id}-options`}
          aria-activedescendant={suggestions.length ? `${id}-${activeIndex}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Next.js, TypeScript, Supabase…"
          className={inputClass}
        />

        {suggestions.length > 0 && (
          <ul
            id={`${id}-options`}
            role="listbox"
            aria-label="Tecnologías"
            className="absolute z-20 mt-1.5 w-full rounded-xl bg-card p-1.5 shadow-(--ds-shadow-menu)"
          >
            {suggestions.map((tech, i) => (
              <li
                key={tech.name}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === activeIndex}
                onMouseDown={(e) => e.preventDefault()}
                onMouseMove={() => setActiveIndex(i)}
                onClick={() => addTech(tech.name)}
                className={cx(
                  'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 pointer-coarse:min-h-11',
                  i === activeIndex && 'bg-active',
                )}
              >
                <tech.Icon size={15} className="shrink-0 text-muted" aria-hidden="true" />
                {tech.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
