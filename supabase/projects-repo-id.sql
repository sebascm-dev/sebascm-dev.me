-- Un repositorio, un proyecto: lo que se ve en la web se elige en Proyectos, no en Ajustes.
-- Se puede repetir sin riesgo. Hay que ejecutarlo ANTES de desplegar el código que usa repo_id.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS repo_id varchar(64) CONSTRAINT projects_repo_id_unique UNIQUE;

-- Los repositorios que ya estaban marcados en Ajustes pasan a tener ficha visible, con los textos y las
-- capturas que hasta ahora estaban escritos en el código.
INSERT INTO public.projects (slug, title, description, cover_url, live_url, repo_url, repo_id, created_at, tech_stack, published)
SELECT ficha.slug, ficha.title, ficha.description, ficha.cover_url, ficha.live_url, ficha.repo_url, ficha.repo_id, ficha.created_at::timestamp, ficha.tech_stack, true
FROM (VALUES
  ('fisioterapia-celia', 'Fisioterapia Celia', 'Portal de pacientes: citas, historial y contacto con la clínica.',
   '/images/sites/celiamunozfisio.webp', 'https://celiamunozfisio.com',
   'https://github.com/sebascm-dev/celiamunozfisio.com', 'R_kgDORNY51w', '2026-02-10T22:18:20Z',
   ARRAY['Supabase', 'Framer Motion', 'Next.js', 'React', 'Tailwind CSS', 'TypeScript', 'JavaScript', 'CSS']),
  ('condado-padel-academy', 'Condado Padel Academy', 'Web de una academia de pádel: escuela, torneos y comunidad.',
   '/images/sites/condadopadelacademy.webp', 'https://condadopadelacademy-com.vercel.app',
   'https://github.com/sebascm-dev/condadopadelacademy.com', 'R_kgDOSIkb-g', '2026-04-21T11:44:50Z',
   ARRAY['Supabase', 'Framer Motion', 'Next.js', 'React', 'Tailwind CSS', 'TypeScript', 'CSS', 'JavaScript']),
  ('sebascm-dev', 'sebascm-dev.com', 'Este portfolio.',
   NULL, 'https://sebascm-dev.vercel.app',
   'https://github.com/sebascm-dev/sebascm-dev.me', 'R_kgDOR7gZkA', '2026-04-06T21:38:58Z',
   ARRAY['Supabase', 'Drizzle', 'Framer Motion', 'Next.js', 'OpenAI', 'React', 'Tailwind CSS', 'TypeScript', 'Vitest', 'JavaScript', 'Python', 'CSS'])
) AS ficha (slug, title, description, cover_url, live_url, repo_url, repo_id, created_at, tech_stack)
WHERE ficha.repo_id IN (SELECT unnest(activity_repo_ids) FROM public.settings)
ON CONFLICT DO NOTHING;

-- settings.activity_repo_ids ya no se usa. Se conserva para poder volver a la versión anterior.
