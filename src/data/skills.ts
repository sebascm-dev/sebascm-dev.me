import type { SkillCategory } from '@/lib/types'

export const skillCategories: SkillCategory[] = [
  {
    name: 'Frontend',
    skills: [
      { name: 'Next.js', icon: 'SiNextdotjs', level: 'intermedio' },
      { name: 'React', icon: 'SiReact', level: 'intermedio' },
      { name: 'TypeScript', icon: 'SiTypescript', level: 'intermedio' },
      { name: 'Tailwind CSS', icon: 'SiTailwindcss', level: 'intermedio' },
      { name: 'Framer Motion', icon: 'SiFramer', level: 'básico' },
    ],
  },
  {
    name: 'Backend & Datos',
    skills: [
      { name: 'Supabase', icon: 'SiSupabase', level: 'intermedio' },
      { name: 'PostgreSQL', icon: 'SiPostgresql', level: 'intermedio' },
      { name: 'Drizzle ORM', icon: 'SiDrizzle', level: 'intermedio' },
      { name: 'Node.js', icon: 'SiNodedotjs', level: 'básico' },
      { name: 'Cloudflare R2', icon: 'SiCloudflare', level: 'básico' },
    ],
  },
  {
    name: 'Infra & Workflow',
    skills: [
      { name: 'Vercel', icon: 'SiVercel', level: 'intermedio' },
      { name: 'Git', icon: 'SiGit', level: 'intermedio' },
      { name: 'GitHub', icon: 'SiGithub', level: 'intermedio' },
      { name: 'Vitest', icon: 'SiVitest', level: 'básico' },
      { name: 'GitHub Actions', icon: 'SiGithubactions', level: 'básico' },
    ],
  },
]
