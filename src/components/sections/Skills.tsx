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
            02 · Stack técnico
          </p>
          <div className="h-px flex-1 bg-gradient-to-r from-[var(--accent)]/30 via-white/[0.06] to-transparent" />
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
                className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0e1012]/90 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
              >
                <div className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />

                <div className="mb-5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                      <CategoryIcon size={16} />
                    </div>
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-white/85">
                      {category.name}
                    </h3>
                  </div>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-white/40 tabular-nums">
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
