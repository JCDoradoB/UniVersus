BEGIN;

ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS cancha text,
  ADD COLUMN IF NOT EXISTS hora time;

ALTER TABLE public.partidos
  DROP CONSTRAINT IF EXISTS partidos_estado_check,
  ADD CONSTRAINT partidos_estado_check
    CHECK (estado IN ('programado', 'en_juego', 'validado', 'finalizado', 'pase_directo'));

COMMIT;
