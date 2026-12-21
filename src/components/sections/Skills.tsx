'use client'

import { motion } from 'framer-motion'
import { IconLayout, IconDatabase, IconTerminal2 } from '@tabler/icons-react'
import { skillCategories } from '@/data/skills'
import SkillBadge from '@/components/ui/SkillBadge'

const CATEGORY_ICONS = [IconLayout, IconDatabase, IconTerminal2]

export default function Skills() {
  return (
    <section id="skills" className="relative z-10 border-t border-[var(--border)] bg-[var(--background)] py-28">
      <div className="mx-auto w-full max-w-5xl px-6">
        <div className="mb-14 flex items-center gap-4">
          <p className="font-mono text-xs uppercase tracking-[0.25em] text-[var(--accent)]">
            Stack técnico
          </p>
          <div className="h-px flex-1 bg-white/[0.06]" />
        </div>

        <div className="mb-12 max-w-2xl">
          <h2 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
            Herramientas con las que{' '}
            <span className="text-[var(--foreground)]/35">construyo y despliego.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--foreground)]/55 sm:text-base">
            Stack moderno orientado a productos web rápidos, mantenibles y preparados para crecer desde el primer despliegue.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {skillCategories.map((category, ci) => {
            const CategoryIcon = CATEGORY_ICONS[ci % CATEGORY_ICONS.length]
            return (
              <motion.div
                key={category.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.45, delay: ci * 0.08, ease: 'easeOut' }}
                className="rounded-2xl border border-white/[0.08] bg-[#111113] p-5"
              >
                <div className="mb-5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <CategoryIcon size={16} className="text-white/45" />
                    <h3 className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-white/80">
                      {category.name}
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-white/30 tabular-nums">
                    {category.skills.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {category.skills.map((skill) => (
                    <SkillBadge key={skill.name} skill={skill} />
                  ))}
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
