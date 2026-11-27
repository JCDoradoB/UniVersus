-- Generated matches and validated group results.
CREATE TABLE IF NOT EXISTS public.partidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  torneo_id uuid NOT NULL REFERENCES public.torneos(id) ON DELETE CASCADE,
  fase text NOT NULL CHECK (fase IN ('grupos', 'eliminatoria', 'semifinal')),
  grupo text NOT NULL DEFAULT '',
  numero integer NOT NULL CHECK (numero > 0),
  participante_a text NOT NULL,
  participante_b text,
  marcador_a integer,
  marcador_b integer,
  estado text NOT NULL DEFAULT 'programado'
    CHECK (estado IN ('programado', 'validado', 'pase_directo')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT partidos_marcadores_check
    CHECK (
      (marcador_a IS NULL AND marcador_b IS NULL)
      OR (
        marcador_a IS NOT NULL
        AND marcador_b IS NOT NULL
        AND marcador_a >= 0
        AND marcador_b >= 0
      )
    ),
  CONSTRAINT partidos_resultado_validado_check
    CHECK (
      estado <> 'validado'
      OR (marcador_a IS NOT NULL AND marcador_b IS NOT NULL)
    ),
  CONSTRAINT partidos_pase_directo_check
    CHECK (
      (participante_b IS NOT NULL AND estado <> 'pase_directo')
      OR (
        participante_b IS NULL
        AND fase = 'eliminatoria'
        AND estado = 'pase_directo'
      )
    ),
  CONSTRAINT partidos_numero_unico
    UNIQUE (torneo_id, fase, grupo, numero)
);

ALTER TABLE public.partidos ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.partidos TO authenticated;

CREATE POLICY partidos_gestores_select
  ON public.partidos
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );

CREATE POLICY partidos_gestores_insert
  ON public.partidos
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );

CREATE POLICY partidos_gestores_update
  ON public.partidos
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );
