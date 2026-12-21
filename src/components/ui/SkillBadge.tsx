import type { Skill } from '@/lib/types'
import * as SiIcons from 'react-icons/si'

interface SkillBadgeProps {
  skill: Skill
}

type SiIconKey = keyof typeof SiIcons

const LEVEL_SEGMENTS: Record<NonNullable<Skill['level']>, number> = {
  básico: 1,
  intermedio: 2,
  avanzado: 3,
}

export default function SkillBadge({ skill }: SkillBadgeProps) {
  const IconComponent = SiIcons[skill.icon as SiIconKey] as
    | React.ComponentType<{ size?: number; className?: string }>
    | undefined
  const activeSegments = skill.level ? LEVEL_SEGMENTS[skill.level] : 0

  return (
    <div className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 transition-all duration-200 hover:border-cyan-400/35 hover:bg-cyan-400/[0.06]">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-black/40 transition-colors duration-200 group-hover:border-cyan-400/35 group-hover:bg-cyan-400/10">
        {IconComponent && (
          <IconComponent
            size={15}
            className="text-white/55 transition-colors duration-200 group-hover:text-cyan-300"
          />
        )}
      </div>

      <span className="truncate text-sm font-medium text-white/80 transition-colors duration-200 group-hover:text-white">
        {skill.name}
      </span>

      {skill.level && (
        <div className="ml-auto flex items-center gap-2 pl-2">
          <span className="font-mono text-[10px] capitalize text-white/30 transition-colors group-hover:text-white/50">
            {skill.level}
          </span>
          <span className="flex items-center gap-0.5" aria-hidden="true">
            {[1, 2, 3].map((step) => (
              <span
                key={step}
                className={`h-1.5 w-2.5 rounded-full transition-colors ${
                  step <= activeSegments
                    ? 'bg-cyan-400/75 group-hover:bg-cyan-300'
                    : 'bg-white/[0.08]'
                }`}
              />
            ))}
          </span>
        </div>
      )}
    </div>
  )
}
