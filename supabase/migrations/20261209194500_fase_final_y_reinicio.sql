ALTER TABLE public.partidos
  DROP CONSTRAINT IF EXISTS partidos_fase_check,
  ADD CONSTRAINT partidos_fase_check
    CHECK (fase IN ('grupos', 'eliminatoria', 'cuartos', 'semifinal', 'final'));

ALTER TABLE public.torneos
  ADD COLUMN IF NOT EXISTS estado_sorteo text NOT NULL DEFAULT 'borrador';

ALTER TABLE public.torneos
  DROP CONSTRAINT IF EXISTS torneos_estado_sorteo_check,
  ADD CONSTRAINT torneos_estado_sorteo_check
    CHECK (estado_sorteo IN ('borrador', 'realizado'));

GRANT DELETE ON TABLE public.partidos TO authenticated;

DROP POLICY IF EXISTS partidos_gestores_delete ON public.partidos;
CREATE POLICY partidos_gestores_delete
  ON public.partidos
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.perfiles
      WHERE perfiles.id = auth.uid()
        AND perfiles.rol IN ('administrador', 'organizador')
    )
  );

CREATE OR REPLACE FUNCTION public.reiniciar_sorteo_torneo(p_torneo_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.partidos
  WHERE torneo_id = p_torneo_id;

  UPDATE public.torneos
  SET estado_sorteo = 'borrador'
  WHERE id = p_torneo_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No se encontró el torneo o no tienes permiso para reiniciarlo.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.reiniciar_sorteo_torneo(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reiniciar_sorteo_torneo(uuid)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
