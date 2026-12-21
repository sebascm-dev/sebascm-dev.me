-- No se publican repositorios nuevos hasta marcarlos en Ajustes.
ALTER TABLE public.settings
  ADD COLUMN IF NOT EXISTS activity_repo_ids text[] NOT NULL DEFAULT '{}';
