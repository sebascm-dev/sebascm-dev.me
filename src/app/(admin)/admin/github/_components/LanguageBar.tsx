import { IconCode } from '@tabler/icons-react'
import { Card, CardTitle } from '@/components/admin/ui'
import { formatPercent } from '@/lib/github/format'
import type { LanguageShare } from '@/lib/github/types'

// Names and percentages are always written, so color never carries identity alone.
const SHADES = ['#22d3ee', '#a78bfa', '#fbbf77', '#687384'] as const
const VISIBLE_LANGUAGES = 3

interface LanguageBarProps {
  languages: LanguageShare[]
}

export function LanguageBar({ languages }: LanguageBarProps) {
  const visible = languages.slice(0, VISIBLE_LANGUAGES)
  const rest = languages.slice(VISIBLE_LANGUAGES)
  const segments =
    rest.length > 0
      ? [
          ...visible,
          {
            name: 'Otros',
            bytes: rest.reduce((sum, language) => sum + language.bytes, 0),
            share: rest.reduce((sum, language) => sum + language.share, 0),
          },
        ]
      : visible

  return (
    <Card aria-labelledby="languages-title">
      <CardTitle
        id="languages-title"
        icon={IconCode}
        aside={
          <span className="text-[13px] text-faint" title="No depende del periodo seleccionado">
            Global
          </span>
        }
      >
        Lenguajes
      </CardTitle>
      <div className="p-4 @[38rem]:px-5">

      {segments.length === 0 ? (
        <p className="text-sm text-muted">Sin datos de lenguajes</p>
      ) : (
        <>
          <div aria-hidden="true" className="mb-3 flex h-2 gap-[2px] overflow-hidden rounded-[4px]">
            {segments.map((segment, index) => (
              <span
                key={segment.name}
                style={{ flexGrow: segment.share, flexBasis: 0, minWidth: 2, backgroundColor: SHADES[index] }}
              />
            ))}
          </div>
          <ul className="space-y-1.5">
            {segments.map((segment, index) => (
              <li key={segment.name} className="flex items-center justify-between gap-3 text-[13px]">
                <span className={`flex items-center gap-2 ${index === 0 ? 'text-ink' : 'text-muted'}`}>
                  <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SHADES[index] }} />
                  <span translate="no">{segment.name}</span>
                </span>
                <span className={`[font-variant-numeric:tabular-nums] ${index === 0 ? 'text-ink' : 'text-muted'}`}>
                  {formatPercent(segment.share)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      </div>
    </Card>
  )
}
