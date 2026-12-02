ALTER TABLE public.partidos
  ADD COLUMN IF NOT EXISTS set1_a integer,
  ADD COLUMN IF NOT EXISTS set1_b integer,
  ADD COLUMN IF NOT EXISTS set2_a integer,
  ADD COLUMN IF NOT EXISTS set2_b integer,
  ADD COLUMN IF NOT EXISTS set3_a integer,
  ADD COLUMN IF NOT EXISTS set3_b integer,
  ADD COLUMN IF NOT EXISTS set4_a integer,
  ADD COLUMN IF NOT EXISTS set4_b integer,
  ADD COLUMN IF NOT EXISTS set5_a integer,
  ADD COLUMN IF NOT EXISTS set5_b integer;

ALTER TABLE public.partidos
  DROP CONSTRAINT IF EXISTS partidos_estado_check,
  ADD CONSTRAINT partidos_estado_check
    CHECK (estado IN ('programado', 'validado', 'finalizado', 'pase_directo')),
  DROP CONSTRAINT IF EXISTS partidos_resultado_validado_check,
  ADD CONSTRAINT partidos_resultado_validado_check
    CHECK (
      estado NOT IN ('validado', 'finalizado')
      OR (marcador_a IS NOT NULL AND marcador_b IS NOT NULL)
    ),
  ADD CONSTRAINT partidos_set1_marcadores_check
    CHECK (
      (set1_a IS NULL AND set1_b IS NULL)
      OR (set1_a IS NOT NULL AND set1_b IS NOT NULL AND set1_a >= 0 AND set1_b >= 0)
    ),
  ADD CONSTRAINT partidos_set2_marcadores_check
    CHECK (
      (set2_a IS NULL AND set2_b IS NULL)
      OR (set2_a IS NOT NULL AND set2_b IS NOT NULL AND set2_a >= 0 AND set2_b >= 0)
    ),
  ADD CONSTRAINT partidos_set3_marcadores_check
    CHECK (
      (set3_a IS NULL AND set3_b IS NULL)
      OR (set3_a IS NOT NULL AND set3_b IS NOT NULL AND set3_a >= 0 AND set3_b >= 0)
    ),
  ADD CONSTRAINT partidos_set4_marcadores_check
    CHECK (
      (set4_a IS NULL AND set4_b IS NULL)
      OR (set4_a IS NOT NULL AND set4_b IS NOT NULL AND set4_a >= 0 AND set4_b >= 0)
    ),
  ADD CONSTRAINT partidos_set5_marcadores_check
    CHECK (
      (set5_a IS NULL AND set5_b IS NULL)
      OR (set5_a IS NOT NULL AND set5_b IS NOT NULL AND set5_a >= 0 AND set5_b >= 0)
    );
