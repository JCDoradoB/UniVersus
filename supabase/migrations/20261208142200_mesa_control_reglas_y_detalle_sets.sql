BEGIN;

ALTER TABLE public.torneos
  ADD COLUMN IF NOT EXISTS reglas_personalizadas jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS detalle_sets jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMIT;
